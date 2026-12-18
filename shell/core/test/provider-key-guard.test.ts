import { afterEach, beforeEach, describe, expect, it, mock } from "bun:test";
import { mkdtemp, rm } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { AIService, OnlineEmbeddingProvider } from "@brains/ai-service";
import { RuntimeStateService } from "@brains/runtime-state";
import { migrateRuntimeState } from "@brains/runtime-state/migrate";
import { createMockLogger } from "@brains/test-utils";
import { createProviderKeyGuard } from "../src/provider-key-guard";

const keys = { openai: "sk-synthetic-credential", google: "another-test-key" };
const url = "https://example.invalid/ai";
let dir: string;
let worker: RuntimeStateService;
let web: RuntimeStateService;

beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), "provider-keys-"));
  const config = { url: `file:${join(dir, "runtime.db")}` };
  await migrateRuntimeState(config);
  worker = RuntimeStateService.createFresh(config);
  web = RuntimeStateService.createFresh(config);
});

afterEach(async () => {
  worker.close();
  web.close();
  await rm(dir, { recursive: true, force: true });
});

function fixture(): {
  guard: (
    state: RuntimeStateService,
    openai?: string,
  ) => ReturnType<typeof createProviderKeyGuard>;
  send: () => Promise<Response>;
  logger: ReturnType<typeof createMockLogger>;
  advance: (ms: number) => void;
  respond: (code: number) => void;
} {
  let now = 100_000;
  let status = 401;
  const logger = createMockLogger();
  const send = mock(async () =>
    Response.json(
      {
        error: {
          message: `Incorrect API key provided: ${keys.openai}`,
          ...(status === 400
            ? { details: [{ reason: "API_KEY_INVALID" }] }
            : {}),
        },
      },
      { status },
    ),
  );
  const guard = (
    state: RuntimeStateService,
    openai = keys.openai,
  ): ReturnType<typeof createProviderKeyGuard> =>
    createProviderKeyGuard({
      state,
      logger,
      keys: { ...keys, openai },
      now: () => now,
      request: Object.assign(send, { preconnect: fetch.preconnect }),
    });
  return {
    guard,
    logger,
    send,
    advance: (ms: number): void => {
      now += ms;
    },
    respond: (code: number): void => {
      status = code;
    },
  };
}

async function failure(call: Promise<unknown>): Promise<unknown> {
  return call.catch((error: unknown) => error);
}

describe("provider credential failures", () => {
  it("backs off across jobs and processes, reports once without provider text and recovers after a good probe", async () => {
    const { guard, logger, send, advance, respond } = fixture();
    const one = guard(worker);
    const two = guard(web);
    const embed = one.fetchFor("openai", keys.openai);
    const generate = two.fetchFor("openai", keys.openai);
    expect((await two.health()).status).toBe("healthy");
    const rejected = await failure(embed(url));
    expect(rejected).toBeInstanceOf(Error);
    expect(String(rejected)).not.toContain(keys.openai);
    expect(await failure(generate(url))).toBeInstanceOf(Error);
    expect(send).toHaveBeenCalledTimes(1);
    const health = await two.health();
    expect(health.status).toBe("degraded");
    expect(health.message).toContain("OPENAI_API_KEY");
    expect(JSON.stringify(health)).not.toContain(keys.openai);
    advance(5_000);
    await Promise.all([failure(embed(url)), failure(generate(url))]);
    expect(send).toHaveBeenCalledTimes(2);
    advance(5_000);
    await failure(embed(url));
    expect(send).toHaveBeenCalledTimes(2);
    expect(logger.error).toHaveBeenCalledTimes(1);
    respond(200);
    advance(5_000);
    expect((await generate(url)).ok).toBe(true);
    expect((await one.health()).status).toBe("healthy");
    respond(401);
    await failure(embed(url));
    expect(logger.error).toHaveBeenCalledTimes(2);
  });

  it("does not throttle another provider, a replacement key, or ordinary errors", async () => {
    const { guard, send, logger, respond } = fixture();
    const one = guard(worker);
    await failure(one.fetchFor("openai", keys.openai)(url));
    await failure(one.fetchFor("google", keys.google)(url));
    expect(logger.error).toHaveBeenCalledTimes(2);
    const changed = guard(web, "replacement").fetchFor("openai", "replacement");
    for (const status of [403, 429, 503, 200]) {
      respond(status);
      expect((await changed(url)).status).toBe(status);
    }
    expect(send).toHaveBeenCalledTimes(6);
  });

  it("recognizes Google's explicit invalid-key response and logs only once for simultaneous failures", async () => {
    const { guard, logger, respond } = fixture();
    respond(400);
    const one = guard(worker).fetchFor("google", keys.google);
    const two = guard(web).fetchFor("google", keys.google);
    const failures = await Promise.all([failure(one(url)), failure(two(url))]);
    for (const error of failures) expect(error).toBeInstanceOf(Error);
    expect(logger.error).toHaveBeenCalledTimes(1);
    expect((await guard(web).health()).message).toContain(
      "GOOGLE_GENERATIVE_AI_API_KEY",
    );
  });

  it("shares the rejection between real embedding and text clients without duplicate SDK logs", async () => {
    const { guard, logger, send } = fixture();
    const { fetchFor } = guard(worker);
    const embeddings = OnlineEmbeddingProvider.createFresh({
      providerKeys: keys,
      logger,
      fetchFor,
    });
    const ai = AIService.createFresh(
      { providerKeys: keys, model: "openai:gpt-4o-mini" },
      logger,
      undefined,
      fetchFor,
    );
    expect(await failure(embeddings.embedQuery("first"))).toBeInstanceOf(Error);
    expect(await failure(ai.generateText("write", "second"))).toBeInstanceOf(
      Error,
    );
    expect(send).toHaveBeenCalledTimes(1);
    expect(logger.error).toHaveBeenCalledTimes(1);
  });
});
