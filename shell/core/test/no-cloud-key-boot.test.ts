import { afterEach, expect, it, spyOn } from "bun:test";
import { prepareAnchorChat } from "@brains/ai-service";
import { migrateConversations } from "@brains/conversation-service/migrate";
import { migrateEntities } from "@brains/entity-service/migrate";
import { migrateJobQueue } from "@brains/job-queue/migrate";
import { migrateRuntimeState } from "@brains/runtime-state/migrate";
import {
  createSilentLogger,
  createTestDirectory,
  waitUntil,
} from "@brains/test-utils";
import { z } from "@brains/utils/zod";
import { Shell } from "../src/shell";
import { createTestShellConfig } from "./helpers/test-config";

const embeddingsRequest = z.object({ input: z.array(z.string()) });
const chatRequest = z.object({
  model: z.string(),
  messages: z.array(z.object({ role: z.string(), content: z.string() })),
  tools: z.array(
    z.object({
      type: z.string(),
      function: z.object({
        name: z.string(),
        description: z.string(),
        parameters: z.unknown(),
      }),
    }),
  ),
  max_tokens: z.number().optional(),
  stream: z.boolean().optional(),
  reasoning_effort: z.string().optional(),
});

/** An OpenAI-compatible model runtime: embeddings and one-line chat replies. */
function startFakeRuntime(
  onPrepare?: (request: Request) => Promise<Response>,
): {
  url: string;
  calls: Array<z.infer<typeof chatRequest>>;
  stop: () => void;
} {
  const calls: Array<z.infer<typeof chatRequest>> = [];
  const server = Bun.serve({
    hostname: "127.0.0.1",
    port: 0,
    async fetch(request) {
      const path = new URL(request.url).pathname;
      if (path === "/v1/embeddings") {
        const { input } = embeddingsRequest.parse(await request.json());
        return Response.json({
          object: "list",
          data: input.map((_, index) => ({
            object: "embedding",
            index,
            embedding: Array.from({ length: 768 }, () => 0.036),
          })),
          model: "embeddinggemma-2:270m",
          usage: { prompt_tokens: input.length, total_tokens: input.length },
        });
      }
      if (path === "/v1/chat/completions") {
        const call = chatRequest.parse(await request.json());
        calls.push(call);
        if (onPrepare && call.max_tokens === 1) return onPrepare(request);
        const { stream } = call;
        const reply = "Hello from the local runtime.";
        if (stream) {
          const chunks = [
            {
              choices: [
                { index: 0, delta: { role: "assistant", content: reply } },
              ],
            },
            { choices: [{ index: 0, delta: {}, finish_reason: "stop" }] },
            { choices: [], usage: { prompt_tokens: 10, completion_tokens: 6 } },
          ];
          return new Response(
            `${chunks.map((chunk) => `data: ${JSON.stringify({ id: "c", created: 0, model: "qwen3:8b", ...chunk })}\n\n`).join("")}data: [DONE]\n\n`,
            { headers: { "content-type": "text/event-stream" } },
          );
        }
        return Response.json({
          id: "c",
          created: 0,
          model: "qwen3:8b",
          choices: [
            {
              index: 0,
              message: { role: "assistant", content: reply },
              finish_reason: "stop",
            },
          ],
          usage: { prompt_tokens: 10, completion_tokens: 6, total_tokens: 16 },
        });
      }
      return new Response("not found", { status: 404 });
    },
  });
  return {
    url: server.url.origin,
    calls,
    stop: () => server.stop(true),
  };
}

const cleanups: Array<() => Promise<void> | void> = [];
afterEach(async () => {
  for (const cleanup of cleanups.splice(0).reverse()) await cleanup();
});

it("boots, indexes and answers a chat turn with no cloud provider configured", async () => {
  const runtime = startFakeRuntime();
  cleanups.push(runtime.stop);
  // Every request must reach the model runtime; none may reach a cloud API.
  const realFetch = globalThis.fetch;
  const outside: string[] = [];
  const network = spyOn(globalThis, "fetch").mockImplementation(
    Object.assign(
      (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
        const url = input instanceof Request ? input.url : String(input);
        if (!url.startsWith(runtime.url)) outside.push(url);
        return realFetch(input, init);
      },
      { preconnect: (): void => {} },
    ),
  );
  cleanups.push(() => network.mockRestore());

  const shell = await localShell(runtime.url);
  await shell.initialize();
  await checkLocalChat(shell);
  expect(outside).toEqual([]);
  expect(runtime.calls.map((call) => call.reasoning_effort)).toEqual(["none"]);
  expect(runtime.calls.some((call) => call.max_tokens === 1)).toBe(false);
}, 30_000);

async function localShell(
  url: string,
  prepareAnchorChat = false,
  role?: "worker" | "web",
): Promise<Shell> {
  const testDirectory = await createTestDirectory();
  cleanups.push(testDirectory.cleanup);
  const dir = testDirectory.dir;
  await Promise.all([
    migrateEntities({ url: `file:${dir}/test.db` }),
    migrateJobQueue({ url: `file:${dir}/test-jobs.db` }),
    migrateConversations({ url: `file:${dir}/test-conv.db` }),
    migrateRuntimeState({ url: `file:${dir}/test-runtime-state.db` }),
  ]);

  const shell = Shell.createFresh(
    createTestShellConfig(dir, {
      ai: {
        model: "local:qwen3:8b",
        embeddingModel: "local:embeddinggemma-2:270m",
        modelRuntimeUrl: url,
        ...(prepareAnchorChat && { prepareAnchorChat }),
        // Thinking off, as the proof of concept runs.
        reasoningEffort: "none",
      },
    }),
    { logger: createSilentLogger("no-cloud-key-boot") },
    role && { processRole: role },
  );
  cleanups.push(() => shell.shutdown());
  return shell;
}

async function checkLocalChat(shell: Shell): Promise<void> {
  await shell.getEntityService().createEntity({
    entity: {
      id: "local-note",
      entityType: "note",
      content: "A note indexed by the local runtime",
      metadata: {},
    },
  });
  const status = await shell
    .getEntityService()
    .awaitIndexReady({ timeoutMs: 10_000 });
  expect(status).toMatchObject({ ready: true, degraded: false });
  expect(await shell.getEntityService().countEmbeddings()).toBeGreaterThan(0);

  const reply = await shell.getAgentService().chat("Hello", "local-chat", {
    interfaceType: "cli",
    userPermissionLevel: "admin",
  });
  expect(reply.text).toContain("Hello from the local runtime.");
}

it("prepares only the Anchor prefix, without following a redirect or changing the real turn", async () => {
  const runtime = startFakeRuntime(async (req) =>
    Response.redirect(req.url, 307),
  );
  cleanups.push(runtime.stop);
  const shell = await localShell(runtime.url, true);
  await shell.initialize();
  await shell.getEntityService().awaitIndexReady({ timeoutMs: 3000 });
  await waitUntil(() => runtime.calls.length > 0, "the Anchor prefix");
  const reply = await shell.getAgentService().chat("Only in chat", "anchor", {
    interfaceType: "web-chat",
    userPermissionLevel: "admin",
    isAnchor: true,
  });
  expect(reply.text).toContain("Hello from the local runtime.");
  expect(runtime.calls).toHaveLength(2);
  const [prefix, turn] = runtime.calls;
  expect(prefix?.model).toBe("qwen3:8b");
  expect(prefix?.max_tokens).toBe(1);
  expect(prefix?.messages).toEqual(turn?.messages.slice(0, 1));
  expect(prefix?.messages[0]?.role).toBe("system");
  expect(prefix?.messages[0]?.content).not.toContain("Only in chat");
  expect(prefix?.tools).toEqual(turn?.tools);
  expect(prefix?.tools.at(-1)?.function.name).toBe("system_search");
  expect(JSON.stringify(prefix?.tools)).not.toContain("confirmationToken");

  await shell.getAgentService().chat("Public turn", "public", {
    interfaceType: "a2a",
    userPermissionLevel: "public",
  });
  const visitor = runtime.calls[2];
  expect(prefix?.messages[0]?.content).toContain(
    "permission level is **Admin**",
  );
  expect(visitor?.messages[0]?.content).toContain(
    "permission level is **Public**",
  );
  expect(visitor?.tools.map((tool) => tool.function.name)).not.toContain(
    "system_create",
  );
});

it("skips hosted models and non-loopback or credentialed runtimes before reading tools", async () => {
  const runtime = startFakeRuntime();
  cleanups.push(runtime.stop);
  const shell = await localShell(runtime.url);
  const services = {
    agentService: shell.getAgentService(),
    mcpService: shell.getMCPService(),
  };
  const list = spyOn(services.mcpService, "listAgentToolsForPermissionLevel");
  cleanups.push(() => list.mockRestore());
  const signal = new AbortController().signal;
  await prepareAnchorChat(
    { model: "openai:gpt-4o", modelRuntimeUrl: runtime.url },
    services,
    signal,
  );
  for (const url of [
    "http://models.invalid:8080",
    runtime.url + "/other",
    runtime.url.replace("://", "://user@"),
  ]) {
    await prepareAnchorChat(
      { model: "local:qwen3:8b", modelRuntimeUrl: url },
      services,
      signal,
    );
  }
  expect(list).not.toHaveBeenCalled();
  expect(runtime.calls).toEqual([]);
});

it("serves while preparation is pending and interrupts it at shutdown", async () => {
  let aborted = false;
  const runtime = startFakeRuntime(
    (req) =>
      new Promise((resolve) => {
        req.signal.addEventListener(
          "abort",
          () => {
            aborted = true;
            resolve(new Response(null, { status: 503 }));
          },
          { once: true },
        );
      }),
  );
  cleanups.push(runtime.stop);
  const shell = await localShell(runtime.url, true, "web");
  await shell.initialize();
  await waitUntil(() => runtime.calls.length === 1, "preparation to start");
  expect(aborted).toBe(false);
  await shell.shutdown();
  await waitUntil(() => aborted, "the runtime request to be cancelled");
  expect(runtime.calls).toHaveLength(1);
});

it.each(["worker", "register-only", "startup-check"] as const)(
  "skips preparation for %s",
  async (mode) => {
    const runtime = startFakeRuntime();
    cleanups.push(runtime.stop);
    const shell = await localShell(
      runtime.url,
      true,
      mode === "worker" ? mode : undefined,
    );
    await shell.initialize(mode === "worker" ? undefined : { mode });
    await shell.shutdown();
    expect(runtime.calls).toEqual([]);
  },
);
