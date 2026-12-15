import {
  type ServiceRuntime,
  type ServiceStudio,
  type RuntimeOperatorActionControl,
  type RuntimeStudioOperatorBlock,
  type RuntimeStudioWorkspaceData,
  type StudioAttentionItem,
  type StudioWorkspaceActor,
  DECLARATIVE_STUDIO_WORKSPACE_RENDERER,
} from "@brains/sdk/internal/service-runtime";
import { SdkError } from "@brains/contracts";
import { queryInteger } from "@brains/utils/query";
import { z } from "@brains/utils/zod";
import { createAuditTabSource } from "./audit-workspace";
import {
  composeInvitationTabSections,
  createInvitationsTabSource,
} from "./invitations-workspace";
import {
  createPeerTabSource,
  selectPeerTabSections,
} from "./peer-tab-provider";
import {
  composePeopleTabSections,
  createPeopleTabSource,
} from "./people-workspace";
import {
  requireAuthBackend,
  type AdminWorkspaceSource,
} from "./workspace-format";
import { definedFields } from "@brains/utils/strip-undefined";

const administrationQuerySchema = z.strictObject({
  tab: z.enum(["people", "invitations", "audit"]).default("people"),
  selected: z.string().trim().min(1).max(200).optional(),
  state: z.enum(["pending", "history"]).optional(),
  offset: z
    .preprocess(queryInteger, z.number().int().min(0).max(100_000))
    .optional(),
  limit: z
    .preprocess(queryInteger, z.number().int().min(1).max(100))
    .optional(),
  peerId: z.string().trim().max(2_000).optional(),
  displayName: z.string().trim().max(200).optional(),
  actorUserId: z.string().trim().min(1).max(120).optional(),
  action: z.string().trim().min(1).max(200).optional(),
});

type ChildRegistration = Parameters<ServiceStudio["register"]>[0];
type AdministrationTabBlock = Exclude<
  RuntimeStudioOperatorBlock,
  { type: "tabs" }
>;

function requestActionId(request: unknown): string | undefined {
  if (request === null || typeof request !== "object") return undefined;
  const actionId = Reflect.get(request, "actionId");
  return typeof actionId === "string" ? actionId : undefined;
}

function isWorkspaceData(value: unknown): value is RuntimeStudioWorkspaceData {
  if (value === null || typeof value !== "object") return false;
  const view = Reflect.get(value, "view");
  if (view === null || typeof view !== "object") return false;
  return Array.isArray(Reflect.get(view, "blocks"));
}

function workspaceData(
  value: unknown,
  source: string,
): RuntimeStudioWorkspaceData {
  if (!isWorkspaceData(value)) {
    throw new Error(`${source} tab returned invalid workspace data`);
  }
  return value;
}

function tabBlocks(
  blocks: readonly RuntimeStudioOperatorBlock[],
  source: string,
): AdministrationTabBlock[] {
  const sections: AdministrationTabBlock[] = [];
  for (const block of blocks) {
    if (block.type === "tabs") {
      throw new Error(`${source} tab cannot contribute nested tabs`);
    }
    sections.push(block);
  }
  return sections;
}

function inactiveBlocks(label: string): AdministrationTabBlock[] {
  return [
    {
      type: "text",
      text: `${label} loads when this tab is opened.`,
    },
  ];
}

async function loadChild(
  child: ChildRegistration,
  actor: StudioWorkspaceActor,
  query: Record<string, string | number | undefined>,
  signal: AbortSignal | undefined,
): Promise<RuntimeStudioWorkspaceData> {
  return workspaceData(
    await child.dataProvider(actor, query, signal),
    child.label,
  );
}

async function runChildAction(
  child: ChildRegistration,
  request: unknown,
  actor: StudioWorkspaceActor,
  signal: AbortSignal | undefined,
): Promise<unknown> {
  if (!child.actionHandler) {
    throw new Error(`${child.label} does not provide actions`);
  }
  return child.actionHandler(request, actor, signal);
}

/** A tab source's data for the brain's agent; none when it offers none. */
async function agentChild(
  child: ChildRegistration,
  actor: StudioWorkspaceActor,
  query: Record<string, string | number | undefined>,
  signal: AbortSignal | undefined,
): Promise<unknown> {
  return child.agent?.dataProvider(actor, definedFields(query), signal);
}

/**
 * Administration for the brain's agent, tab by tab as Studio shows it: the
 * selected tab's sources read as each offers itself to the agent, and every
 * tab's actions, which run through the tab that declares them.
 */
function administrationAgentSurface(children: {
  readonly people: ChildRegistration;
  readonly invitations: ChildRegistration;
  readonly peers: ChildRegistration;
  readonly audit: ChildRegistration;
}): NonNullable<ChildRegistration["agent"]> {
  const { $schema: _dialect, ...querySchema } = z.toJSONSchema(
    administrationQuerySchema,
    { io: "input", unrepresentable: "any" },
  );
  return {
    querySchema,
    actions: Object.values(children).flatMap(
      (child) => child.agent?.actions ?? [],
    ),
    dataProvider: async (actor, rawQuery, signal): Promise<unknown> => {
      const query = administrationQuerySchema.parse(rawQuery ?? {});
      const peers = { peerId: query.peerId, displayName: query.displayName };
      if (query.tab === "people") {
        return {
          tab: "people",
          people: await agentChild(
            children.people,
            actor,
            { selected: query.selected },
            signal,
          ),
          peers: await agentChild(children.peers, actor, peers, signal),
        };
      }
      if (query.tab === "invitations") {
        return {
          tab: "invitations",
          invitations: await agentChild(
            children.invitations,
            actor,
            {
              state: query.state,
              selected: query.selected,
              offset: query.offset,
              limit: query.limit,
            },
            signal,
          ),
          peers: await agentChild(children.peers, actor, peers, signal),
        };
      }
      return {
        tab: "audit",
        audit: await agentChild(
          children.audit,
          actor,
          {
            actorUserId: query.actorUserId,
            action: query.action,
            selected: query.selected,
            offset: query.offset,
            limit: query.limit,
          },
          signal,
        ),
      };
    },
  };
}

function actionRoutes(
  sources: readonly AdminWorkspaceSource[],
): ReadonlyMap<string, ChildRegistration> {
  const routes = new Map<string, ChildRegistration>();
  for (const source of sources) {
    for (const actionId of source.actionIds) {
      if (routes.has(actionId)) {
        throw new Error(
          `Administration action "${actionId}" is declared by more than one source`,
        );
      }
      if (!source.registration.actionHandler) {
        throw new Error(
          `Administration source "${source.registration.label}" declares actions without a handler`,
        );
      }
      routes.set(actionId, source.registration);
    }
  }
  return routes;
}

/** The accounts that wait on an admin: suspended people and open invitations. */
function administrationAttention(
  users: readonly {
    status: "active" | "invited" | "suspended";
    invitation?: { state: string } | undefined;
  }[],
): { suspended: number; pendingInvitations: number } {
  return {
    suspended: users.filter((user) => user.status === "suspended").length,
    pendingInvitations: users.filter(
      (user) =>
        user.invitation !== undefined &&
        !["claimed", "expired", "cancelled"].includes(user.invitation.state),
    ).length,
  };
}

/** Each kind of waiting account as one item Home lists, with its tab. */
function administrationAttentionItems(counts: {
  suspended: number;
  pendingInvitations: number;
}): StudioAttentionItem[] {
  return [
    ...(counts.pendingInvitations > 0
      ? [
          {
            id: "invitations",
            title: `${counts.pendingInvitations} ${counts.pendingInvitations === 1 ? "invitation" : "invitations"} waiting`,
            detail: "Not yet accepted.",
            severity: "info" as const,
            action: {
              label: "Review invitations",
              query: { tab: "invitations" },
            },
          },
        ]
      : []),
    ...(counts.suspended > 0
      ? [
          {
            id: "suspended",
            title: `${counts.suspended} ${counts.suspended === 1 ? "person" : "people"} suspended`,
            severity: "info" as const,
            action: { label: "Review people", query: { tab: "people" } },
          },
        ]
      : []),
  ];
}

export async function registerAdministrationWorkspace(
  runtime: ServiceRuntime,
): Promise<string | undefined> {
  if (!runtime.studio.isAvailable()) return undefined;
  const peopleSource = createPeopleTabSource(runtime);
  const invitationsSource = createInvitationsTabSource(runtime);
  const peerSource = createPeerTabSource(runtime);
  const auditSource = createAuditTabSource(runtime);
  const routes = actionRoutes([
    peopleSource,
    invitationsSource,
    peerSource,
    auditSource,
  ]);
  const people = peopleSource.registration;
  const invitations = invitationsSource.registration;
  const peers = peerSource.registration;
  const audit = auditSource.registration;

  return runtime.studio.register({
    id: "admin:administration",
    label: "Administration",
    keywords: [
      "People and access settings",
      "Invitations",
      "Access activity",
      "Members",
    ],
    rendererName: DECLARATIVE_STUDIO_WORKSPACE_RENDERER,
    priority: 10,
    permission: "admin",
    section: "brain",
    // ⌘K offers adding a person from anywhere, opening its form here.
    paletteActions: [
      {
        name: "create-invitation",
        label: "Invite someone",
        permission: "admin",
        opens: true,
        query: { tab: "invitations" },
      },
    ],
    urlQuery: true,
    aliases: [
      { id: "admin:people", query: { tab: "people" } },
      { id: "admin:invitations", query: { tab: "invitations" } },
      { id: "admin:peers", query: { tab: "people" } },
      { id: "admin:audit", query: { tab: "audit" } },
    ],
    entityTypes: [],
    accessHandler: (actor) => people.accessHandler(actor),
    dataProvider: async (actor, rawQuery, signal) => {
      const query = administrationQuerySchema.parse(rawQuery ?? {});
      let primaryAction: RuntimeOperatorActionControl | undefined;
      let peopleBlocks = inactiveBlocks("People");
      let invitationBlocks = inactiveBlocks("Invitations");
      let auditBlocks = inactiveBlocks("Audit");

      if (query.tab === "people") {
        // Adding a person is offered where people are listed; the form is
        // the Invitations tab's own, so that tab's source supplies it.
        const [peopleData, peerData, invitationData] = await Promise.all([
          loadChild(
            people,
            actor,
            { ...(query.selected ? { selected: query.selected } : {}) },
            signal,
          ),
          loadChild(
            peers,
            actor,
            {
              ...(query.peerId ? { peerId: query.peerId } : {}),
              ...(query.displayName ? { displayName: query.displayName } : {}),
            },
            signal,
          ),
          loadChild(invitations, actor, {}, signal),
        ]);
        primaryAction = invitationData.view.primaryAction;
        const peerSections = selectPeerTabSections(peerData.view.blocks);
        const peopleSections = composePeopleTabSections(
          tabBlocks(peopleData.view.blocks, "People"),
          {
            type: "notice",
            id: "people-peer-note",
            tone: "neutral",
            title: "External brain relationships",
            text: "A peer link records how a locally administered person relates to another brain. It does not grant or change local access.",
          },
          peerSections.people,
        );
        peopleBlocks = [...peopleSections.blocks];
      } else if (query.tab === "invitations") {
        const [invitationData, peerData] = await Promise.all([
          loadChild(
            invitations,
            actor,
            {
              ...(query.state ? { state: query.state } : {}),
              ...(query.selected ? { selected: query.selected } : {}),
              ...definedFields({
                offset: query.offset,
                limit: query.limit,
              }),
            },
            signal,
          ),
          loadChild(
            peers,
            actor,
            {
              ...(query.peerId ? { peerId: query.peerId } : {}),
              ...(query.displayName ? { displayName: query.displayName } : {}),
            },
            signal,
          ),
        ]);
        const peerSections = selectPeerTabSections(peerData.view.blocks);
        const invitationSections = composeInvitationTabSections(
          invitationData.view.blocks,
          peerSections.invitations,
        );
        primaryAction = invitationData.view.primaryAction;
        invitationBlocks = [...invitationSections.blocks];
      } else {
        const auditData = await loadChild(
          audit,
          actor,
          {
            ...(query.actorUserId ? { actorUserId: query.actorUserId } : {}),
            ...(query.action ? { action: query.action } : {}),
            ...(query.selected ? { selected: query.selected } : {}),
            ...definedFields({
              offset: query.offset,
              limit: query.limit,
            }),
          },
          signal,
        );
        auditBlocks = tabBlocks(auditData.view.blocks, "Audit");
      }

      return {
        view: {
          kicker: "Access administration",
          title: "Administration",
          description:
            "Manage people, invitations, and access to this brain. Use Account for your own profile, sign-in security, and personal settings.",
          ...(primaryAction ? { primaryAction } : {}),
          blocks: [
            {
              type: "tabs",
              id: "administration-tabs",
              label: "Administration sections",
              defaultTab: query.tab,
              queryKey: "tab",
              tabs: [
                { id: "people", label: "People", blocks: peopleBlocks },
                {
                  id: "invitations",
                  label: "Invitations",
                  blocks: invitationBlocks,
                },
                { id: "audit", label: "Access activity", blocks: auditBlocks },
              ],
            },
          ],
        },
      } satisfies RuntimeStudioWorkspaceData;
    },
    actionHandler: async (request, actor, signal) => {
      // Studio answers a failure in its public form, so a refused request
      // says why by its code and public message.
      const actionId = requestActionId(request);
      if (!actionId) {
        throw new SdkError("invalid_input", {
          publicMessage: "Administration action id is required",
        });
      }
      const source = routes.get(actionId);
      if (!source) {
        throw new SdkError("not_found", {
          publicMessage: `Unknown Administration action: ${actionId}`,
        });
      }
      return runChildAction(source, request, actor, signal);
    },
    agent: administrationAgentSurface({ people, invitations, peers, audit }),
    badgeProvider: async () => {
      const counts = administrationAttention(
        await requireAuthBackend(runtime).listAdminUsers(),
      );
      return counts.suspended + counts.pendingInvitations;
    },
    attentionProvider: async () =>
      administrationAttentionItems(
        administrationAttention(
          await requireAuthBackend(runtime).listAdminUsers(),
        ),
      ),
  });
}
