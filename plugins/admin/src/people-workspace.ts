import type {
  AuthBackend,
  ServiceRuntime,
  RuntimeStudioOperatorBlock,
  RuntimeStudioOperatorPanelBlock,
  RuntimeStudioOperatorRegionBlock,
} from "@brains/sdk/internal/service-runtime";
import {
  defineAction,
  defineRead,
  defineStudioWorkspace,
  defineWorkspaceAction,
  workspaceActionOf,
  type ActionDefinition,
  type OperatorCaller,
  type OperatorRegionBlock,
  type OperatorViewBlock,
  type ReadDefinition,
} from "@brains/sdk/services";
import { capitalize } from "@brains/utils/string-utils";
import { z } from "@brains/utils/zod";
import {
  setupResultPresentation as setupResultPresentationFor,
  setupResultSchema,
  statusResultSchema,
} from "./setup-forms";
import {
  adminWorkspaceSource,
  formatWorkspaceDate,
  peerOriginLabel,
  mutationContext,
  requireAuthBackend,
  type AdminWorkspaceSource,
  type PreparedConfirmation,
  type StatusResultSchema,
  type Strict,
} from "./workspace-format";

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

type RoleEnum = z.ZodEnum<{
  admin: "admin";
  trusted: "trusted";
  public: "public";
}>;
type StatusEnum = z.ZodEnum<{ active: "active"; suspended: "suspended" }>;
type SelectedSchema = Strict<{ selected: z.ZodOptional<z.ZodString> }>;
type UserInputSchema = Strict<{ userId: z.ZodString }>;

const peopleQuerySchema: SelectedSchema = z.strictObject({
  selected: z.string().trim().min(1).max(200).optional(),
});
const userInputSchema: UserInputSchema = z.strictObject({
  userId: z.string().min(1).describe("The person's userId"),
});
const roleInputSchema: Strict<{ userId: z.ZodString; role: RoleEnum }> =
  z.strictObject({
    userId: z.string().min(1),
    role: z.enum(["admin", "trusted", "public"]),
  });
const statusInputSchema: Strict<{ userId: z.ZodString; status: StatusEnum }> =
  z.strictObject({
    userId: z.string().min(1),
    status: z.enum(["active", "suspended"]),
  });
/** Channels that recognize a person; passkeys are listed under Sign-in. */
export function isLinkedIdentity(identity: {
  type: string;
  revokedAt?: number | undefined;
}): boolean {
  return identity.revokedAt === undefined && identity.type !== "passkey";
}

/**
 * The same names Account gives a person's own passkeys: the one they chose,
 * or its kind until they name it.
 */
export function passkeyKindLabel(passkey: {
  name?: string | undefined;
  credentialBackedUp: boolean;
}): string {
  if (passkey.name) return passkey.name;
  return passkey.credentialBackedUp ? "Synced passkey" : "Device passkey";
}

const passkeyInputSchema: Strict<{
  userId: z.ZodString;
  credentialId: z.ZodString;
}> = z.strictObject({
  userId: z.string().min(1),
  credentialId: z.string().min(1),
});
const identityInputSchema: Strict<{
  userId: z.ZodString;
  type: z.ZodString;
  subject: z.ZodString;
  issuer: z.ZodOptional<z.ZodString>;
  label: z.ZodOptional<z.ZodString>;
}> = z.strictObject({
  userId: z.string().min(1),
  type: z.string().trim().min(1).max(64),
  subject: z.string().trim().min(1).max(2_000),
  issuer: z.string().trim().min(1).max(2_000).optional(),
  label: z.string().trim().min(1).max(200).optional(),
});
const identityIdInputSchema: Strict<{
  userId: z.ZodString;
  identityId: z.ZodString;
}> = z.strictObject({
  userId: z.string().min(1),
  identityId: z.string().min(1),
});
const unlinkPeerInputSchema: Strict<{
  userId: z.ZodString;
  peerId: z.ZodString;
}> = z.strictObject({
  userId: z.string().min(1),
  peerId: z.string().trim().min(1).max(2_000),
});

type PersonAction<
  TName extends string,
  TInput extends z.ZodObject,
> = ActionDefinition<TName, TInput, StatusResultSchema>;

const PERSON = "The person is named by userId, as admin_people lists them.";

export const updatePersonRole: PersonAction<
  "update-person-role",
  typeof roleInputSchema
> = defineAction({
  name: "update-person-role",
  description: `Change a person's role to admin, trusted or public. ${PERSON} The admin is asked to confirm.`,
  permission: "admin",
  confirmation: { kind: "prepared" },
  input: roleInputSchema,
  output: statusResultSchema,
});
export const updatePersonStatus: PersonAction<
  "update-person-status",
  typeof statusInputSchema
> = defineAction({
  name: "update-person-status",
  description: `Suspend a person (status suspended), or reactivate a suspended one (status active). ${PERSON} The admin is asked to confirm.`,
  permission: "admin",
  confirmation: { kind: "prepared" },
  input: statusInputSchema,
  output: statusResultSchema,
});
export const deletePerson: PersonAction<"delete-person", UserInputSchema> =
  defineAction({
    name: "delete-person",
    description: `Permanently delete a suspended person; their audit history is kept. ${PERSON}`,
    destructive: true,
    permission: "admin",
    confirmation: { kind: "prepared" },
    input: userInputSchema,
    output: statusResultSchema,
  });
export const revokePersonPasskey: PersonAction<
  "revoke-person-passkey",
  typeof passkeyInputSchema
> = defineAction({
  name: "revoke-person-passkey",
  description: `Revoke one of a person's passkeys at once: credentialId is the passkey's id in admin_people. ${PERSON}`,
  destructive: true,
  permission: "admin",
  confirmation: { kind: "prepared" },
  input: passkeyInputSchema,
  output: statusResultSchema,
});
export const revokePersonSessions: PersonAction<
  "revoke-person-sessions",
  UserInputSchema
> = defineAction({
  name: "revoke-person-sessions",
  description: `Sign a person out everywhere: revoke all their sessions and refresh tokens. ${PERSON}`,
  destructive: true,
  permission: "admin",
  confirmation: { kind: "prepared" },
  input: userInputSchema,
  output: statusResultSchema,
});
export const attachPersonIdentity: PersonAction<
  "attach-person-identity",
  typeof identityInputSchema
> = defineAction({
  name: "attach-person-identity",
  description: `Attach a verified channel identity, such as a chat account, to a person: type is one of the channel types admin_people lists, subject the account on that channel. ${PERSON}`,
  permission: "admin",
  confirmation: {
    kind: "static",
    message: "Attach this verified channel identity to the selected person?",
  },
  input: identityInputSchema,
  output: statusResultSchema,
});
export const detachPersonIdentity: PersonAction<
  "detach-person-identity",
  typeof identityIdInputSchema
> = defineAction({
  name: "detach-person-identity",
  description: `Detach a channel identity from a person: identityId is the identity's id in admin_people. ${PERSON}`,
  destructive: true,
  permission: "admin",
  confirmation: { kind: "prepared" },
  input: identityIdInputSchema,
  output: statusResultSchema,
});
export const unlinkExternalPeer: PersonAction<
  "unlink-external-peer",
  typeof unlinkPeerInputSchema
> = defineAction({
  name: "unlink-external-peer",
  description: `Unlink an external brain peer from a local person; local access does not change. ${PERSON}`,
  destructive: true,
  permission: "admin",
  confirmation: { kind: "prepared" },
  input: unlinkPeerInputSchema,
  output: statusResultSchema,
});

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
  label: "Detach channel",
});
const unlinkPeer = workspaceActionOf(unlinkExternalPeer, {
  label: "Unlink peer",
});

type PersonSchema = Strict<{
  userId: z.ZodString;
  displayName: z.ZodString;
  role: RoleEnum;
  status: StatusEnum;
  isAnchor: z.ZodBoolean;
  isSelf: z.ZodBoolean;
  profileEntityId: z.ZodOptional<z.ZodString>;
  passkeys: z.ZodArray<
    Strict<{ id: z.ZodString; kind: z.ZodString; createdAt: z.ZodNumber }>
  >;
  identities: z.ZodArray<
    Strict<{
      id: z.ZodString;
      type: z.ZodString;
      displayName: z.ZodString;
      label: z.ZodString;
      verified: z.ZodBoolean;
    }>
  >;
  peers: z.ZodArray<
    Strict<{
      peerId: z.ZodString;
      verificationStatus: z.ZodEnum<{
        unverified: "unverified";
        verified: "verified";
      }>;
    }>
  >;
}>;
type PeopleDataSchema = Strict<{
  query: SelectedSchema;
  anchor: Strict<{
    kind: z.ZodEnum<{ person: "person"; collective: "collective" }>;
    configuredKind: z.ZodEnum<{
      person: "person";
      team: "team";
      organization: "organization";
    }>;
    displayName: z.ZodString;
    administeredBy: z.ZodNumber;
  }>;
  people: z.ZodArray<PersonSchema>;
  activeCount: z.ZodNumber;
  activeAdminCount: z.ZodNumber;
  suspendedCount: z.ZodNumber;
  channelTypes: z.ZodArray<
    Strict<{ type: z.ZodString; displayName: z.ZodString }>
  >;
}>;
export type PeopleData = z.output<PeopleDataSchema>;

const personSchema: PersonSchema = z.strictObject({
  userId: z.string(),
  displayName: z.string(),
  role: z.enum(["admin", "trusted", "public"]),
  status: z.enum(["active", "suspended"]),
  isAnchor: z.boolean(),
  isSelf: z.boolean(),
  profileEntityId: z.string().optional(),
  passkeys: z.array(
    z.strictObject({
      id: z.string(),
      kind: z.string(),
      createdAt: z.number(),
    }),
  ),
  identities: z.array(
    z.strictObject({
      id: z.string(),
      type: z.string(),
      displayName: z.string(),
      label: z.string(),
      verified: z.boolean(),
    }),
  ),
  peers: z.array(
    z.strictObject({
      peerId: z.string(),
      verificationStatus: z.enum(["unverified", "verified"]),
    }),
  ),
});
const peopleDataSchema: PeopleDataSchema = z.strictObject({
  query: peopleQuerySchema,
  anchor: z.strictObject({
    kind: z.enum(["person", "collective"]),
    configuredKind: z.enum(["person", "team", "organization"]),
    displayName: z.string(),
    administeredBy: z.number().int().nonnegative(),
  }),
  people: z.array(personSchema),
  activeCount: z.number().int().nonnegative(),
  activeAdminCount: z.number().int().nonnegative(),
  suspendedCount: z.number().int().nonnegative(),
  channelTypes: z.array(
    z.strictObject({ type: z.string(), displayName: z.string() }),
  ),
});

/** The people with access to this brain, as the People tab lists them. */
export const peopleRead: ReadDefinition<
  "people",
  SelectedSchema,
  PeopleDataSchema
> = defineRead({
  name: "people",
  description:
    "Read the people with access to this brain: each one's userId, role, status, passkeys, linked channel identities and external brain peers, plus the brain's anchor, how many are active, and the channel types an identity can be attached on. Pass selected, a userId, to mark one. Change them with admin_act.",
  permission: "admin",
  input: peopleQuerySchema,
  output: peopleDataSchema,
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

function defaultAnchor(
  displayName: string,
  administeredBy: number,
): {
  kind: "person";
  configuredKind: "person";
  displayName: string;
  administeredBy: number;
} {
  return {
    kind: "person",
    configuredKind: "person",
    displayName,
    administeredBy,
  };
}

const peopleWorkspace = defineStudioWorkspace({
  id: "people",
  label: "People",
  // The agent reads and acts through admin_people and admin_act.
  agent: false,
  priority: 10,
  permission: "admin",
  query: peopleQuerySchema,
  data: peopleDataSchema,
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

function personName(
  users: Awaited<ReturnType<AuthBackend["listAdminUsers"]>>,
  userId: string,
): string {
  return users.find((user) => user.userId === userId)?.displayName ?? "person";
}

async function loadBrainAnchor(
  authService: AuthBackend,
): Promise<Awaited<ReturnType<AuthBackend["getBrainAnchor"]>> | undefined> {
  try {
    return await authService.getBrainAnchor();
  } catch (error) {
    if (
      error instanceof Error &&
      error.message === "Brain anchor is not configured"
    ) {
      return undefined;
    }
    throw error;
  }
}

type StatusResult = z.output<StatusResultSchema>;

/** What the People tab and the agent's admin tools run, one place for both. */
export interface PeopleHandlers {
  read(
    caller: OperatorCaller | null,
    input: z.output<SelectedSchema>,
  ): Promise<PeopleData>;
  updateRole(
    caller: OperatorCaller | null,
    input: z.output<typeof roleInputSchema>,
  ): Promise<StatusResult>;
  prepareUpdateRole(
    input: z.output<typeof roleInputSchema>,
  ): Promise<PreparedConfirmation>;
  updateStatus(
    caller: OperatorCaller | null,
    input: z.output<typeof statusInputSchema>,
  ): Promise<StatusResult>;
  prepareUpdateStatus(
    input: z.output<typeof statusInputSchema>,
  ): Promise<PreparedConfirmation>;
  remove(
    caller: OperatorCaller | null,
    input: z.output<UserInputSchema>,
  ): Promise<StatusResult>;
  prepareRemove(
    input: z.output<UserInputSchema>,
  ): Promise<PreparedConfirmation>;
  revokePasskey(
    caller: OperatorCaller | null,
    input: z.output<typeof passkeyInputSchema>,
  ): Promise<StatusResult>;
  prepareRevokePasskey(
    input: z.output<typeof passkeyInputSchema>,
  ): PreparedConfirmation;
  revokeSessions(
    caller: OperatorCaller | null,
    input: z.output<UserInputSchema>,
  ): Promise<StatusResult>;
  prepareRevokeSessions(
    input: z.output<UserInputSchema>,
  ): Promise<PreparedConfirmation>;
  attachIdentity(
    caller: OperatorCaller | null,
    input: z.output<typeof identityInputSchema>,
  ): Promise<StatusResult>;
  detachIdentity(
    caller: OperatorCaller | null,
    input: z.output<typeof identityIdInputSchema>,
  ): Promise<StatusResult>;
  prepareDetachIdentity(
    input: z.output<typeof identityIdInputSchema>,
  ): PreparedConfirmation;
  unlinkPeer(
    caller: OperatorCaller | null,
    input: z.output<typeof unlinkPeerInputSchema>,
  ): Promise<StatusResult>;
  prepareUnlinkPeer(
    input: z.output<typeof unlinkPeerInputSchema>,
  ): PreparedConfirmation;
}

export function createPeopleHandlers(
  runtime: Pick<ServiceRuntime, "auth">,
): PeopleHandlers {
  const auth = (): AuthBackend => requireAuthBackend(runtime);
  const nameOf = async (userId: string): Promise<string> =>
    personName(await auth().listAdminUsers(), userId);
  return {
    read: async (caller, normalized): Promise<PeopleData> => {
      const authService = auth();
      const [configuredAnchor, users, channels] = await Promise.all([
        loadBrainAnchor(authService),
        authService.listAdminUsers(),
        authService.listInvitationChannels(),
      ]);
      const people = users.filter((user) => user.status !== "invited");
      const fallbackAnchor =
        people.find((user) => user.isAnchor) ??
        people.find(
          (user) => user.role === "admin" && user.status === "active",
        );
      const anchor =
        configuredAnchor ??
        defaultAnchor(
          fallbackAnchor?.displayName ?? "Brain owner",
          people.filter(
            (user) => user.role === "admin" && user.status === "active",
          ).length,
        );
      const active = people.filter((user) => user.status === "active");
      const channelNames = new Map(
        channels.map((channel) => [channel.type, channel.displayName]),
      );
      return {
        query: normalized,
        anchor: {
          kind: anchor.kind,
          configuredKind: anchor.configuredKind,
          displayName: anchor.displayName,
          administeredBy: anchor.administeredBy,
        },
        people: people.flatMap((user) => {
          if (user.status === "invited") return [];
          return [
            {
              userId: user.userId,
              displayName: user.displayName,
              role: user.role,
              status: user.status,
              isAnchor: user.isAnchor,
              isSelf: caller?.actor.id === user.userId,
              ...(user.profileEntityId
                ? { profileEntityId: user.profileEntityId }
                : {}),
              passkeys: user.passkeys.map((passkey) => ({
                id: passkey.id,
                kind: passkeyKindLabel(passkey),
                createdAt: passkey.createdAt,
              })),
              identities: user.identities
                .filter(isLinkedIdentity)
                .map((identity) => ({
                  id: identity.id,
                  type: identity.type,
                  displayName:
                    channelNames.get(identity.type) ??
                    capitalize(identity.type),
                  label: identity.label ?? "Connected identity",
                  verified: identity.verifiedAt !== undefined,
                })),
              peers: user.externalPeers.map((peer) => ({
                peerId: peer.peerId,
                verificationStatus: peer.verificationStatus,
              })),
            },
          ];
        }),
        activeCount: active.length,
        activeAdminCount: active.filter((user) => user.role === "admin").length,
        suspendedCount: people.length - active.length,
        channelTypes: channels.map((channel) => ({
          type: channel.type,
          displayName: channel.displayName,
        })),
      };
    },
    updateRole: async (caller, input): Promise<StatusResult> => {
      await auth().updateUserRole(
        input.userId,
        input.role,
        mutationContext(caller),
      );
      return { status: `Role changed to ${capitalize(input.role)}.` };
    },
    prepareUpdateRole: async (input): Promise<PreparedConfirmation> => ({
      summary: `Change ${await nameOf(input.userId)}’s role to ${capitalize(input.role)}?`,
      revision: `${input.userId}:${input.role}`,
    }),
    updateStatus: async (caller, input): Promise<StatusResult> => {
      await auth().updateUserStatus(
        input.userId,
        input.status,
        mutationContext(caller),
      );
      return { status: `Person ${input.status}.` };
    },
    prepareUpdateStatus: async (input): Promise<PreparedConfirmation> => ({
      summary: `${input.status === "active" ? "Reactivate" : "Suspend"} ${await nameOf(input.userId)}?`,
      revision: `${input.userId}:${input.status}`,
    }),
    remove: async (caller, input): Promise<StatusResult> => {
      await auth().deleteSuspendedUser(input.userId, mutationContext(caller));
      return { status: "Suspended person permanently deleted." };
    },
    prepareRemove: async (input): Promise<PreparedConfirmation> => ({
      summary: `Permanently delete ${await nameOf(input.userId)}? Audit history is retained.`,
      revision: input.userId,
    }),
    revokePasskey: async (caller, input): Promise<StatusResult> => {
      await auth().revokePasskey(input.credentialId, mutationContext(caller));
      return { status: "Passkey revoked." };
    },
    prepareRevokePasskey: (input): PreparedConfirmation => ({
      summary: "Revoke this passkey immediately?",
      revision: `${input.userId}:${input.credentialId}`,
    }),
    revokeSessions: async (caller, input): Promise<StatusResult> => {
      const revoked = await auth().revokeUserSessionsAndRefreshTokens(
        input.userId,
        mutationContext(caller),
      );
      return {
        status: `Revoked ${revoked.sessions} sessions and ${revoked.refreshTokens} refresh tokens.`,
      };
    },
    prepareRevokeSessions: async (input): Promise<PreparedConfirmation> => ({
      summary: `Sign ${await nameOf(input.userId)} out everywhere?`,
      revision: input.userId,
    }),
    attachIdentity: async (caller, input): Promise<StatusResult> => {
      await auth().attachIdentity(
        {
          userId: input.userId,
          type: input.type,
          subject: input.subject,
          ...(input.issuer ? { issuer: input.issuer } : {}),
          ...(input.label ? { label: input.label } : {}),
          verifiedAt: Date.now(),
          source: { kind: "admin" },
        },
        mutationContext(caller),
      );
      return { status: "Verified channel attached." };
    },
    detachIdentity: async (caller, input): Promise<StatusResult> => {
      await auth().detachIdentity(input.identityId, mutationContext(caller));
      return { status: "Channel detached." };
    },
    prepareDetachIdentity: (input): PreparedConfirmation => ({
      summary: "Detach this channel identity?",
      revision: `${input.userId}:${input.identityId}`,
    }),
    unlinkPeer: async (caller, input): Promise<StatusResult> => {
      await auth().unlinkExternalPeer(input, mutationContext(caller));
      return { status: "External peer unlinked from the local person." };
    },
    prepareUnlinkPeer: (input): PreparedConfirmation => ({
      summary: `Unlink ${input.peerId}? Local access will not change.`,
      revision: `${input.peerId}:${input.userId}`,
    }),
  };
}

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
        load: ({ query, caller }) =>
          handlers.read(caller, query.get(peopleQuerySchema)),
      });
    },
  });
  return adminWorkspaceSource(registration, peopleWorkspace.actions);
}
