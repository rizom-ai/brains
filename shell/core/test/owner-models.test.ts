import { afterEach, beforeEach, expect, it } from "bun:test";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { AIService } from "@brains/ai-service";
import { createSilentLogger } from "@brains/test-utils";
import { createAIModelConfig } from "../src/initialization/service-config";
import { AuthRegistry } from "@brains/plugins";
import { createMockAuthBackend } from "@brains/plugins/test";
import { createMockEntityService } from "@brains/entity-service/test";
import { RuntimeStateService } from "@brains/runtime-state";
import { migrateRuntimeState } from "@brains/runtime-state/migrate";
import {
  modelsPath,
  modelViewSchema,
  modelPolicySchema,
} from "@brains/contracts/owner-models";
import { z } from "@brains/utils/zod";
import { createShellConfig, type ShellConfig } from "../src/config/shellConfig";
import { ownerModelRoutes } from "../src/owner-model-routes";
import { resolveOwnerModels } from "../src/owner-models";
import { createTestShellConfig } from "./helpers/test-config";

let dir: string;
let config: ShellConfig;
let db: RuntimeStateService;
let auth: AuthRegistry;
const requests: {
  url: string;
  headers: Headers;
  redirect: RequestRedirect | undefined;
}[] = [];
const model = "openai:gpt-5.4-mini";
const embeddingModel = "openai:text-embedding-3-small";
const openai = "/api/connections/ai-openai";
const origin = "https://example.org";
const key = "sk-proj-synthetic";
const save = { action: "save", revision: 0, input: { apiKey: key } };
beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), "model-controls-"));
  config = createShellConfig(
    createTestShellConfig(dir, {
      encryptionKey: "x".repeat(40),
      ownerModels: {
        model: [model, "google:gemini", "anthropic:claude", "local:alt"],
        embeddingModel: [embeddingModel, "local:nomic-embed-text:v1.5"],
        reasoningEffort: ["medium"],
        imageModel: ["openai:gpt-image-2"],
        answerModel: ["local:writer"],
        visionModel: ["local:vision"],
      },
      ai: {
        model: "local:chat",
        embeddingModel: "local:embeddinggemma-2:270m",
        modelRuntimeUrl: "https://runtime.example.org",
        providerKeys: {},
      },
    }),
  );
  await migrateRuntimeState(config.runtimeStateDatabase);
  db = RuntimeStateService.createFresh(config.runtimeStateDatabase);
  requests.length = 0;
  auth = new AuthRegistry();
  auth.bindBackend(
    createMockAuthBackend({
      resolveSession: async () => ({
        userId: "admin",
        permissionLevel: "admin",
        displayName: "Admin",
        role: "admin",
        status: "active",
        personId: "admin",
        isAnchor: true,
      }),
    }),
  );
});
afterEach(async () => {
  db.close();
  await rm(dir, { force: true, recursive: true });
});
async function call(
  path: string,
  body?: unknown,
  requestOrigin = origin,
  supervisor?: Parameters<typeof ownerModelRoutes>[3],
): Promise<Response> {
  const routes = ownerModelRoutes(
    config,
    {
      runtimeStateService: db,
      authRegistry: auth,
      entityService: createMockEntityService(),
    },
    async (url, init) => {
      const headers = new Headers(init?.headers);
      requests.push({ url: String(url), headers, redirect: init?.redirect });
      if (headers.get("Authorization") === "Bearer invalid")
        throw new Error("Private provider details");
      if (String(url).startsWith("https://runtime.example.org"))
        return Response.json({
          data: [
            { id: "qwen3:8b" },
            { id: "nomic-embed-text:v1.5" },
            { id: "embeddinggemma-2:270m" },
          ],
        });
      return Response.json({
        data: [
          { id: "gpt-5.6-luna" },
          { id: "gpt-5.6-luna" },
          { id: "gpt-image-2" },
          { id: "gpt-4o-realtime-preview" },
          { id: "text-embedding-3-small" },
          { id: `gpt-5-${key}` },
          { id: "gpt-5/../../test" },
          { id: "not-a-chat-model" },
        ],
        models: [],
      });
    },
    supervisor,
  );
  const method = body ? "POST" : "GET";
  const route = routes.find(
    (item) => item.path === path && item.method === method,
  );
  if (!route) throw new Error("No settings route");
  return route.handler(
    new Request(`${origin}${path}`, {
      method,
      headers: { origin: requestOrigin, "content-type": "application/json" },
      ...(body ? { body: JSON.stringify(body) } : {}),
    }),
  );
}
it("keeps keys private, ignores unselected keys and pins the same selection for replacement workers", async () => {
  const checked = await call(openai, { ...save, action: "test" });
  expect(checked.status).toBe(200);
  expect(await checked.text()).not.toContain(key);
  expect(requests[0]?.headers.get("Authorization")).toBe(`Bearer ${key}`);
  expect(requests[0]).toMatchObject({
    url: "https://api.openai.com/v1/models",
    redirect: "error",
  });
  expect((await call(openai, save)).status).toBe(200);
  expect((await resolveOwnerModels(config, true)).ai.providerKeys).toEqual({});
  const choices = {
    model,
    embeddingModel,
    reasoningEffort: "medium",
    imageModel: "openai:gpt-image-2",
  };
  const change = { revision: 1, choices };
  expect((await call(modelsPath, change)).status).toBe(412);
  expect(
    (await call(modelsPath, { ...change, confirmRebuild: "other" })).status,
  ).toBe(412);
  const result = await call(modelsPath, {
    ...change,
    confirmRebuild: embeddingModel,
  });
  const view = modelViewSchema.parse(await result.json());
  expect(view.pending).toBe(true);
  expect(view.index?.ready).toBe(true);
  expect(view.roles[0]?.running).toBe("local:chat");
  expect(JSON.stringify(view)).not.toContain(key);
  expect((await resolveOwnerModels(config, false)).ai).toEqual(config.ai);
  expect(
    (
      await call(openai, {
        action: "disconnect",
        revision: 2,
        instanceId: "primary",
      })
    ).status,
  ).toBe(409);
  const pinned = await resolveOwnerModels(config, true);
  expect(pinned.ai).toMatchObject({
    ...choices,
    providerKeys: { openai: key },
  });
  expect((await resolveOwnerModels(config, false)).ai).toEqual(pinned.ai);
  const rotate = {
    ...save,
    instanceId: "primary",
    revision: 3,
    input: { apiKey: "sk-proj-rotated" },
  };
  expect((await call(openai, rotate)).status).toBe(200);
  expect((await resolveOwnerModels(config, false)).ai.providerKeys.openai).toBe(
    key,
  );
  expect((await resolveOwnerModels(config, true)).ai.providerKeys.openai).toBe(
    "sk-proj-rotated",
  );
  expect((await call(modelsPath, { revision: 5, choices: {} })).status).toBe(
    412,
  );
  expect(
    (
      await call(modelsPath, {
        revision: 5,
        choices: {},
        confirmRebuild: config.ai.embeddingModel,
      })
    ).status,
  ).toBe(200);
  expect(
    (
      await call(openai, {
        action: "pause",
        instanceId: "primary",
        revision: 6,
      })
    ).status,
  ).toBe(409);
  expect((await resolveOwnerModels(config, true)).ai).toEqual(config.ai);
  expect(
    (
      await call(openai, {
        action: "disconnect",
        instanceId: "primary",
        revision: 7,
      })
    ).status,
  ).toBe(200);
  expect(requests.length).toBe(3);
});
it("enforces policy, origin, admin, revision and credential boundaries before requests", async () => {
  expect(
    (await call(openai, save, "https://unrelated.example.org")).status,
  ).toBe(403);
  expect((await call(openai, { ...save, revision: 3 })).status).toBe(409);
  expect(
    (
      await call(openai, {
        ...save,
        input: { apiKey: key, host: "https://other" },
      })
    ).status,
  ).toBe(400);
  expect((await call("/api/connections/ai-anthropic", save)).status).toBe(422);
  for (const choices of [
    { model },
    { model: "local:forbidden" },
    { embeddingModel },
    { reasoningEffort: "high" },
  ])
    expect((await call(modelsPath, { revision: 0, choices })).status).toBe(422);
  expect(
    (
      await call(modelsPath, {
        revision: 0,
        choices: { modelRuntimeUrl: "https://other" },
      })
    ).status,
  ).toBe(400);
  expect(modelPolicySchema.safeParse({ visionModel: [model] }).success).toBe(
    false,
  );
  config.ai.providerKeys.openai = "operator";
  expect((await call(openai, save)).status).toBe(403);
  expect(
    (await call(modelsPath, { revision: 0, choices: { model } })).status,
  ).toBe(200);
  expect((await resolveOwnerModels(config, true)).ai.providerKeys.openai).toBe(
    "operator",
  );
  auth = new AuthRegistry();
  expect((await call(modelsPath)).status).toBe(403);
  expect((await call(openai, save)).status).toBe(403);
  expect(requests).toEqual([]);
});
it("checks provider catalogs without inference, redacts failures and refuses stale or paused keys", async () => {
  expect((await call(modelsPath, { action: "check-local" })).status).toBe(204);
  expect(requests[0]?.url).toBe("https://runtime.example.org/v1/models");
  expect(
    (
      await call("/api/connections/ai-anthropic", {
        ...save,
        action: "test",
        input: { apiKey: "sk-ant-test" },
      })
    ).status,
  ).toBe(200);
  expect(requests[1]?.headers.get("x-api-key")).toBe("sk-ant-test");
  expect(
    (
      await call("/api/connections/ai-google", {
        ...save,
        action: "test",
        input: { apiKey: "AIza-test" },
      })
    ).status,
  ).toBe(200);
  expect(requests[2]?.headers.get("x-goog-api-key")).toBe("AIza-test");
  const failed = await call(openai, { ...save, input: { apiKey: "invalid" } });
  expect(failed.status).toBe(422);
  expect(await failed.text()).not.toContain("Private provider details");
  expect((await call(openai, save)).status).toBe(200);
  const raw = await db
    .scoped({ namespace: "owner.settings", schema: z.unknown() })
    .get("ai.models");
  expect(raw).toBeTruthy();
  expect(JSON.stringify(raw)).not.toContain(key);
  expect(
    (
      await call(openai, {
        action: "pause",
        revision: 1,
        instanceId: "primary",
      })
    ).status,
  ).toBe(200);
  expect(
    (await call(modelsPath, { revision: 1, choices: { model } })).status,
  ).toBe(409);
  expect(
    (await call(modelsPath, { revision: 2, choices: { model } })).status,
  ).toBe(422);
  expect(
    (
      await call(openai, {
        action: "resume",
        revision: 2,
        instanceId: "primary",
      })
    ).status,
  ).toBe(200);
  expect(
    (await call(modelsPath, { revision: 3, choices: { model } })).status,
  ).toBe(200);
  const active = await resolveOwnerModels(config, true);
  const ai = AIService.createFresh(
    createAIModelConfig(active),
    createSilentLogger(),
  );
  expect(ai.canGenerateImages()).toBe(false);
  expect(ai.canEditImages()).toBe(false);
  const original = config.encryptionKey;
  config.encryptionKey = "y".repeat(40);
  expect((await call(modelsPath)).status).toBe(503);
  const failure = async (activate: boolean): Promise<unknown> =>
    resolveOwnerModels(config, activate).catch((cause: unknown) => cause);
  expect(await failure(true)).toMatchObject({
    message: expect.stringContaining("Cannot load Studio models"),
  });
  delete config.encryptionKey;
  expect(await failure(false)).toMatchObject({
    message: expect.stringContaining("Cannot load Studio models"),
  });
  config.encryptionKey = original;
  config.ownerModels = { model: ["local:alt"] };
  expect(await failure(true)).toMatchObject({
    message: expect.stringContaining("Cannot load Studio models"),
  });
  delete config.ownerModels;
  expect(await resolveOwnerModels(config, true)).toBe(config);
});
it("discovers only approved roles, checks account membership on save, and starts offline with the pinned Luna model", async () => {
  const catalog = { action: "catalog", role: "model", revision: 0 };
  expect(await (await call(modelsPath, catalog)).json()).toEqual({
    ids: [],
    failed: [],
  });
  expect(requests).toHaveLength(0);
  config.ownerModels = {
    model: ["openai:*", "local:*"],
    embeddingModel: ["openai:*", "local:*"],
    imageModel: ["openai:*"],
  };
  expect(
    (await call(modelsPath, { ...catalog, url: "https://other" })).status,
  ).toBe(400);
  expect((await call(modelsPath, catalog, "https://other")).status).toBe(403);
  expect(await (await call(modelsPath, catalog)).json()).toEqual({
    ids: ["local:qwen3:8b"],
    failed: [],
  });
  expect(requests).toHaveLength(1);
  expect(requests[0]?.headers.has("Authorization")).toBe(false);
  expect((await call(openai, save)).status).toBe(200);
  expect((await call(modelsPath, catalog)).status).toBe(409);
  const chat = await call(modelsPath, { ...catalog, revision: 1 });
  expect(chat.headers.get("Cache-Control")).toBe("no-store");
  expect(await chat.json()).toEqual({
    ids: ["local:qwen3:8b", "openai:gpt-5.6-luna"],
    failed: [],
  });
  expect(
    await (
      await call(modelsPath, {
        ...catalog,
        role: "embeddingModel",
        revision: 1,
      })
    ).json(),
  ).toEqual({
    ids: [
      "local:embeddinggemma-2:270m",
      "local:nomic-embed-text:v1.5",
      embeddingModel,
    ],
    failed: [],
  });
  expect(
    await (
      await call(modelsPath, { ...catalog, role: "imageModel", revision: 1 })
    ).json(),
  ).toEqual({ ids: ["openai:gpt-image-2"], failed: [] });
  const choose = (value: string): Promise<Response> =>
    call(modelsPath, { revision: 1, choices: { model: value } });
  for (const id of [
    "openai:gpt-image-2",
    "openai:gpt-6-unlisted",
    "local:nomic-embed-text:v1.5",
    "local:unlisted",
  ])
    expect((await choose(id)).status).toBe(422);
  expect((await choose("openai:*")).status).toBe(400);
  expect((await choose("openai:gpt-5.6-luna")).status).toBe(200);
  expect(requests.at(-1)?.url).toBe("https://api.openai.com/v1/models");
  expect((await resolveOwnerModels(config, false)).ai.model).toBe("local:chat");
  expect((await resolveOwnerModels(config, true)).ai.model).toBe(
    "openai:gpt-5.6-luna",
  );
  expect((await resolveOwnerModels(config, false)).ai.model).toBe(
    "openai:gpt-5.6-luna",
  );
  config.ownerModels = { model: [model] };
  const rejected = await resolveOwnerModels(config, true).catch(
    (cause: unknown) => cause,
  );
  expect(rejected).toMatchObject({
    message: expect.stringContaining("Cannot load Studio models"),
  });
});

it("keeps named lists exact and allows an operator key to discover only delegated tasks", async () => {
  config.ai.providerKeys.openai = key;
  const discover = { action: "catalog", revision: 0, role: "model" };
  expect(await (await call(modelsPath, discover)).json()).toEqual({
    ids: [],
    failed: [],
  });
  expect(
    (
      await call(modelsPath, {
        revision: 0,
        choices: { model: "openai:gpt-5.6-luna" },
      })
    ).status,
  ).toBe(422);
  expect(requests).toHaveLength(0);
  config.ownerModels = { model: ["openai:*"] };
  expect(await (await call(modelsPath, discover)).json()).toEqual({
    ids: ["openai:gpt-5.6-luna"],
    failed: [],
  });
  expect((await call(openai, save)).status).toBe(403);
  expect(
    await (await call(modelsPath, { ...discover, role: "imageModel" })).json(),
  ).toEqual({ ids: [], failed: [] });
  expect(requests).toHaveLength(1);
  config.ai.providerKeys.openai = "invalid";
  expect(await (await call(modelsPath, discover)).json()).toEqual({
    ids: [],
    failed: ["openai"],
  });
  for (const policy of [
    { model: ["*"] },
    { embeddingModel: ["anthropic:*"] },
    { reasoningEffort: ["local:*"] },
    { imageModel: ["local:*"] },
  ])
    expect(modelPolicySchema.safeParse(policy).success).toBe(false);
});

it("only restarts a delegated, idle, supervised Brain for the reviewed pending revision", async () => {
  let requests = 0;
  let busy = false;
  const supervisor = {
    busy: async (): Promise<boolean> => busy,
    restart: (): void => {
      requests++;
    },
  };
  const restart = (revision: number): Promise<Response> =>
    call(modelsPath, { action: "restart", revision }, origin, supervisor);
  expect((await restart(0)).status).toBe(403);
  config.ownerModels = { ...config.ownerModels, allowRestart: true };
  expect((await restart(0)).status).toBe(409);
  const saved = await call(
    modelsPath,
    { revision: 0, choices: { model: "local:alt" } },
    origin,
    supervisor,
  );
  expect(await saved.json()).toMatchObject({
    revision: 1,
    pending: true,
    canRestart: true,
  });
  expect(
    (await call(modelsPath, { action: "restart", revision: 1 })).status,
  ).toBe(403);
  expect((await restart(0)).status).toBe(409);
  busy = true;
  expect((await restart(1)).status).toBe(423);
  expect(requests).toBe(0);
  busy = false;
  expect((await restart(1)).status).toBe(202);
  expect(requests).toBe(1);
  expect((await resolveOwnerModels(config, false)).ai.model).toBe("local:chat");
  expect((await resolveOwnerModels(config, true)).ai.model).toBe("local:alt");
  expect((await restart(2)).status).toBe(409);
});
it("identifies bare deployment models and the implicit image model without returning the key", async () => {
  config.ai.model = "gpt-5.4-mini";
  config.ai.providerKeys.openai = key;
  const view = modelViewSchema.parse(await (await call(modelsPath)).json());
  expect(view.roles.find((r) => r.role === "model")?.running).toBe(model);
  expect(view.roles.find((r) => r.role === "imageModel")?.running).toBe(
    "openai:gpt-image-2",
  );
  expect(JSON.stringify(view)).not.toContain(key);
  expect(modelPolicySchema.safeParse({ allowRestart: true }).success).toBe(
    false,
  );
});

it("stages advanced local models atomically and rejects competing changes", async () => {
  const choices = {
    model: "local:alt",
    answerModel: "local:writer",
    visionModel: "local:vision",
  };
  const update = { choices, revision: 0 };
  const responses = await Promise.all([
    call(modelsPath, update),
    call(modelsPath, update),
  ]);
  expect(responses.map((r) => r.status).sort()).toEqual([200, 409]);
  expect((await resolveOwnerModels(config, true)).ai).toMatchObject(choices);
  expect(requests).toEqual([]);
});

// The shell adds these routes itself, so the brain's table of request limits
// (packages/brain-cli/test/helpers/request-body-limits.ts) cannot see them.
it("holds what an owner sends to the host's default limit", () => {
  const routes = ownerModelRoutes(config, {
    runtimeStateService: db,
    authRegistry: auth,
    entityService: createMockEntityService(),
  });
  const posts = routes.filter(({ method }) => method === "POST");

  // A key of at most 1,024 characters, or the names of a few models.
  expect(posts.map(({ path }) => path)).toContain(openai);
  expect(posts.filter(({ maxBodyBytes }) => maxBodyBytes)).toEqual([]);
});
