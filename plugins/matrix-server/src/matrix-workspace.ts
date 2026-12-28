import {
  defineAction,
  defineRead,
  defineStudioWorkspace,
  defineWorkspaceAction,
  workspaceActionOf,
  type ActionDefinition,
  type OperatorCaller,
  type ReadDefinition,
  type WorkspaceActionResultDefinition,
} from "@brains/sdk/services";
import type { ServiceStudio } from "@brains/sdk/internal/service-runtime";
import { SdkError } from "@brains/contracts";
import { getErrorMessage } from "@brains/utils/error";
import { z } from "@brains/utils/zod";
import type { PendingApproval } from "./devices/protocol";
import type { PersonState } from "./person-devices";

/** The device approvals the workspace reads and settles, per person. */
export interface ApprovalsLike {
  pending(userId: string): PendingApproval | undefined;
  confirm(userId: string, id: string): Promise<void>;
  decline(userId: string, id: string): Promise<void>;
}

/** A Matrix account from another server, linked to the person. */
export interface LinkedAccount {
  id: string;
  matrixUserId: string;
  /** The host of the linked brain it came with, and goes with. */
  brain?: string | undefined;
}

/** What the Matrix workspace reads and changes, for one person at a time. */
export interface MatrixWorkspaceDeps {
  store: { get(userId: string): Promise<PersonState | null> };
  approvals: ApprovalsLike;
  linked: {
    list(userId: string): Promise<LinkedAccount[]>;
    unlink(userId: string, id: string): Promise<void>;
  };
  links: {
    start(input: { userId: string; matrixUserId: string }): Promise<void>;
  };
}

const recoveryKeySchema: z.ZodObject<
  { recoveryKey: z.ZodString },
  z.core.$strict
> = z.strictObject({ recoveryKey: z.string() });

const showRecoveryKey = defineWorkspaceAction({
  name: "show-recovery-key",
  label: "Show recovery key",
  // Its output is the recovery key: shown in Studio, never to the agent.
  agent: false,
  permission: "public",
  confirmation: {
    kind: "static",
    message:
      "Show your Matrix recovery key? Anyone who sees it can read your encrypted messages. Use it only to confirm a new device.",
  },
  input: z.object({}),
  output: recoveryKeySchema,
});

type IdInput = z.ZodObject<{ id: z.ZodString }>;
const idInput: IdInput = z.object({ id: z.string().min(1) });

export const matrixApproveDevice: ActionDefinition<
  "approve-device",
  IdInput,
  z.ZodObject<{ approved: z.ZodBoolean }>
> = defineAction({
  name: "approve-device",
  description:
    "Approve the caller's new Matrix device waiting for approval, once they say its emoji match the ones matrix-server_account shows. Takes the pending approval's id.",
  permission: "public",
  confirmation: {
    kind: "static",
    message:
      "Approve this device? It will read and send your encrypted messages.",
  },
  input: idInput,
  output: z.object({ approved: z.boolean() }),
});

export const matrixDeclineDevice: ActionDefinition<
  "decline-device",
  IdInput,
  z.ZodObject<{ declined: z.ZodBoolean }>
> = defineAction({
  name: "decline-device",
  description:
    "Decline the caller's new Matrix device waiting for approval, when its emoji do not match. Takes the pending approval's id.",
  permission: "public",
  input: idInput,
  output: z.object({ declined: z.boolean() }),
});

/** For people who write from a connected channel, such as one on Discord. */
export const matrixAskRemoval: ActionDefinition<
  "ask-removal",
  z.ZodObject<Record<never, never>>,
  z.ZodObject<{ asked: z.ZodBoolean }>
> = defineAction({
  name: "ask-removal",
  description:
    "Pass on that the caller wants what they wrote in a channel connected to this room, such as one on Discord, removed from the room and from the conversation the brain stored. An admin sees the request in Studio under Who is here, and removes the messages there; nothing is removed yet. Notes, decisions, insights and action items made from it stay until an admin deletes them. What they wrote also stays in that other app, where they can delete it themselves. False when the caller wrote nothing from such a channel.",
  permission: "public",
  input: z.object({}),
  output: z.object({ asked: z.boolean() }),
});

const linkAccount = defineWorkspaceAction({
  name: "link-account",
  label: "Link a Matrix account",
  // It binds the operator's own browser session: Studio only.
  agent: false,
  permission: "public",
  input: z.object({ matrixUserId: z.string().trim().min(1).max(255) }),
  output: z.object({ sent: z.boolean() }),
});

export const matrixUnlinkAccount: ActionDefinition<
  "unlink-account",
  IdInput,
  z.ZodObject<{ unlinked: z.ZodBoolean }>
> = defineAction({
  name: "unlink-account",
  description:
    "Unlink a Matrix account from another server that the caller linked; the brain no longer knows its messages are theirs. Takes the linked account's id from matrix-server_account.",
  permission: "public",
  confirmation: {
    kind: "static",
    message:
      "Unlink this Matrix account? This brain will no longer know messages from it are yours.",
  },
  input: idInput,
  output: z.object({ unlinked: z.boolean() }),
});

const approveDevice = workspaceActionOf(matrixApproveDevice, {
  label: "They match",
});
const declineDevice = workspaceActionOf(matrixDeclineDevice, {
  label: "They don't match",
});
const unlinkAccount = workspaceActionOf(matrixUnlinkAccount, {
  label: "Unlink",
});

const recoveryKeyResult: WorkspaceActionResultDefinition<
  typeof recoveryKeySchema
> = {
  title: "Your Matrix recovery key",
  fields: {
    recoveryKey: { label: "Recovery key", copyable: true, sensitive: true },
  },
};

type LinkOutcome = z.ZodOptional<
  z.ZodEnum<{ linked: "linked"; failed: "failed" }>
>;
const querySchema: z.ZodObject<{ link: LinkOutcome }> = z.object({
  link: z.enum(["linked", "failed"]).optional(),
});

type LinkedSchema = z.ZodArray<
  z.ZodObject<{
    id: z.ZodString;
    matrixUserId: z.ZodString;
    brain: z.ZodOptional<z.ZodString>;
  }>
>;
const linkedSchema: LinkedSchema = z.array(
  z.object({
    id: z.string(),
    matrixUserId: z.string(),
    // Set for an account that came with a brain the person linked.
    brain: z.string().optional(),
  }),
);

type PendingSchema = z.ZodObject<{
  id: z.ZodString;
  deviceId: z.ZodString;
  emoji: z.ZodArray<z.ZodObject<{ symbol: z.ZodString; name: z.ZodString }>>;
}>;
const pendingSchema: PendingSchema = z.object({
  id: z.string(),
  deviceId: z.string(),
  emoji: z.array(z.object({ symbol: z.string(), name: z.string() })),
});

type WorkspaceDataSchema = z.ZodDiscriminatedUnion<
  [
    z.ZodObject<{
      keys: z.ZodLiteral<"held">;
      matrixUserId: z.ZodString;
      pending: z.ZodOptional<PendingSchema>;
      linked: LinkedSchema;
      link: LinkOutcome;
    }>,
    z.ZodObject<{
      keys: z.ZodLiteral<"elsewhere">;
      matrixUserId: z.ZodString;
      linked: LinkedSchema;
      link: LinkOutcome;
    }>,
    z.ZodObject<{ keys: z.ZodLiteral<"none"> }>,
  ]
>;
const workspaceDataSchema: WorkspaceDataSchema = z.discriminatedUnion("keys", [
  z.object({
    keys: z.literal("held"),
    matrixUserId: z.string(),
    pending: pendingSchema.optional(),
    linked: linkedSchema,
    link: querySchema.shape.link,
  }),
  z.object({
    keys: z.literal("elsewhere"),
    matrixUserId: z.string(),
    linked: linkedSchema,
    link: querySchema.shape.link,
  }),
  z.object({ keys: z.literal("none") }),
]);

/** The caller's own Matrix account: whether the brain holds their keys, a device waiting for approval, and the accounts they linked. */
export const matrixAccount: ReadDefinition<
  "account",
  z.ZodObject<Record<never, never>>,
  WorkspaceDataSchema
> = defineRead({
  name: "account",
  description:
    "Read the caller's own Matrix account on this brain: their Matrix id, whether the brain holds their encryption keys, a new device waiting for approval with the emoji to compare, and the accounts from other servers they linked, with the brain an account came with, if any; that one goes only when the brain is removed in Studio. Approve or decline a device and unlink an account with matrix-server_act.",
  permission: "public",
  input: z.object({}),
  output: workspaceDataSchema,
});

interface Notice {
  type: "notice";
  tone: "good" | "warn";
  text: string;
}

function linkNotice(link: "linked" | "failed" | undefined): Notice[] {
  if (link === "linked") {
    return [
      { type: "notice", tone: "good", text: "Your Matrix account is linked." },
    ];
  }
  if (link === "failed") {
    return [
      {
        type: "notice",
        tone: "warn",
        text: "That link was not valid any more, or was for someone else. Ask for a new one.",
      },
    ];
  }
  return [];
}

const matrixWorkspace = defineStudioWorkspace({
  id: "matrix",
  label: "Matrix",
  description:
    "Your Matrix account on this brain and the keys it keeps for you.",
  priority: 60,
  permission: "public",
  // A person's own Matrix account, keys and devices: theirs alone.
  section: "account",
  // The agent reads and acts on the account through matrix-server_account and _act.
  agent: false,
  query: querySchema,
  data: workspaceDataSchema,
  actions: [
    showRecoveryKey,
    approveDevice,
    declineDevice,
    linkAccount,
    unlinkAccount,
  ],
  // A new device waits only minutes for its emoji, and a new account appears
  // by itself, so the page shows either without being reloaded.
  refresh: ({ data }) => (data.keys === "elsewhere" ? undefined : 3000),
  view: ({ data }) => {
    if (data.keys === "none") {
      return {
        kicker: "Messaging",
        title: "Matrix",
        status: { label: "Not set up yet", tone: "neutral" },
        blocks: [
          {
            type: "text",
            text: "Your brain sets up your Matrix account and its encryption shortly after you join. Come back in a minute.",
          },
        ],
      };
    }
    const linked = {
      type: "card" as const,
      id: "matrix-linked-accounts",
      label: "Accounts on other servers",
      blocks: [
        {
          type: "text" as const,
          text: data.linked.length
            ? "Messages from these accounts are yours to this brain."
            : "Your Matrix account on another brain comes along when you link that brain under Account → Security.",
        },
        ...data.linked.flatMap((account) =>
          account.brain
            ? [
                {
                  type: "text" as const,
                  text: `${account.matrixUserId} · through ${account.brain}, the brain you linked`,
                },
              ]
            : [
                { type: "text" as const, text: account.matrixUserId },
                {
                  type: "actions" as const,
                  items: [{ action: unlinkAccount, input: { id: account.id } }],
                },
              ],
        ),
        {
          type: "text" as const,
          text: "For a Matrix account that is not on a brain you linked: enter it, and open the link your brain sends to it while signed in here.",
        },
        {
          type: "action" as const,
          action: linkAccount,
          input: {},
          form: {
            submitLabel: "Send link",
            fields: {
              matrixUserId: { label: "Matrix id", control: "text" as const },
            },
          },
        },
      ],
    };
    if (data.keys === "elsewhere") {
      return {
        kicker: "Messaging",
        title: "Matrix",
        description: data.matrixUserId,
        status: { label: "Keys kept elsewhere", tone: "neutral" },
        blocks: [
          ...linkNotice(data.link),
          {
            type: "text",
            text: "Another Matrix app set up your encryption before your brain did, so your recovery key is wherever you saved it there. Your brain holds no copy.",
          },
          linked,
        ],
      };
    }
    const pending = data.pending;
    return {
      kicker: "Messaging",
      title: "Matrix",
      description: data.matrixUserId,
      status: pending
        ? { label: "A new device is waiting", tone: "warn" }
        : { label: "Your brain keeps your keys", tone: "good" },
      blocks: [
        ...linkNotice(data.link),
        ...(pending
          ? [
              {
                type: "card" as const,
                id: "matrix-pending-device",
                label: `New device: ${pending.deviceId}`,
                blocks: [
                  {
                    type: "text" as const,
                    text: "Your device chose “Use another device”. Check that it shows these emoji, in this order:",
                  },
                  {
                    type: "text" as const,
                    text: pending.emoji
                      .map((emoji) => `${emoji.symbol} ${emoji.name}`)
                      .join("  ·  "),
                  },
                  {
                    type: "actions" as const,
                    items: [
                      { action: approveDevice, input: { id: pending.id } },
                      { action: declineDevice, input: { id: pending.id } },
                    ],
                  },
                ],
              },
            ]
          : []),
        {
          type: "text",
          text: "Sign in to any Matrix app with your brain. When a new device asks you to confirm your identity, choose “Use another device” and approve it here, or choose “Use recovery key” and paste the key below.",
        },
        {
          type: "action",
          action: showRecoveryKey,
          input: {},
          result: recoveryKeyResult,
        },
        linked,
      ],
    };
  },
});

/** The person a Studio call is for; Matrix keys belong to them alone. */
function personId(caller: OperatorCaller | null): string {
  if (!caller) {
    throw new SdkError("permission_denied", {
      publicMessage: "Sign in to see your Matrix account",
    });
  }
  return caller.actor.id;
}

type MatrixAccount = z.output<WorkspaceDataSchema>;
type Link = z.output<LinkOutcome>;

/** What Studio's Matrix page and the agent's tools run, one place for both. */
export interface MatrixHandlers {
  account(caller: OperatorCaller | null, link?: Link): Promise<MatrixAccount>;
  approve(
    caller: OperatorCaller | null,
    id: string,
  ): Promise<{ approved: boolean }>;
  decline(
    caller: OperatorCaller | null,
    id: string,
  ): Promise<{ declined: boolean }>;
  unlink(
    caller: OperatorCaller | null,
    id: string,
  ): Promise<{ unlinked: boolean }>;
}

export function matrixHandlers(deps: MatrixWorkspaceDeps): MatrixHandlers {
  const { store, approvals } = deps;
  return {
    account: async (caller, link): Promise<MatrixAccount> => {
      const userId = personId(caller);
      const held = await store.get(userId);
      if (!held || held.keys === "setting-up") return { keys: "none" };
      const linked = await deps.linked.list(userId);
      if (held.keys === "elsewhere") {
        return {
          keys: "elsewhere",
          matrixUserId: held.matrixUserId,
          linked,
          link,
        };
      }
      const pending = approvals.pending(userId);
      return {
        keys: "held",
        matrixUserId: held.matrixUserId,
        linked,
        link,
        ...(pending
          ? {
              pending: {
                id: pending.id,
                deviceId: pending.deviceId,
                emoji: pending.emoji,
              },
            }
          : {}),
      };
    },
    approve: async (caller, id): Promise<{ approved: boolean }> => {
      await settle(() => approvals.confirm(personId(caller), id));
      return { approved: true };
    },
    decline: async (caller, id): Promise<{ declined: boolean }> => {
      await settle(() => approvals.decline(personId(caller), id));
      return { declined: true };
    },
    unlink: async (caller, id): Promise<{ unlinked: boolean }> => {
      const userId = personId(caller);
      const account = (await deps.linked.list(userId)).find(
        (candidate) => candidate.id === id,
      );
      if (!account) {
        throw new SdkError("not_found", {
          publicMessage: "No such linked Matrix account",
        });
      }
      // The next sign-in through that brain would bring it back.
      if (account.brain) {
        throw new SdkError("conflict", {
          publicMessage: `This account came with a brain you linked. Remove ${account.brain} under Account → Security to unlink it.`,
        });
      }
      await deps.linked.unlink(userId, id);
      return { unlinked: true };
    },
  };
}

/** The person's own Matrix page in Studio; returns where it lives. */
export async function registerMatrixWorkspace(
  studio: ServiceStudio,
  deps: MatrixWorkspaceDeps,
  handlers: MatrixHandlers = matrixHandlers(deps),
): Promise<string | undefined> {
  if (!studio.isAvailable()) return undefined;
  const { store } = deps;
  const registration = studio.source({
    definition: matrixWorkspace,
    bind: (binding) =>
      matrixWorkspace.bind(binding, {
        load: ({ caller, query }) =>
          handlers.account(caller, query.get(querySchema).link),
        actions: [
          showRecoveryKey.bind(binding, async ({ caller }) => {
            const held = await store.get(personId(caller));
            if (held?.keys !== "held") {
              throw new SdkError("conflict", {
                publicMessage:
                  "Your brain does not hold a Matrix recovery key for you",
              });
            }
            return { recoveryKey: held.recoveryKey };
          }),
          approveDevice.bind(binding, ({ caller, input }) =>
            handlers.approve(caller, input.id),
          ),
          declineDevice.bind(binding, ({ caller, input }) =>
            handlers.decline(caller, input.id),
          ),
          linkAccount.bind(binding, async ({ caller, input }) => {
            try {
              await deps.links.start({
                userId: personId(caller),
                matrixUserId: input.matrixUserId,
              });
            } catch (error) {
              throw new SdkError("invalid_input", {
                publicMessage: getErrorMessage(
                  error,
                  "Could not send the link",
                ),
              });
            }
            return { sent: true };
          }),
          unlinkAccount.bind(binding, ({ caller, input }) =>
            handlers.unlink(caller, input.id),
          ),
        ],
      }),
  });
  return studio.register(registration);
}

/** Settle an approval; one that expired or is not the person's is gone. */
async function settle(operation: () => Promise<void>): Promise<void> {
  try {
    await operation();
  } catch {
    // Expired, already answered, or another person's: nothing to settle.
    throw new SdkError("conflict", {
      publicMessage: "That device is no longer waiting; ask it again",
    });
  }
}
