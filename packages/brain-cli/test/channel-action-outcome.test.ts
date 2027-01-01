import { afterAll, beforeAll, expect, it } from "bun:test";
import type { App } from "@brains/app";
import { authServiceOf } from "@brains/auth-service";
import type { Shell } from "@brains/core";
import { createTestDirectory } from "@brains/test-utils";
import { MockLanguageModelV3 } from "ai/test";
import { createFullPresetApp, fullPresetYaml } from "./helpers/full-preset-app";
import {
  MockLoadAIService,
  MockLoadTracker,
} from "./helpers/mocked-ai-load-services";

/**
 * One whole brain, asked in a channel for what the person may do and the
 * channel may not see: the model hears that it was done, so nobody is told it
 * failed and asks for it twice.
 */

type Reply = Awaited<ReturnType<MockLanguageModelV3["doGenerate"]>>;

const usage: Reply["usage"] = {
  inputTokens: { total: 1, noCache: 1, cacheRead: 0, cacheWrite: 0 },
  outputTokens: { total: 1, text: 1, reasoning: 0 },
};

/** What is said of it: that it ran, and nothing of what it returned. */
const ran = {
  success: true,
  message: expect.stringContaining("It ran."),
  data: {},
};

let directory: Awaited<ReturnType<typeof createTestDirectory>>;
let app: App;
let shell: Shell;
let admin: string;
let member: string;
/** The call the model makes in the next turn. */
let call: { toolName: string; batch: Record<string, unknown> };
/** What the model was told of it. */
let told: unknown;

const model = new MockLanguageModelV3({
  doGenerate: async ({ prompt }): Promise<Reply> => {
    const results = prompt.flatMap(({ role, content }) =>
      role === "tool" ? content : [],
    );
    told = results.at(-1);
    return told
      ? {
          content: [{ type: "text", text: "Answered." }],
          finishReason: { unified: "stop", raw: "stop" },
          usage,
          warnings: [],
        }
      : {
          content: [
            {
              type: "tool-call",
              toolCallId: "call-1",
              toolName: call.toolName,
              input: JSON.stringify({ batch: call.batch }),
            },
          ],
          finishReason: { unified: "tool-calls", raw: "tool-calls" },
          usage,
          warnings: [],
        };
  },
});

beforeAll(async () => {
  directory = await createTestDirectory("channel-action-");
  const brain = (services?: Parameters<typeof createFullPresetApp>[3]): App =>
    createFullPresetApp(
      directory.dir,
      fullPresetYaml.replace(
        "kind: professional",
        "kind: professional\nadd: [calendar]",
      ),
      (config) => ({
        ...config,
        // No model is asked for a vector.
        shellConfig: { ...config.shellConfig, embedding: { enabled: false } },
      }),
      services,
    );
  await brain().migrate();
  app = brain({
    aiService: new MockLoadAIService(new MockLoadTracker(), {
      delayMs: 0,
      model,
    }),
  });
  await app.initialize(
    { mode: "startup-check" },
    { migrationsCompleted: true },
  );
  shell = app.getShell();
  const auth = authServiceOf(shell.getAuthRegistry());
  const user = async (
    displayName: string,
    role: "admin" | "trusted",
  ): Promise<string> => (await auth.createUser({ displayName, role })).userId;
  admin = await user("Ada", "admin");
  member = await user("Bob", "trusted");
}, 120_000);

afterAll(async () => {
  await app.stop();
  await directory.cleanup();
});

/** Ask in a channel whose readers may see `channelLevel`. */
async function askInChannel(
  message: string,
  userId: string,
  userPermissionLevel: "admin" | "trusted",
  channelLevel: "trusted" | "public",
): Promise<void> {
  told = undefined;
  await shell.getAgentService().chat(message, `discord-${channelLevel}`, {
    userPermissionLevel,
    interfaceType: "discord",
    channelId: `discord:${channelLevel}`,
    channelName: channelLevel,
    isAnchor: false,
    audience: { permissionLevel: channelLevel, directMessages: true },
    actor: {
      identity: { kind: "user", userId },
      interfaceType: "discord",
      role: "user",
    },
  });
}

it("tells an admin in the team's channel that the event was added", async () => {
  call = {
    toolName: "calendar_act",
    batch: {
      action: "add",
      items: [
        { title: "Team offsite", date: "2027-05-03", visibility: "shared" },
      ],
    },
  };
  await askInChannel(
    "Put the team offsite on the calendar, 3 May.",
    admin,
    "admin",
    "trusted",
  );

  const events = await shell.getEntityService().listEntities({
    entityType: "event",
    options: { filter: { visibilityScope: "restricted" } },
  });
  expect(events.map(({ id }) => id)).toEqual(["team-offsite-2027-05-03"]);
  expect(told).toMatchObject({ output: { value: ran } });
  expect(JSON.stringify(told)).not.toContain("offsite");
}, 60_000);

it("tells a member in a public channel that the comment was posted", async () => {
  await shell.getEntityService().createEntityFromMarkdown({
    input: {
      entityType: "note",
      id: "plan",
      markdown:
        "---\ntitle: Plan\nvisibility: public\n---\nWe open in March.\n",
    },
  });
  call = {
    toolName: "comments_act",
    batch: {
      action: "comment",
      items: [
        {
          entityType: "note",
          entityId: "plan",
          quote: "March",
          text: "March is too early.",
        },
      ],
    },
  };
  await askInChannel(
    "Comment on the plan that March is too early.",
    member,
    "trusted",
    "public",
  );

  expect(told).toMatchObject({ output: { value: ran } });
}, 60_000);
