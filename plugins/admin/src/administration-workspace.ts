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
  createInvitationHandlers,
  createInvitationsTabSource,
  type InvitationHandlers,
} from "./invitations-workspace";
import {
  createPeerHandlers,
  createPeerTabSource,
  selectPeerTabSections,
  type PeerHandlers,
} from "./peer-tab-provider";
import {
  createGroupHandlers,
  createGroupsTabSource,
  type GroupHandlers,
} from "./groups-tab";
import { composePeopleTabSections, createPeopleTabSource } from "./people-tab";
import { createPeopleHandlers, type PeopleHandlers } from "./people-workspace";
import {
  requireAuthBackend,
  type AdminWorkspaceSource,
} from "./workspace-format";
import { definedFields } from "@brains/utils/strip-undefined";

const administrationQuerySchema = z.strictObject({
  tab: z.enum(["people", "groups", "invitations", "audit"]).default("people"),
  selected: z.string().trim().min(1).max(200).optional(),
  state: z.enum(["pending", "history"]).optional(),
  offset: z
    .preprocess(queryInteger, z.number().int().min(0).max(100_000))
    .optional(),
  limit: z
    .preprocess(queryInteger, z.number().int().min(1).max(100))
    .optional(),
  peerId: z.string().trim().max(2_000).optional(),
  displayName: z.string().trim().optional(),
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

/** What Administration and the agent's admin tools run, one place for both. */
export interface AdminHandlers {
  readonly people: PeopleHandlers;
  readonly groups: GroupHandlers;
  readonly invitations: InvitationHandlers;
  readonly peers: PeerHandlers;
}

export function createAdminHandlers(
  runtime: Pick<ServiceRuntime, "auth" | "messaging">,
): AdminHandlers {
  const invitations = createInvitationHandlers(runtime);
  return {
    people: createPeopleHandlers(runtime),
    groups: createGroupHandlers(runtime),
    invitations,
    peers: createPeerHandlers(runtime, invitations),
  };
}

export async function registerAdministrationWorkspace(
  runtime: ServiceRuntime,
  handlers: AdminHandlers = createAdminHandlers(runtime),
): Promise<string | undefined> {
  if (!runtime.studio.isAvailable()) return undefined;
  const peopleSource = createPeopleTabSource(runtime, handlers.people);
  const groupsSource = createGroupsTabSource(runtime, handlers.groups);
  const invitationsSource = createInvitationsTabSource(
    runtime,
    handlers.invitations,
  );
  const peerSource = createPeerTabSource(runtime, handlers.peers);
  const auditSource = createAuditTabSource(runtime);
  const routes = actionRoutes([
    peopleSource,
    groupsSource,
    invitationsSource,
    peerSource,
    auditSource,
  ]);
  const people = peopleSource.registration;
  const groups = groupsSource.registration;
  const invitations = invitationsSource.registration;
  const peers = peerSource.registration;
  const audit = auditSource.registration;

  return runtime.studio.register({
    id: "admin:administration",
    label: "People",
    description: "Who is in, what they may do, and who is invited.",
    keywords: [
      "People and access settings",
      "Groups",
      "Invitations",
      "Access activity",
      "Members",
    ],
    rendererName: DECLARATIVE_STUDIO_WORKSPACE_RENDERER,
    priority: 10,
    permission: "admin",
    section: "settings",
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
      let groupBlocks = inactiveBlocks("Groups");
      let invitationBlocks = inactiveBlocks("Invitations");
      let auditBlocks = inactiveBlocks("Audit");

      if (query.tab === "people") {
        // Adding a person is offered where people are listed; the form is
        // the Invitations tab's own, so that tab's source supplies it.
        const [peopleData, peerData, invitationData] = await Promise.all([
          loadChild(
            people,
            actor,
            definedFields({
              selected: query.selected,
              offset: query.offset,
              limit: query.limit,
            }),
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
      } else if (query.tab === "groups") {
        const groupData = await loadChild(
          groups,
          actor,
          { ...(query.selected ? { selected: query.selected } : {}) },
          signal,
        );
        groupBlocks = tabBlocks(groupData.view.blocks, "Groups");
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
          title: "People",
          description:
            "Manage people, invitations, and access to this brain. Use Account for your own profile, sign-in security, and personal settings.",
          ...(primaryAction ? { primaryAction } : {}),
          blocks: [
            {
              type: "tabs",
              id: "administration-tabs",
              label: "People sections",
              defaultTab: query.tab,
              queryKey: "tab",
              tabs: [
                { id: "people", label: "People", blocks: peopleBlocks },
                { id: "groups", label: "Groups", blocks: groupBlocks },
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
