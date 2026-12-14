import {
  defineStudioWorkspace,
  defineWorkspaceAction,
  type OperatorCaller,
  type WorkspaceActionResultDefinition,
} from "@brains/sdk/services";
import type { ServiceStudio } from "@brains/sdk/internal/service-runtime";
import { SdkError } from "@brains/contracts";
import { getErrorMessage } from "@brains/utils/error";
import { z } from "@brains/utils/zod";
import type { PendingApproval } from "./device-approvals";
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

const approveDevice = defineWorkspaceAction({
  name: "approve-device",
  label: "They match",
  permission: "public",
  confirmation: {
    kind: "static",
    message:
      "Approve this device? It will read and send your encrypted messages.",
  },
  input: z.object({ id: z.string().min(1) }),
  output: z.object({ approved: z.boolean() }),
});

const declineDevice = defineWorkspaceAction({
  name: "decline-device",
  label: "They don't match",
  permission: "public",
  input: z.object({ id: z.string().min(1) }),
  output: z.object({ declined: z.boolean() }),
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

const unlinkAccount = defineWorkspaceAction({
  name: "unlink-account",
  label: "Unlink",
  permission: "public",
  confirmation: {
    kind: "static",
    message:
      "Unlink this Matrix account? This brain will no longer know messages from it are yours.",
  },
  input: z.object({ id: z.string().min(1) }),
  output: z.object({ unlinked: z.boolean() }),
});

const recoveryKeyResult: WorkspaceActionResultDefinition<
  typeof recoveryKeySchema
> = {
  title: "Your Matrix recovery key",
  fields: {
    recoveryKey: { label: "Recovery key", copyable: true, sensitive: true },
  },
};

const querySchema = z.object({
  link: z.enum(["linked", "failed"]).optional(),
});

const linkedSchema = z.array(
  z.object({ id: z.string(), matrixUserId: z.string() }),
);

const pendingSchema = z.object({
  id: z.string(),
  deviceId: z.string(),
  emoji: z.array(z.object({ symbol: z.string(), name: z.string() })),
});

const workspaceDataSchema = z.discriminatedUnion("keys", [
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
  section: "brain",
  query: querySchema,
  data: workspaceDataSchema,
  actions: [
    showRecoveryKey,
    approveDevice,
    declineDevice,
    linkAccount,
    unlinkAccount,
  ],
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
            : "Use a Matrix account from another server here too: enter it, and open the link your brain sends to it while signed in here.",
        },
        ...data.linked.flatMap((account) => [
          { type: "text" as const, text: account.matrixUserId },
          {
            type: "actions" as const,
            items: [{ action: unlinkAccount, input: { id: account.id } }],
          },
        ]),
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

/** The person's own Matrix page in Studio; returns where it lives. */
export async function registerMatrixWorkspace(
  studio: ServiceStudio,
  deps: MatrixWorkspaceDeps,
): Promise<string | undefined> {
  if (!studio.isAvailable()) return undefined;
  const { store, approvals } = deps;
  const registration = studio.source({
    definition: matrixWorkspace,
    bind: (binding) =>
      matrixWorkspace.bind(binding, {
        load: async ({ caller, query }) => {
          const userId = personId(caller);
          const { link } = query.get(querySchema);
          const held = await store.get(userId);
          if (!held) return { keys: "none" as const };
          const linked = await deps.linked.list(userId);
          if (held.keys === "elsewhere") {
            return {
              keys: "elsewhere" as const,
              matrixUserId: held.matrixUserId,
              linked,
              link,
            };
          }
          const pending = approvals.pending(userId);
          return {
            keys: "held" as const,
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
          approveDevice.bind(binding, async ({ caller, input }) => {
            await settle(() => approvals.confirm(personId(caller), input.id));
            return { approved: true };
          }),
          declineDevice.bind(binding, async ({ caller, input }) => {
            await settle(() => approvals.decline(personId(caller), input.id));
            return { declined: true };
          }),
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
          unlinkAccount.bind(binding, async ({ caller, input }) => {
            await deps.linked.unlink(personId(caller), input.id);
            return { unlinked: true };
          }),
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
