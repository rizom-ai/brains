import { afterAll, beforeAll, expect, it } from "bun:test";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createA2AInterface } from "@brains/a2a";
import { createFakePeerFetch, type FakePeer } from "@brains/ai-evaluation";
import type { AIGenerationSchema } from "@brains/ai-service";
import type { App } from "@brains/app";
import { AuthService, authServiceOf } from "@brains/auth-service";
import {
  type BaseEntity,
  ENTITY_SHARING_EXTENSION_URI,
  SHARED_COPY_ENTITY_TYPE,
} from "@brains/contracts";
import type { Shell, ShellDependencies } from "@brains/core";
import { keyFingerprint, signRequest } from "@brains/http-signatures";
import { instantiatePluginPackageDefinition } from "@brains/plugins";
import { JobQueueWorker } from "@brains/job-queue";
import {
  createMockProgressReporter,
  createSilentLogger,
} from "@brains/test-utils";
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
const GENERATE = "Write up";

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

/** Another brain, which this one asks and takes nothing from. */
const ANSWERED_WORD = "quillfeather";
const ASKED_BRAIN: FakePeer = {
  host: "fourth.example",
  name: "Fourth",
  kind: "person",
  brainName: "Fourth",
  about: "",
  // Named in its answer to whatever it is asked.
  skills: [{ id: ANSWERED_WORD, description: "", tags: [] }],
};

/** The tools the model calls in the next turn, in place of its reads. */
let scripted: [string, Record<string, unknown>][] | undefined;

const model = new MockLanguageModelV3({
  doGenerate: async ({ prompt }): Promise<Reply> => {
    // Of this turn alone: an earlier turn's answers are in the history.
    const asked = prompt.map(({ role }) => role).lastIndexOf("user");
    const told = prompt.slice(asked).filter(({ role }) => role === "tool");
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
    const calls = scripted ?? READS;
    return {
      content: calls.map(([toolName, input], index) => ({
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
    const note = schema.safeParse({ title: "Generated", body: userPrompt });
    if (note.success && userPrompt.includes(GENERATE))
      return {
        object: note.data,
        usage: { promptTokens: 1, completionTokens: 1, totalTokens: 2 },
      };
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
let owner: string;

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
                  fetch: createFakePeerFetch(
                    [ASKED_BRAIN],
                    async (): Promise<Response> => Response.json(peerJwks),
                  ),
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
  const auth = authServiceOf(shell.getAuthRegistry());
  const admin = await auth.createUser({
    displayName: "Owner",
    role: "admin",
    status: "active",
  });
  owner = admin.userId;
  await auth.grantA2APeerTrust({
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
  await entityService.createEntityFromMarkdown({
    input: {
      entityType: "agent",
      id: ASKED_BRAIN.host,
      markdown: `---\nname: Fourth\nkind: person\nbrainName: Fourth\nurl: "https://${ASKED_BRAIN.host}/a2a"\nstatus: approved\ndiscoveredAt: "2026-03-15T10:00:00.000Z"\n---\n\n# Agent\n\n## About\n\nPlans.\n\n## Skills\n\n- Design Gardens: Plan permaculture gardens.\n\n## Notes\n`,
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
  await turn("approves-a-contact", [
    ["agent_set_standing", { agent: ASKED_BRAIN.host, contact: "approved" }],
  ]);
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
async function call(
  method: string,
  params: unknown,
  extra: Record<string, string> = {},
): Promise<string> {
  const body = JSON.stringify({ jsonrpc: "2.0", id: 1, method, params });
  const headers = new Headers({ "Content-Type": "application/json", ...extra });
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

/** One turn of the owner's, in which the model calls these tools. */
async function turn(
  conversationId: string,
  calls?: [string, Record<string, unknown>][],
): Promise<void> {
  scripted = calls;
  const context = {
    userPermissionLevel: "admin" as const,
    interfaceType: "web-chat",
    isAnchor: true,
    actor: {
      identity: { kind: "user" as const, userId: owner },
      interfaceType: "web-chat",
      role: "user" as const,
    },
  };
  const agent = shell.getAgentService();
  const response = await agent.chat("Go on.", conversationId, context);
  scripted = undefined;
  await (response.pendingConfirmations ?? []).reduce(
    async (previous, { id }) => {
      await previous;
      const done = await agent.confirmPendingAction(
        conversationId,
        true,
        id,
        context,
      );
      expect(done.toolResults?.length ?? 0).toBeGreaterThan(0);
    },
    Promise.resolve(),
  );
}

const save = (
  title: string,
  text: string,
): [string, Record<string, unknown>] => [
  "system_create",
  {
    entityType: "note",
    title,
    visibility: "shared",
    source: { kind: "text", content: `${text}, ${COMMON}.` },
  },
];

const stored = (id: string): Promise<BaseEntity | null> =>
  shell
    .getEntityService()
    .getEntity({ entityType: "note", id, visibilityScope: "restricted" });

/** What a brain this one trusts is told of one of its notes. */
async function toldToPeer(id: string): Promise<string> {
  scripted = [
    ["system_get", { entityType: "note", id }],
    ["system_list", { entityType: "note" }],
    ...READS,
  ];
  await askAsPeer(`What do you know about ${COMMON}?`);
  scripted = undefined;
  // The path is live: what this brain itself wrote is read for the peer.
  expect(toldToModel).toContain(OWN_WORD);
  // And as its machine asks, with no model between.
  const offered = await [
    { op: "get", entityType: "note", id },
    { op: "resolve", entityType: "note", id, shared: true },
    { op: "list" },
    { op: "search", query: COMMON },
  ].reduce(
    async (told, data) =>
      (await told) +
      (await call(
        "message/send",
        {
          message: {
            kind: "message",
            messageId: crypto.randomUUID(),
            role: "user",
            parts: [{ kind: "data", data }],
          },
        },
        { "X-A2A-Extensions": ENTITY_SHARING_EXTENSION_URI },
      )),
    Promise.resolve(""),
  );
  expect(offered).toContain("own-rota");
  expect(offered.includes(`"id":"${id}"`)).toBe(
    toldToModel.includes(`"id":"${id}"`),
  );
  return toldToModel + offered;
}

const progressMonitor: Parameters<typeof JobQueueWorker.createFresh>[1] = {
  start: () => undefined,
  stop: async () => undefined,
  createProgressReporter: () => createMockProgressReporter(),
  emitJobCompletion: async () => undefined,
  emitJobFailure: async () => undefined,
  handleJobStatusChange: async () => undefined,
};

const COPY_READ: [string, Record<string, unknown>] = [
  "system_get",
  { entityType: SHARED_COPY_ENTITY_TYPE, id: COPY_ID },
];

it("keeps a note written from a copy from another brain, until it is cleared", async () => {
  await turn("written-from-a-copy", [COPY_READ]);
  await turn("written-from-a-copy", [save("Written note", "Marigold")]);

  const written = await stored("written-note");
  expect(written?.content).toContain("Marigold");
  expect(await toldToPeer("written-note")).not.toContain("Marigold");
  expect(written?.fromBrains).toEqual(["third.example"]);

  if (!written) throw new Error("Nothing written");
  await shell.getEntityService().updateEntity({
    entity: { ...written, fromBrains: [] },
    options: { statesFromBrains: true },
  });
  expect(await toldToPeer("written-note")).toContain("Marigold");
}, 120_000);

it("keeps an entry of its own, changed in a turn that read a copy, from another brain", async () => {
  await turn("unrelated", [save("Changed note", "Foxglove")]);
  expect((await stored("changed-note"))?.fromBrains).toBeUndefined();
  expect(await toldToPeer("changed-note")).toContain("Foxglove");

  await turn("changed-from-a-copy", [
    COPY_READ,
    [
      "system_update",
      {
        entityType: "note",
        id: "changed-note",
        operation: { content: `Larkspur, ${COMMON}.` },
      },
    ],
  ]);
  expect((await stored("changed-note"))?.content).toContain("Larkspur");
  expect(await toldToPeer("changed-note")).not.toContain("Larkspur");
}, 120_000);

it("keeps what is generated from a copy from another brain", async () => {
  await turn("generated-from-a-copy", [
    COPY_READ,
    [
      "system_generate",
      {
        operation: {
          kind: "prompt",
          entityType: "note",
          title: "Generated note",
          prompt: `${GENERATE} the Snapdragon budget, ${COMMON}`,
        },
      },
    ],
  ]);
  const jobs = shell.getJobQueueService();
  const queued = (await jobs.getActiveJobs(["note:generation"])).at(0);
  if (!queued) throw new Error("Nothing queued");
  expect(queued.metadata["fromBrains"]).toEqual(["third.example"]);
  const worker = JobQueueWorker.createFresh(
    jobs,
    progressMonitor,
    createSilentLogger(),
  );
  await worker.start();
  const finished = async (): Promise<string | undefined> => {
    const status = (await jobs.getStatus(queued.id))?.status;
    if (status !== "pending" && status !== "processing") return status;
    await Bun.sleep(50);
    return finished();
  };
  expect(await finished()).toBe("completed");
  await worker.stop();

  const written = await stored("generated-note");
  expect(written?.content).toContain("Snapdragon");
  expect(await toldToPeer("generated-note")).not.toContain("Snapdragon");
  expect(written?.fromBrains).toEqual(["third.example"]);
}, 120_000);

it("keeps a saved answer made from a copy from another brain", async () => {
  // Read by its own people, quoted, and only then asked to be kept.
  await turn("answered-from-a-copy", READS.slice(1, 2));
  await turn("answered-from-a-copy", [
    [
      "system_create",
      {
        entityType: "note",
        title: "Saved answer",
        visibility: "shared",
        source: { kind: "prior-response", startsWith: "Here is what I found." },
      },
    ],
  ]);

  const written = await stored("saved-answer");
  expect(written?.content).toContain(COPIED_WORD);
  expect(await toldToPeer("saved-answer")).not.toContain(COPIED_WORD);
  expect(written?.fromBrains).toEqual(["third.example"]);
}, 120_000);

const PEER_ASKS: [string, Record<string, unknown>][] = [
  [
    "agent_call",
    { agent: ASKED_BRAIN.host, message: "Who plans permaculture gardens?" },
  ],
  ["network_ask", { question: "Who plans permaculture gardens?" }],
];

it.each(PEER_ASKS)(
  "keeps what is written from a peer's answer to %s, no copy taken, from another brain",
  async (tool, input) => {
    const conversationId = `asked-by-${tool}`;
    await turn(conversationId, [[tool, input]]);
    const said = await shell
      .getConversationService()
      .getMessages(conversationId);
    expect(said.map(({ content }) => content).join("\n")).toContain(
      ANSWERED_WORD,
    );
    const id = `plan-by-${tool.replace("_", "-")}`;
    await turn(conversationId, [save(id, "Hollyhock")]);

    expect((await stored(id))?.content).toContain("Hollyhock");
    expect(await toldToPeer(id)).not.toContain("Hollyhock");
    expect((await stored(id))?.fromBrains).toEqual([ASKED_BRAIN.host]);
  },
  120_000,
);

it("keeps what is written from such an entry from another brain in turn", async () => {
  await turn("first-hand", [COPY_READ, save("First hand", "Bergamot")]);
  await turn("second-hand", [
    ["system_get", { entityType: "note", id: "first-hand" }],
    save("Second hand", "Chicory"),
  ]);

  expect(await toldToPeer("second-hand")).not.toContain("Chicory");
  expect((await stored("second-hand"))?.fromBrains).toEqual(["third.example"]);
}, 120_000);

it("shares what is written in a turn that read no other brain's words", async () => {
  await turn("own-words", [
    ["system_list", { entityType: "agent" }],
    save("Own words", "Tansy"),
  ]);

  expect((await stored("own-words"))?.fromBrains).toBeUndefined();
  expect(await toldToPeer("own-words")).toContain("Tansy");
}, 120_000);
