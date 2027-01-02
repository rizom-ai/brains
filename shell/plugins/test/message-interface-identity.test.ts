import { describe, expect, it, mock } from "bun:test";
import type { AuthIdentityAccessResolution } from "@brains/contracts";
import { createSilentLogger } from "@brains/test-utils";
import { PermissionService } from "@brains/templates";
import { z } from "@brains/utils/zod";
import {
  defineMessageInterface,
  instantiatePluginPackageDefinition,
} from "../src";
import type { MessageReceiver } from "../src/public/interface-definition";
import { createPluginHarness } from "../src/test/harness";
import { createMockAuthBackend } from "../src/test/mock-auth-backend";
import { createTempDataDir } from "../src/test/temp-dir";

const usage = { promptTokens: 1, completionTokens: 1, totalTokens: 2 };

const turnSchema = z.object({
  userPermissionLevel: z.string(),
  isAnchor: z.boolean(),
  actor: z.unknown(),
});

/**
 * What the agent is handed for a message from this sender in Campfire, where
 * `brain.yaml` trusts `listed` and names `owner` the brain's Anchor.
 */
async function turnOf(
  sender: string,
  /** What the brain's People say of the sender; nothing without auth. */
  access?: AuthIdentityAccessResolution,
): Promise<z.output<typeof turnSchema> & { asked: unknown[] }> {
  let receiver: MessageReceiver | undefined;
  const definition = defineMessageInterface(
    {
      id: "campfire",
      config: z.object({}),
      channel: {
        type: "campfire",
        displayName: "Campfire",
        subjectLabel: "User",
        recipient: z.string(),
      },
    },
    {
      async listen({ signal, health, messages }) {
        receiver = messages;
        health.ready();
        await new Promise<void>((resolve) =>
          signal.addEventListener("abort", () => resolve(), { once: true }),
        );
      },
      send: () => "message-1",
    },
  );
  const harness = createPluginHarness({
    logger: createSilentLogger(),
    dataDir: await createTempDataDir("message-identity-"),
  });
  harness.setPermissionService(
    new PermissionService({
      trusted: ["campfire:listed"],
      anchors: ["campfire:owner"],
    }),
  );
  const chat = mock(async () => ({ text: "Hello", usage }));
  harness.setAgentService({
    chat,
    confirmPendingAction: async () => ({ text: "Confirmed", usage }),
    invalidateAgent: () => {},
  });
  const asked: unknown[] = [];
  if (access)
    harness
      .getMockShell()
      .getAuthRegistry()
      .bindBackend(
        createMockAuthBackend({
          resolveIdentityAccess: async (input) => {
            asked.push(input);
            return access;
          },
        }),
      );
  const [plugin] = instantiatePluginPackageDefinition(
    definition,
    {},
    { name: "@fixture/campfire", version: "0.1.0" },
  );
  if (!plugin) throw new Error("The message interface was not created");
  await harness.installPlugin(plugin);
  await harness.finalizeRegistration();
  await harness
    .getMockShell()
    .getDaemonRegistry()
    .start(`${plugin.id}:listener`);
  if (!receiver) throw new Error("The listener did not start");
  await receiver.receiveAuthenticated({
    sender: { id: sender, displayName: "As Campfire has it" },
    channel: { id: "room-1" },
    text: "Hi",
  });
  const call: unknown[] | undefined = chat.mock.calls.at(-1);
  return { ...turnSchema.parse(call?.[2]), asked };
}

const mira = {
  userId: "usr_mira",
  personId: "per_mira",
  displayName: "Mira",
  role: "trusted",
  status: "active",
  permissionLevel: "trusted",
  isAnchor: false,
  canonicalId: "user:mira",
} as const;

describe("who a message interface's sender is", () => {
  it("is the person their account is attached to, with that person's role", async () => {
    const turn = await turnOf("mira", { state: "resolved", principal: mira });

    expect(turn.asked).toEqual([{ type: "campfire", subject: "mira" }]);
    expect(turn.userPermissionLevel).toBe("trusted");
    expect(turn.actor).toMatchObject({
      identity: {
        kind: "user",
        userId: "usr_mira",
        canonicalId: "user:mira",
      },
      displayName: "Mira",
      interfaceType: "campfire",
      role: "user",
    });
  });

  it("is no more than that person, whatever the configuration grants the account", async () => {
    const turn = await turnOf("owner", {
      state: "resolved",
      principal: { ...mira, role: "public", permissionLevel: "public" },
    });

    expect(turn.userPermissionLevel).toBe("public");
    expect(turn.isAnchor).toBe(false);
  });

  it("is nobody once the person is suspended, whatever the configuration grants the account", async () => {
    const turn = await turnOf("listed", { state: "denied" });

    expect(turn.userPermissionLevel).toBe("public");
    expect(turn.isAnchor).toBe(false);
    expect(turn.actor).toMatchObject({
      identity: { kind: "external" },
      displayName: "As Campfire has it",
    });
  });

  it("is what the configuration says for an account of nobody, and in a brain without people", async () => {
    for (const access of [{ state: "unbound" } as const, undefined]) {
      expect(await turnOf("listed", access)).toMatchObject({
        userPermissionLevel: "trusted",
        isAnchor: false,
        actor: { identity: { kind: "external" } },
      });
      expect(await turnOf("owner", access)).toMatchObject({ isAnchor: true });
      expect(await turnOf("stranger", access)).toMatchObject({
        userPermissionLevel: "public",
        isAnchor: false,
      });
    }
  });
});
