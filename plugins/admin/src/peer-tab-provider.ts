import type {
  AuthBackend,
  ServiceRuntime,
  RuntimeStudioOperatorBlock,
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
  type OperatorViewBlock,
  type ReadDefinition,
} from "@brains/sdk/services";
import { capitalize } from "@brains/utils/string-utils";
import { z } from "@brains/utils/zod";
import {
  invitationChannelSchema,
  invitationDeliveryFields,
  invitationDeliveryModes,
  invitationRoleField,
  setupResultPresentation as setupResultPresentationFor,
  setupResultSchema,
  statusResultSchema,
} from "./setup-forms";
import {
  adminUserOptions,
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

type PeersQuerySchema = Strict<{
  peerId: z.ZodOptional<z.ZodString>;
  displayName: z.ZodOptional<z.ZodString>;
}>;
const peersQuerySchema: PeersQuerySchema = z.strictObject({
  peerId: z.string().trim().max(2_000).optional(),
  displayName: z.string().trim().max(200).optional(),
});
const inviteInputSchema = z.strictObject({
  peerId: z.string().trim().min(1).max(2_000),
  displayName: z.string().trim().min(1).max(200),
  role: z.enum(["admin", "trusted"]),
  deliveryType: z.string().trim().min(1).max(64),
  deliverySubject: z.string().trim().min(1).max(1_000),
  deliveryLabel: z.string().trim().min(1).max(200).optional(),
  deliveryMode: z.enum(["automatic", "manual"]),
});
type LinkInputSchema = Strict<{ peerId: z.ZodString; userId: z.ZodString }>;
const linkInputSchema: LinkInputSchema = z.strictObject({
  peerId: z.string().trim().min(1).max(2_000),
  userId: z.string().min(1),
});

const invitePeer = defineWorkspaceAction({
  name: "invite-external-peer-person",
  label: "Invite peer person",
  // Its output is a setup link, a credential: shown in Studio, never to the agent.
  agent: false,
  permission: "admin",
  confirmation: {
    kind: "static",
    message: "Create this local member and bind them to the external peer?",
  },
  input: inviteInputSchema,
  output: setupResultSchema,
});
export const linkExternalPeer: ActionDefinition<
  "link-external-peer",
  LinkInputSchema,
  StatusResultSchema
> = defineAction({
  name: "link-external-peer",
  description:
    "Link an external brain peer to an existing local person; local access does not change. Takes { peerId, userId }, the person as admin_people lists them. The admin is asked to confirm.",
  permission: "admin",
  confirmation: { kind: "prepared" },
  input: linkInputSchema,
  output: statusResultSchema,
});
const linkPeer = workspaceActionOf(linkExternalPeer, {
  label: "Link an existing person",
});

type PeersDataSchema = Strict<{
  query: PeersQuerySchema;
  peers: z.ZodArray<
    Strict<{
      peerId: z.ZodString;
      displayName: z.ZodString;
      role: z.ZodEnum<{ admin: "admin"; trusted: "trusted"; public: "public" }>;
      verificationStatus: z.ZodEnum<{
        unverified: "unverified";
        verified: "verified";
      }>;
      createdAt: z.ZodNumber;
    }>
  >;
  people: z.ZodArray<Strict<{ userId: z.ZodString; displayName: z.ZodString }>>;
  channels: z.ZodArray<typeof invitationChannelSchema>;
}>;
export type PeersData = z.output<PeersDataSchema>;

const peersDataSchema: PeersDataSchema = z.strictObject({
  query: peersQuerySchema,
  peers: z.array(
    z.strictObject({
      peerId: z.string(),
      displayName: z.string(),
      role: z.enum(["admin", "trusted", "public"]),
      verificationStatus: z.enum(["unverified", "verified"]),
      createdAt: z.number(),
    }),
  ),
  people: z.array(
    z.strictObject({ userId: z.string(), displayName: z.string() }),
  ),
  channels: z.array(invitationChannelSchema),
});

type EmptySchema = Strict<Record<never, never>>;

/** The external brain peers linked to local people. */
export const peersRead: ReadDefinition<"peers", EmptySchema, PeersDataSchema> =
  defineRead({
    name: "peers",
    description:
      "Read the external brain peers linked to local people: each peer's id, the person, their role, whether the link is verified and when it was made; plus the people a peer can be linked to. Link and unlink them with admin_act.",
    permission: "admin",
    input: z.strictObject({}),
    output: peersDataSchema,
  });

type PeerAction = typeof invitePeer | typeof linkPeer;
type PeerBlock = OperatorViewBlock<PeerAction>;

function requiredPeerRegion(
  blocks: readonly RuntimeStudioOperatorBlock[],
  id: string,
): RuntimeStudioOperatorRegionBlock {
  const matches = blocks.filter((block) => block.id === id);
  if (matches.length !== 1) {
    throw new Error(`Peer tab composition requires block "${id}" exactly once`);
  }
  const block = matches[0];
  if (!block) {
    throw new Error(`Peer tab composition requires block "${id}" exactly once`);
  }
  switch (block.type) {
    case "tabs":
    case "detail":
    case "columns":
      throw new Error(`Peer tab composition block "${id}" must be a region`);
    default:
      return block;
  }
}

export function selectPeerTabSections(
  blocks: readonly RuntimeStudioOperatorBlock[],
): {
  readonly people: readonly RuntimeStudioOperatorRegionBlock[];
  readonly invitations: readonly RuntimeStudioOperatorRegionBlock[];
} {
  const inviteId = blocks.some((block) => block.id === "invite-peer")
    ? "invite-peer"
    : "invite-peer-unavailable";
  return {
    people: [
      requiredPeerRegion(blocks, "peers"),
      requiredPeerRegion(blocks, "link-peer"),
      requiredPeerRegion(blocks, inviteId),
    ],
    invitations: [requiredPeerRegion(blocks, inviteId)],
  };
}

const setupResultPresentation = setupResultPresentationFor(
  "Peer invitation setup",
);

const peerTabProvider = defineStudioWorkspace({
  id: "peers",
  label: "Peers",
  // The agent reads and acts through admin_peers and admin_act.
  agent: false,
  priority: 12,
  permission: "admin",
  query: peersQuerySchema,
  data: peersDataSchema,
  actions: [invitePeer, linkPeer],
  view: ({ data }) => {
    const deliveryModes = invitationDeliveryModes(data.channels);
    const blocks: PeerBlock[] = [
      {
        type: "stats",
        id: "peer-summary",
        items: [
          { label: "Linked peers", value: data.peers.length },
          {
            label: "Verified",
            value: data.peers.filter(
              (peer) => peer.verificationStatus === "verified",
            ).length,
          },
          { label: "Available people", value: data.people.length },
        ],
      },
    ];
    if (data.channels.length > 0 && deliveryModes.length > 0) {
      blocks.push({
        type: "card",
        id: "invite-peer",
        label: "Peer-first invitation",
        blocks: [
          {
            type: "text",
            text: "Create a local member for a person known first through another brain, then issue their single-use passkey setup link.",
          },
          {
            type: "action",
            action: invitePeer,
            input: {
              ...(data.query.peerId ? { peerId: data.query.peerId } : {}),
              ...(data.query.displayName
                ? { displayName: data.query.displayName }
                : {}),
            },
            form: {
              presentation: "disclosure",
              submitLabel: "Invite peer person",
              fields: {
                peerId: { label: "External peer ID", control: "text" },
                displayName: { label: "Display name", control: "text" },
                role: invitationRoleField("Local role"),
                ...invitationDeliveryFields(data.channels, deliveryModes),
              },
            },
            result: setupResultPresentation,
          },
        ],
      });
    } else {
      blocks.push({
        type: "notice",
        id: "invite-peer-unavailable",
        tone: "warn",
        text: "No invitation delivery channel is currently available.",
      });
    }
    blocks.push(
      {
        type: "card",
        id: "link-peer",
        label: "Link an existing person",
        blocks: [
          {
            type: "action",
            action: linkPeer,
            input: {
              ...(data.query.peerId ? { peerId: data.query.peerId } : {}),
            },
            form: {
              submitLabel: "Link peer",
              fields: {
                peerId: { label: "External peer ID", control: "text" },
                userId: {
                  label: "Local person",
                  control: "select",
                  options: data.people.map((person) => ({
                    value: person.userId,
                    label: person.displayName,
                  })),
                },
              },
            },
          },
        ],
      },
      {
        type: "table",
        id: "peers",
        empty: "No external peers linked.",
        columns: [
          { key: "peer", label: "Peer" },
          { key: "person", label: "Local person" },
          { key: "role", label: "Local role" },
          { key: "verification", label: "Verification" },
          { key: "linked", label: "Linked" },
        ],
        rows: data.peers.map((peer) => ({
          id: `${peer.peerId}:${peer.displayName}`,
          cells: {
            peer: peerOriginLabel(peer.peerId),
            person: peer.displayName,
            role: peer.role,
            verification: peer.verificationStatus,
            linked: formatWorkspaceDate(peer.createdAt),
          },
          compact: {
            title: peerOriginLabel(peer.peerId),
            metadata: [
              peer.displayName,
              capitalize(peer.role),
              formatWorkspaceDate(peer.createdAt),
            ],
            badges: [
              {
                label: capitalize(peer.verificationStatus),
                tone: peer.verificationStatus === "verified" ? "good" : "warn",
              },
            ],
          },
        })),
      },
    );
    return {
      kicker: "Network administration",
      title: "Peers",
      description:
        "List external brain relationships, invite peer-first people, and link known peers to existing members.",
      status: { label: `${data.peers.length} linked` },
      blocks,
    };
  },
});

type StatusResult = z.output<StatusResultSchema>;

/** What the Peers tab and the agent's admin tools run, one place for both. */
export interface PeerHandlers {
  read(query: z.output<PeersQuerySchema>): Promise<PeersData>;
  link(
    caller: OperatorCaller | null,
    input: z.output<LinkInputSchema>,
  ): Promise<StatusResult>;
  prepareLink(input: z.output<LinkInputSchema>): Promise<PreparedConfirmation>;
}

export function createPeerHandlers(
  runtime: Pick<ServiceRuntime, "auth">,
): PeerHandlers {
  const auth = (): AuthBackend => requireAuthBackend(runtime);
  return {
    read: async (normalized): Promise<PeersData> => {
      const [users, channels] = await Promise.all([
        auth().listAdminUsers(),
        auth().listInvitationChannels(),
      ]);
      const people = users.filter((user) => user.status !== "invited");
      return {
        query: normalized,
        peers: users.flatMap((user) =>
          user.externalPeers.map((peer) => ({
            peerId: peer.peerId,
            displayName: user.displayName,
            role: user.role,
            verificationStatus: peer.verificationStatus,
            createdAt: peer.createdAt,
          })),
        ),
        people: adminUserOptions(people),
        channels: channels
          .filter((channel) => channel.deliveryModes.length > 0)
          .map((channel) => ({
            type: channel.type,
            displayName: channel.displayName,
            subjectLabel: channel.subjectLabel,
            deliveryModes: channel.deliveryModes,
          })),
      };
    },
    link: async (caller, input): Promise<StatusResult> => {
      await auth().linkExternalPeer(
        { peerId: input.peerId, userId: input.userId },
        mutationContext(caller),
      );
      return { status: "External peer linked to the local person." };
    },
    prepareLink: async (input): Promise<PreparedConfirmation> => {
      const users = await auth().listAdminUsers();
      const displayName =
        users.find((user) => user.userId === input.userId)?.displayName ??
        "person";
      return {
        summary: `Link ${input.peerId} to ${displayName}? Local access does not change.`,
        revision: `${input.peerId}:${input.userId}`,
      };
    },
  };
}

export function createPeerTabSource(
  runtime: ServiceRuntime,
  handlers: PeerHandlers = createPeerHandlers(runtime),
): AdminWorkspaceSource {
  const authService = requireAuthBackend(runtime);
  const registration = runtime.studio.source({
    definition: peerTabProvider,
    bind: (bindingContext) => {
      const invite = invitePeer.bind(
        bindingContext,
        async ({ input, caller }) => {
          const access = await authService.inviteExternalPeerPerson(
            {
              peerId: input.peerId,
              displayName: input.displayName,
              role: input.role,
              delivery: {
                type: input.deliveryType,
                subject: input.deliverySubject,
                ...(input.deliveryLabel ? { label: input.deliveryLabel } : {}),
                mode: input.deliveryMode,
              },
            },
            mutationContext(caller),
          );
          return {
            status: `Created ${access.user.displayName} and linked ${access.peer.peerId}. Deliver only through ${access.registration.delivery.label}.`,
            setupUrl: access.registration.setupUrl,
            expiresAt: new Date(
              access.registration.expiresAt * 1_000,
            ).toISOString(),
          };
        },
      );
      return peerTabProvider.bind(bindingContext, {
        actions: [
          invite,
          linkPeer.bind(
            bindingContext,
            ({ input, caller }) => handlers.link(caller, input),
            ({ input }) => handlers.prepareLink(input),
          ),
        ],
        load: ({ query }) => handlers.read(query.get(peersQuerySchema)),
      });
    },
  });
  return adminWorkspaceSource(registration, peerTabProvider.actions);
}
