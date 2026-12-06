import {
  defineStudioWorkspace,
  defineWorkspaceAction,
  type OperatorCaller,
  type WorkspaceActionResultDefinition,
} from "@brains/sdk/services";
import type { ServiceStudio } from "@brains/sdk/internal/service-runtime";
import { SdkError } from "@brains/contracts";
import { z } from "@brains/utils/zod";
import type { PersonState } from "./person-devices";

const recoveryKeySchema: z.ZodObject<
  { recoveryKey: z.ZodString },
  z.core.$strict
> = z.strictObject({ recoveryKey: z.string() });

const showRecoveryKey = defineWorkspaceAction({
  name: "show-recovery-key",
  label: "Show recovery key",
  permission: "public",
  confirmation: {
    kind: "static",
    message:
      "Show your Matrix recovery key? Anyone who sees it can read your encrypted messages. Use it only to confirm a new device.",
  },
  input: z.object({}),
  output: recoveryKeySchema,
});

const recoveryKeyResult: WorkspaceActionResultDefinition<
  typeof recoveryKeySchema
> = {
  title: "Your Matrix recovery key",
  fields: {
    recoveryKey: { label: "Recovery key", copyable: true, sensitive: true },
  },
};

const workspaceDataSchema = z.discriminatedUnion("keys", [
  z.object({ keys: z.literal("held"), matrixUserId: z.string() }),
  z.object({ keys: z.literal("elsewhere"), matrixUserId: z.string() }),
  z.object({ keys: z.literal("none") }),
]);

const matrixWorkspace = defineStudioWorkspace({
  id: "matrix",
  label: "Matrix",
  description:
    "Your Matrix account on this brain and the keys it keeps for you.",
  priority: 60,
  permission: "public",
  section: "brain",
  data: workspaceDataSchema,
  actions: [showRecoveryKey],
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
    if (data.keys === "elsewhere") {
      return {
        kicker: "Messaging",
        title: "Matrix",
        description: data.matrixUserId,
        status: { label: "Keys kept elsewhere", tone: "neutral" },
        blocks: [
          {
            type: "text",
            text: "Another Matrix app set up your encryption before your brain did, so your recovery key is wherever you saved it there. Your brain holds no copy.",
          },
        ],
      };
    }
    return {
      kicker: "Messaging",
      title: "Matrix",
      description: data.matrixUserId,
      status: { label: "Your brain keeps your keys", tone: "good" },
      blocks: [
        {
          type: "text",
          text: "Sign in to any Matrix app with your brain. When a new device asks you to confirm your identity, choose “Use recovery key” and paste the key below.",
        },
        {
          type: "action",
          action: showRecoveryKey,
          input: {},
          result: recoveryKeyResult,
        },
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

/** The person's own Matrix page in Studio, with their recovery key. */
export async function registerMatrixWorkspace(
  studio: ServiceStudio,
  store: { get(userId: string): Promise<PersonState | null> },
): Promise<void> {
  if (!studio.isAvailable()) return;
  const registration = studio.source({
    definition: matrixWorkspace,
    bind: (binding) =>
      matrixWorkspace.bind(binding, {
        load: async ({ caller }) => {
          const held = await store.get(personId(caller));
          return held
            ? { keys: held.keys, matrixUserId: held.matrixUserId }
            : { keys: "none" as const };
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
        ],
      }),
  });
  await studio.register(registration);
}
