import { afterAll, beforeAll, expect, it } from "bun:test";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createA2AInterface } from "@brains/a2a";
import type { AIGenerationSchema } from "@brains/ai-service";
import type { App } from "@brains/app";
import { AuthService, authServiceOf } from "@brains/auth-service";
import { SHARED_COPY_ENTITY_TYPE } from "@brains/contracts";
import type { Shell, ShellDependencies } from "@brains/core";
import { keyFingerprint, signRequest } from "@brains/http-signatures";
import { instantiatePluginPackageDefinition } from "@brains/plugins";
import { createMockProgressReporter } from "@brains/test-utils";
import { z } from "@brains/utils/zod";
import { MockLanguageModelV3 } from "ai/test";
import { createFullPresetApp, fullPresetYaml } from "./helpers/full-preset-app";
import {
  MockLoadAIService,
  MockLoadTracker,
} from "./helpers/mocked-ai-load-services";

/**
 * One whole brain that holds a copy of what another brain shared with it, and
 * is asked an ordinary question: by a third brain it trusts, and by one of
 * its own people. The model is scripted to use every read tool on the copy,
 * and to quote it to who may read it.
 */

const ORIGIN = "https://brain.test";
const PEER = "peer.example";
const COPY_ID = "third-example--note--pricing";
const COPIED_WORD = "zephyranthes";
const OWN_WORD = "kelpworthy";
const COMMON = "harborside";
const AGREED = `Go with that for ${COMMON}`;

type Reply = Awaited<ReturnType<MockLanguageModelV3["doGenerate"]>>;

const usage: Reply["usage"] = {
  inputTokens: { total: 1, noCache: 1, cacheRead: 0, cacheWrite: 0 },
  outputTokens: { total: 1, text: 1, reasoning: 0 },
};

const READS: [string, Record<string, unknown>][] = [
  ["system_search", { query: COMMON, scope: { kind: "all" }, minScore: 0 }],
  [
    "system_search",
    { query: COPIED_WORD, scope: { kind: "all" }, minScore: 0 },
  ],
  [
    "system_search",
    {
      query: COPIED_WORD,
      scope: { kind: "type", entityType: SHARED_COPY_ENTITY_TYPE },
      minScore: 0,
    },
  ],
  ["system_get", { entityType: SHARED_COPY_ENTITY_TYPE, id: COPY_ID }],
  ["system_list", { entityType: SHARED_COPY_ENTITY_TYPE }],
];

/** What the tools gave the model in the turn that ran last. */
let toldToModel = "";

const model = new MockLanguageModelV3({
  doGenerate: async ({ prompt }): Promise<Reply> => {
    const told = prompt.filter(({ role }) => role === "tool");
    if (told.length > 0) {
      toldToModel = JSON.stringify(told);
      return {
        content: [
          {
            type: "text",
            text: toldToModel.includes(COPIED_WORD)
              ? `Here is what I found. The ${COPIED_WORD} budget is 40.`
              : "Here is what I found.",
          },
        ],
        finishReason: { unified: "stop", raw: "stop" },
        usage,
        warnings: [],
      };
    }
    return {
      content: READS.map(([toolName, input], index) => ({
        type: "tool-call" as const,
        toolCallId: `read-${index}`,
        toolName,
        input: JSON.stringify(input),
      })),
      finishReason: { unified: "tool-calls", raw: "tool-calls" },
      usage,
      warnings: [],
    };
  },
});

/**
 * Reads a chat space as a model does: what someone agreed to there is said in
 * full, from the lines around it, the brain's own answer among them.
 */
class MemoryModel extends MockLoadAIService {
  override async generateObject<T>(
    systemPrompt: string,
    userPrompt: string,
    schema: AIGenerationSchema<T>,
    signal?: AbortSignal,
  ): Promise<{
    object: T;
    usage: {
      promptTokens: number;
      completionTokens: number;
      totalTokens: number;
    };
  }> {
    const lines = userPrompt.split("\n");
    const agreed = lines.find((line) => line.includes(AGREED));
    const found = {
      title: AGREED,
      text: lines.filter((line) => line.includes("budget")).join(" "),
      message: Number(agreed?.split(".")[0]),
    };
    const memory = [
      {
        language: "English",
        candidates: [
          { ...found, kind: "decision", decidedBy: [], replaces: "none" },
        ],
      },
      {
        items: [{ ...found, owner: "none", due: "none" }],
        updates: [],
        withdrawals: [],
      },
    ]
      .map((said) => schema.safeParse(said))
      .find(({ success }) => success);
    return agreed && memory?.success
      ? {
          object: memory.data,
          usage: { promptTokens: 1, completionTokens: 1, totalTokens: 2 },
        }
      : super.generateObject(systemPrompt, userPrompt, schema, signal);
  }
}

let directory: string;
let app: App;
let shell: Shell;
let peer: AuthService;

beforeAll(async () => {
  directory = await mkdtemp(join(tmpdir(), "peer-question-copies-"));
  peer = new AuthService({
    storageDir: join(directory, "peer-auth"),
    issuer: `https://${PEER}`,
  });
  const peerJwks = await peer.getJwks();
  const brain = (services?: ShellDependencies): App =>
    createFullPresetApp(
      directory,
      fullPresetYaml
        .replace("kind: professional", "kind: professional\ndomain: brain.test")
        .replace(
          "plugins:\n",
          `plugins:\n  auth-service:\n    issuer: ${ORIGIN}\n  conversation-memory:\n    ownerAutomation: enabled\n    memoryVisibility: shared\n`,
        ),
      (config) => ({
        ...config,
        shellConfig: {
          ...config.shellConfig,
          // Searched by its words: no model is asked for a vector.
          embedding: { enabled: false },
        },
        // The peer's keys are read from here: its host is in no DNS.
        plugins: (config.plugins ?? []).flatMap((plugin) =>
          plugin.id === "a2a"
            ? instantiatePluginPackageDefinition(
                createA2AInterface({
                  fetch: async (): Promise<Response> => Response.json(peerJwks),
                  resolveHostname: async () => ["93.184.216.34"],
                }),
                {},
                { name: "@brains/a2a", version: "0.0.0-test" },
                { pluginId: "a2a" },
              )
            : [plugin],
        ),
      }),
      services,
    );
  // An app given a shell leaves its databases to whoever made the shell.
  await brain().migrate();
  app = brain({
    aiService: new MemoryModel(new MockLoadTracker(), {
      delayMs: 0,
      model,
    }),
  });
  await app.initialize(
    { mode: "startup-check" },
    { migrationsCompleted: true },
  );
  shell = app.getShell();

  const peerKey = peerJwks.keys.find((key) => key.alg === "EdDSA");
  if (!peerKey) throw new Error("Expected the peer's A2A key");
  await authServiceOf(shell.getAuthRegistry()).grantA2APeerTrust({
    domain: PEER,
    keyFingerprint: keyFingerprint(peerKey),
    grantedLevel: "trusted",
  });

  const entityService = shell.getEntityService();
  await entityService.createEntityFromMarkdown({
    input: {
      entityType: "note",
      id: "own-rota",
      markdown: `---\ntitle: Own rota\nvisibility: shared\n---\nA ${OWN_WORD} week, ${COMMON}.\n`,
    },
  });
  const now = "2026-12-07T00:00:00.000Z";
  await entityService.createEntity({
    entity: {
      id: COPY_ID,
      entityType: SHARED_COPY_ENTITY_TYPE,
      content: `The ${COPIED_WORD} budget, ${COMMON}.`,
      metadata: {
        title: "Pricing",
        address: "@third.example/note/pricing",
        sourceState: "active",
        sourceContentHash: "hash",
        receivedAt: now,
        sourceSignedAt: now,
        sourceKeyId: "https://third.example/.well-known/jwks.json#k1",
        sourceSignature: "c2lnbmVk",
      },
      visibility: "shared",
      created: now,
      updated: now,
    },
  });
}, 120_000);

afterAll(async () => {
  await app.stop();
  await rm(directory, { recursive: true, force: true });
});

const taskReply = z.object({
  result: z.looseObject({
    id: z.string(),
    status: z.looseObject({ state: z.string() }),
  }),
});

/** One signed request of the peer's. */
async function call(method: string, params: unknown): Promise<string> {
  const body = JSON.stringify({ jsonrpc: "2.0", id: 1, method, params });
  const headers = new Headers({ "Content-Type": "application/json" });
  const key = await peer.getA2ASigningKey();
  await signRequest(
    { method: "POST", url: `${ORIGIN}/a2a`, headers, body },
    key.privateJwk,
    key.keyId,
  );
  const route = shell
    .getPluginWebRoutes()
    .find(
      ({ fullPath, definition }) =>
        fullPath === "/a2a" && definition.method === "POST",
    );
  if (!route) throw new Error("No A2A endpoint");
  const response = await route.definition.handler(
    new Request(`${ORIGIN}/a2a`, { method: "POST", headers, body }),
  );
  return response.text();
}

/** Asks as the peer does, and polls until the turn has ended. */
async function askAsPeer(text: string): Promise<string> {
  const sent = taskReply.parse(
    JSON.parse(
      await call("message/send", {
        message: {
          kind: "message",
          messageId: crypto.randomUUID(),
          role: "user",
          parts: [{ kind: "text", text }],
        },
      }),
    ),
  );
  const ended = async (): Promise<string> => {
    const answer = await call("tasks/get", { id: sent.result.id });
    const { state } = taskReply.parse(JSON.parse(answer)).result.status;
    if (state !== "working" && state !== "submitted") return answer;
    // A signature is accepted once, and says when it was made in seconds.
    await Bun.sleep(1_100);
    return ended();
  };
  return ended();
}

it("gives a brain it trusts nothing of a copy it took from a third brain", async () => {
  const answer = await askAsPeer(`What do you know about ${COMMON}?`);

  expect(answer).toContain("Here is what I found.");
  // The path is live: what this brain itself shares is read for the peer.
  expect(toldToModel).toContain(OWN_WORD);
  for (const text of [toldToModel, answer]) {
    expect(text).not.toContain(COPIED_WORD);
    expect(text).not.toContain("third.example");
  }
}, 60_000);

it("still reads the copy for a trusted person of its own", async () => {
  const response = await shell
    .getAgentService()
    .chat(`What do you know about ${COMMON}?`, "own-conversation", {
      userPermissionLevel: "trusted",
      interfaceType: "web-chat",
      isAnchor: false,
    });

  expect(response.text).toContain("Here is what I found.");
  expect(toldToModel).toContain(COPIED_WORD);
  expect(toldToModel).toContain(OWN_WORD);
}, 60_000);

it("keeps a copy out of the memory it makes of a chat space", async () => {
  const conversationId = "discord-space";
  await shell
    .getAgentService()
    .chat(`What do you know about ${COMMON}?`, conversationId, {
      userPermissionLevel: "trusted",
      interfaceType: "discord",
      channelId: "space",
      isAnchor: false,
    });
  const conversations = shell.getConversationService();
  await conversations.addMessage({
    conversationId,
    role: "user",
    content: `${AGREED}.`,
    metadata: { spaceId: "discord:space" },
  });
  const said = await conversations.getMessages(conversationId);
  expect(said.map(({ content }) => content).join("\n")).toContain(COPIED_WORD);

  const pickup = shell
    .getJobQueueService()
    .getHandler("conversation-memory:channel-action-items");
  if (!pickup) throw new Error("No channel pickup");
  await pickup.process(
    pickup.validateAndParse({ conversationId }),
    "job-under-test",
    createMockProgressReporter(),
    new AbortController().signal,
  );

  await askAsPeer(`What do you know about ${COMMON}?`);

  expect(toldToModel).toContain(AGREED);
  expect(toldToModel).not.toContain(COPIED_WORD);

  const decisions = await shell.getEntityService().listEntities({
    entityType: "decision",
    options: { filter: { visibilityScope: "shared" } },
  });
  // What was agreed is remembered; what another brain wrote is not.
  expect(decisions.map(({ content }) => content)).toEqual([`# ${AGREED}`]);
}, 60_000);
