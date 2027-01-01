import type {
  ServiceRuntime,
  RuntimeStudioOperatorBlock,
  RuntimeStudioOperatorPanelBlock,
  RuntimeStudioOperatorRegionBlock,
} from "@brains/sdk/internal/service-runtime";
import {
  defineStudioWorkspace,
  defineWorkspaceAction,
  workspaceActionOf,
  type OperatorRegionBlock,
  type OperatorViewBlock,
} from "@brains/sdk/services";
import { capitalize } from "@brains/utils/string-utils";
import { z } from "@brains/utils/zod";
import {
  setupResultPresentation as setupResultPresentationFor,
  setupResultSchema,
} from "./setup-forms";
import {
  adminWorkspaceSource,
  formatWorkspaceDate,
  peerOriginLabel,
  mutationContext,
  requireAuthBackend,
  type AdminWorkspaceSource,
  type Strict,
} from "./workspace-format";
import {
  attachPersonIdentity,
  deletePerson,
  detachPersonIdentity,
  peopleDataSchema,
  peopleQuerySchema,
  revokePersonPasskey,
  revokePersonSessions,
  type SelectedSchema,
  unlinkExternalPeer,
  updatePersonRole,
  updatePersonStatus,
  userInputSchema,
} from "./people-actions";
import { createPeopleHandlers, type PeopleHandlers } from "./people-workspace";

/** As many people as the roster lists at once. */
const ROSTER_PAGE = 100;

/** The tab lists the people a page at a time; the agent reads them all. */
const peopleTabQuerySchema: Strict<
  SelectedSchema["shape"] & {
    offset: z.ZodDefault<z.ZodNumber>;
    limit: z.ZodDefault<z.ZodNumber>;
  }
> = peopleQuerySchema.extend({
  offset: z.number().int().min(0).default(0),
  limit: z.number().int().min(1).max(ROSTER_PAGE).default(ROSTER_PAGE),
});

function requiredPeopleBlock(
  blocks: readonly RuntimeStudioOperatorBlock[],
  id: string,
): RuntimeStudioOperatorBlock {
  const matches = blocks.filter((block) => block.id === id);
  if (matches.length !== 1 || !matches[0]) {
    throw new Error(
      `People tab composition requires block "${id}" exactly once`,
    );
  }
  return matches[0];
}

/** Keep people primary; relationships and access facts remain available on demand. */
export function composePeopleTabSections(
  blocks: readonly RuntimeStudioOperatorBlock[],
  peerNote: RuntimeStudioOperatorRegionBlock,
  peerSections: readonly RuntimeStudioOperatorRegionBlock[],
): {
  readonly blocks: readonly Exclude<
    RuntimeStudioOperatorBlock,
    { type: "tabs" }
  >[];
} {
  const totals = requiredPeopleBlock(blocks, "people-summary");
  if (totals.type !== "stats") {
    throw new Error(
      'People tab composition block "people-summary" must be stats',
    );
  }
  const roster = requiredPeopleBlock(blocks, "people");
  if (roster.type !== "detail") {
    throw new Error('People tab composition block "people" must be a detail');
  }
  const pages = blocks.filter((block) => block.type === "query");
  const anchor = requiredPeopleBlock(blocks, "brain-anchor");
  if (anchor.type !== "card")
    throw new Error(
      'People tab composition block "brain-anchor" must be a card',
    );
  const peerPanels = [
    peerNote,
    ...peerSections,
  ].flatMap<RuntimeStudioOperatorPanelBlock>((block) =>
    block.type === "card" ? [...block.blocks] : [block],
  );
  return {
    blocks: [
      ...pages,
      roster,
      {
        type: "card",
        id: "people-peers",
        label: "External brains",
        presentation: "disclosure",
        blocks: peerPanels,
      },
      {
        ...anchor,
        label: "Access reference",
        presentation: "disclosure",
        blocks: [totals, ...anchor.blocks],
      },
    ],
  };
}

const updateRole = workspaceActionOf(updatePersonRole, {
  label: "Change role",
});
const updateStatus = workspaceActionOf(updatePersonStatus, {
  label: "Suspend person",
  catalog: true,
});
const deletePersonAction = workspaceActionOf(deletePerson, {
  label: "Delete person",
});
const revokePasskey = workspaceActionOf(revokePersonPasskey, {
  label: "Revoke passkey",
});
const startPasskeyRegistration = defineWorkspaceAction({
  name: "start-person-passkey-registration",
  label: "Create setup link",
  // Its output is a setup link, a credential: shown in Studio, never to the agent.
  agent: false,
  permission: "admin",
  confirmation: {
    kind: "static",
    message: "Create a single-use passkey setup link for this person?",
  },
  input: userInputSchema,
  output: setupResultSchema,
});
const revokeSessions = workspaceActionOf(revokePersonSessions, {
  label: "Revoke all sessions",
});
const attachIdentity = workspaceActionOf(attachPersonIdentity, {
  label: "Attach channel",
});
const detachIdentity = workspaceActionOf(detachPersonIdentity, {
  label: "Detach identity",
});
const unlinkPeer = workspaceActionOf(unlinkExternalPeer, {
  label: "Unlink peer",
});

type PeopleAction =
  | typeof updateRole
  | typeof updateStatus
  | typeof deletePersonAction
  | typeof revokePasskey
  | typeof startPasskeyRegistration
  | typeof revokeSessions
  | typeof attachIdentity
  | typeof detachIdentity
  | typeof unlinkPeer;
type PeopleBlock = OperatorViewBlock<PeopleAction>;
type PeopleRegion = OperatorRegionBlock<PeopleAction>;
type PeoplePanel = Exclude<PeopleRegion, { type: "card" }>;

const setupResultPresentation = setupResultPresentationFor("Passkey setup");

function accountLinkBlock(): PeoplePanel {
  return {
    type: "links",
    items: [
      {
        label: "Manage your own credentials and sessions",
        target: { launch: { target: "account-settings" } },
      },
    ],
  };
}

function warningBlock(text: string): PeoplePanel {
  return { type: "notice", tone: "warn", text };
}

function setupActionBlock(userId: string): PeoplePanel {
  return {
    type: "action",
    action: startPasskeyRegistration,
    input: { userId },
    result: setupResultPresentation,
  };
}

function attachIdentityActionBlock(
  userId: string,
  channels: readonly { type: string; displayName: string }[],
): PeoplePanel {
  return {
    type: "action",
    action: attachIdentity,
    input: { userId },
    form: {
      submitLabel: "Attach channel",
      fields: {
        type: {
          label: "Channel type",
          control: "select",
          options: channels.map((channel) => ({
            value: channel.type,
            label: channel.displayName,
          })),
        },
        subject: { label: "Channel subject", control: "text" },
        issuer: { label: "Issuer (optional)", control: "url" },
        label: { label: "Display label (optional)", control: "text" },
      },
    },
  };
}

const peopleWorkspace = defineStudioWorkspace({
  id: "people",
  label: "People",
  // The agent reads and acts through admin_people and admin_act.
  agent: false,
  priority: 10,
  permission: "admin",
  query: peopleTabQuerySchema,
  data: peopleDataSchema.extend({ query: peopleTabQuerySchema }),
  actions: [
    updateRole,
    updateStatus,
    deletePersonAction,
    revokePasskey,
    startPasskeyRegistration,
    revokeSessions,
    attachIdentity,
    detachIdentity,
    unlinkPeer,
  ],
  badge: ({ data }) => data.suspendedCount,
  view: ({ data }) => {
    const selected = data.people.find(
      (person) => person.userId === data.query.selected,
    );
    const { offset, limit } = data.query;
    const openBlocks: PeopleRegion[] = [];
    if (selected) {
      const protectsLastAdmin =
        selected.role === "admin" &&
        selected.status === "active" &&
        data.activeAdminCount <= 1;
      const roleProtection = selected.isAnchor
        ? "The protected brain identity must remain an active Admin."
        : selected.status === "suspended"
          ? "Reactivate this person before changing access."
          : protectsLastAdmin
            ? "Add another active Admin before changing this role."
            : undefined;
      const suspensionProtection = selected.isAnchor
        ? "The protected brain identity cannot be suspended."
        : protectsLastAdmin
          ? "Add another active Admin before suspending this person."
          : undefined;
      openBlocks.push({
        type: "key-values",
        id: "person-summary",
        items: [
          { label: "Role", value: capitalize(selected.role) },
          { label: "Status", value: capitalize(selected.status) },
          { label: "Protected brain identity", value: selected.isAnchor },
          {
            label: "Brain relationship",
            value:
              selected.peers.length > 0
                ? "External peer + local member"
                : "Hosted member",
          },
        ],
      });
      if (roleProtection) {
        openBlocks.push({ type: "notice", tone: "warn", text: roleProtection });
      } else {
        openBlocks.push({
          type: "card",
          id: "person-role",
          label: "Permission role",
          blocks: [
            {
              type: "action",
              action: updateRole,
              input: { userId: selected.userId, role: selected.role },
              form: {
                submitLabel: "Change role",
                fields: {
                  role: {
                    label: "Role",
                    control: "select",
                    options: [
                      { value: "admin", label: "Admin" },
                      { value: "trusted", label: "Trusted" },
                      { value: "public", label: "Public" },
                    ],
                  },
                },
              },
            },
          ],
        });
      }
      openBlocks.push({
        type: "card",
        id: "person-access",
        label: "Access",
        blocks: [
          {
            type: "actions",
            items: [
              {
                action: updateStatus,
                input: {
                  userId: selected.userId,
                  status:
                    selected.status === "suspended" ? "active" : "suspended",
                },
                capability: {
                  id:
                    selected.status === "suspended"
                      ? "reactivate-person"
                      : "suspend-person",
                  label:
                    selected.status === "suspended"
                      ? "Reactivate person"
                      : "Suspend person",
                },
                disabled:
                  selected.status === "active" &&
                  suspensionProtection !== undefined,
                // Suspending revokes access; reactivating restores it.
                destructive: selected.status === "active",
              },
              ...(selected.status === "active" && !selected.isSelf
                ? [
                    {
                      action: revokeSessions,
                      input: { userId: selected.userId },
                    },
                  ]
                : []),
              ...(selected.status === "suspended"
                ? [
                    {
                      action: deletePersonAction,
                      input: { userId: selected.userId },
                    },
                  ]
                : []),
            ],
          },
          ...(selected.isSelf ? [accountLinkBlock()] : []),
          ...(suspensionProtection && selected.status === "active"
            ? [warningBlock(suspensionProtection)]
            : []),
        ],
      });
      openBlocks.push({
        type: "card",
        id: "person-sign-in",
        label: "Sign-in",
        blocks: [
          {
            type: "table",
            id: "person-passkeys",
            empty: "No passkeys registered.",
            columns: [
              { key: "kind", label: "Passkey" },
              { key: "created", label: "Added" },
            ],
            rows: selected.passkeys.map((passkey) => ({
              id: passkey.id,
              cells: {
                kind: passkey.kind,
                created: formatWorkspaceDate(passkey.createdAt),
              },
              compact: {
                title: passkey.kind,
                metadata: [`Added ${formatWorkspaceDate(passkey.createdAt)}`],
              },
              actions:
                selected.status === "active" && !selected.isSelf
                  ? [
                      {
                        action: revokePasskey,
                        input: {
                          userId: selected.userId,
                          credentialId: passkey.id,
                        },
                      },
                    ]
                  : [],
            })),
          },
          ...(selected.status === "active" && !selected.isSelf
            ? selected.identities.some((identity) => identity.verified)
              ? [setupActionBlock(selected.userId)]
              : [
                  warningBlock(
                    "A verified channel is required for setup delivery.",
                  ),
                ]
            : []),
        ],
      });
      openBlocks.push({
        type: "card",
        id: "person-channels",
        label: "Linked identities",
        blocks: [
          {
            type: "table",
            id: "person-identities",
            empty: "No linked identity.",
            columns: [
              { key: "channel", label: "Channel" },
              { key: "identity", label: "Identity" },
              { key: "assurance", label: "Assurance" },
            ],
            rows: selected.identities.map((identity) => ({
              id: identity.id,
              cells: {
                channel: identity.displayName,
                identity: identity.label,
                assurance: identity.verified ? "Verified" : "Asserted",
              },
              compact: {
                title: identity.label,
                metadata: [identity.displayName],
                badges: [
                  {
                    label: identity.verified ? "Verified" : "Asserted",
                    tone: identity.verified ? "good" : "neutral",
                  },
                ],
              },
              actions: [
                {
                  action: detachIdentity,
                  input: {
                    userId: selected.userId,
                    identityId: identity.id,
                  },
                },
              ],
            })),
          },
          ...(data.channelTypes.length > 0
            ? [attachIdentityActionBlock(selected.userId, data.channelTypes)]
            : [warningBlock("No attachable channel type is configured.")]),
        ],
      });
      openBlocks.push({
        type: "notice",
        tone: "neutral",
        text: "External peer links record provenance from another brain. They do not grant or change this person's local access.",
      });
      openBlocks.push({
        type: "list",
        id: "person-peers",
        empty: "No external peer linked; this person is hosted locally.",
        items: selected.peers.map((peer) => ({
          id: peer.peerId,
          title: peerOriginLabel(peer.peerId),
          description: `Vouched in by ${peerOriginLabel(peer.peerId)} · ${peer.peerId}`,
          metadata: [capitalize(peer.verificationStatus)],
          actions: [
            {
              action: unlinkPeer,
              input: { userId: selected.userId, peerId: peer.peerId },
            },
          ],
        })),
      });
    }

    const blocks: PeopleBlock[] = [
      {
        type: "stats",
        id: "people-summary",
        items: [
          { label: "Active members", value: data.activeCount },
          { label: "Active Admins", value: data.activeAdminCount },
          {
            label: "Suspended",
            value: data.suspendedCount,
            tone: data.suspendedCount > 0 ? "warn" : "neutral",
          },
        ],
      },
      {
        type: "card",
        id: "brain-anchor",
        label: "Brain identity",
        blocks: [
          {
            type: "key-values",
            items: [
              { label: "Name", value: data.anchor.displayName },
              { label: "Kind", value: data.anchor.configuredKind },
              { label: "Ownership", value: data.anchor.kind },
              { label: "Administered by", value: data.anchor.administeredBy },
            ],
          },
        ],
      },
      ...(data.people.length > limit || offset > 0
        ? [
            {
              type: "query" as const,
              id: "people-pages",
              controls: [],
              pagination: { offset, limit, total: data.people.length },
            },
          ]
        : []),
      {
        type: "detail",
        id: "people",
        queryKey: "selected",
        empty: "Select a person to inspect their access.",
        master: {
          type: "list",
          id: "people-roster",
          presentation: "standard",
          empty: "No people are available.",
          items: [...data.people]
            .sort(
              (left, right) =>
                Number(right.isSelf) - Number(left.isSelf) ||
                Number(left.isAnchor) - Number(right.isAnchor) ||
                left.displayName.localeCompare(right.displayName),
            )
            .slice(offset, offset + limit)
            .map((person) => ({
              id: person.userId,
              title: person.displayName,
              description: [
                capitalize(person.role),
                capitalize(person.status),
                ...(person.isSelf ? ["You"] : []),
                ...(person.isAnchor ? ["Protected brain identity"] : []),
              ].join(" · "),
              metadata: [
                person.identities.length === 0
                  ? "No linked identities"
                  : person.identities.length === 1
                    ? "One linked identity"
                    : `${person.identities.length} linked identities`,
                ...(person.peers.length > 0
                  ? [`Arrived via ${peerOriginLabel(person.peers[0]?.peerId)}`]
                  : []),
              ],
              // Self-service opens Account. The linked name retains access inspection
              // without presenting credential management outside Account.
              ...(person.isSelf
                ? { link: { detail: { itemId: person.userId } } }
                : {}),
              links: [
                {
                  label: person.isSelf
                    ? "Account →"
                    : person.isAnchor
                      ? "View protection"
                      : "Manage person",
                  target: person.isSelf
                    ? { launch: { target: "account-settings" } }
                    : { detail: { itemId: person.userId } },
                },
              ],
            })),
        },
        ...(selected
          ? {
              open: {
                forId: selected.userId,
                title: selected.displayName,
                blocks: openBlocks,
              },
            }
          : {}),
      },
    ];
    return {
      kicker: "Access administration",
      title: "People",
      description:
        "Manage people’s access to this brain, linked identities, and account recovery. Use Account for your own profile and sign-in settings.",
      status: {
        label: `${data.activeCount} active`,
        tone: data.suspendedCount > 0 ? "warn" : "neutral",
      },
      blocks,
    };
  },
});

export function createPeopleTabSource(
  runtime: ServiceRuntime,
  handlers: PeopleHandlers = createPeopleHandlers(runtime),
): AdminWorkspaceSource {
  const authService = requireAuthBackend(runtime);
  const registration = runtime.studio.source({
    definition: peopleWorkspace,
    bind: (bindingContext) => {
      const setup = startPasskeyRegistration.bind(
        bindingContext,
        async ({ input, caller }) => {
          const registration =
            await authService.startPasskeyRegistrationForUser(
              input.userId,
              mutationContext(caller),
            );
          return {
            status: `Bound to ${registration.delivery.label}. Deliver only through that confirmed private channel.`,
            setupUrl: registration.setupUrl,
            expiresAt: new Date(registration.expiresAt * 1_000).toISOString(),
          };
        },
      );
      return peopleWorkspace.bind(bindingContext, {
        actions: [
          updateRole.bind(
            bindingContext,
            ({ input, caller }) => handlers.updateRole(caller, input),
            ({ input }) => handlers.prepareUpdateRole(input),
          ),
          updateStatus.bind(
            bindingContext,
            ({ input, caller }) => handlers.updateStatus(caller, input),
            ({ input }) => handlers.prepareUpdateStatus(input),
          ),
          deletePersonAction.bind(
            bindingContext,
            ({ input, caller }) => handlers.remove(caller, input),
            ({ input }) => handlers.prepareRemove(input),
          ),
          revokePasskey.bind(
            bindingContext,
            ({ input, caller }) => handlers.revokePasskey(caller, input),
            ({ input }) => handlers.prepareRevokePasskey(input),
          ),
          setup,
          revokeSessions.bind(
            bindingContext,
            ({ input, caller }) => handlers.revokeSessions(caller, input),
            ({ input }) => handlers.prepareRevokeSessions(input),
          ),
          attachIdentity.bind(bindingContext, ({ input, caller }) =>
            handlers.attachIdentity(caller, input),
          ),
          detachIdentity.bind(
            bindingContext,
            ({ input, caller }) => handlers.detachIdentity(caller, input),
            ({ input }) => handlers.prepareDetachIdentity(input),
          ),
          unlinkPeer.bind(
            bindingContext,
            ({ input, caller }) => handlers.unlinkPeer(caller, input),
            ({ input }) => handlers.prepareUnlinkPeer(input),
          ),
        ],
        load: async ({ query, caller }) => {
          const asked = query.get(peopleTabQuerySchema);
          const { selected } = asked;
          return {
            ...(await handlers.read(caller, { selected })),
            query: asked,
          };
        },
      });
    },
  });
  return adminWorkspaceSource(registration, peopleWorkspace.actions);
}
