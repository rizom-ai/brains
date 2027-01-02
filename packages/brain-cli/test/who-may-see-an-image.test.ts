import { afterAll, beforeAll, expect, spyOn, test } from "bun:test";
import type { App } from "@brains/app";
import { authServiceOf } from "@brains/auth-service";
import type { ContentVisibility } from "@brains/contracts";
import type { BaseEntity, IEntityService } from "@brains/entity-service";
import { stageImageEntity } from "@brains/image";
import type { ToolContext } from "@brains/plugins";
import { createTestDirectory } from "@brains/test-utils";
import { isRecord } from "@brains/utils/is-record";
import { z } from "@brains/utils/zod";
import { PNG } from "./helpers/binary-asset-fixture";
import { createFullPresetApp } from "./helpers/full-preset-app";

/**
 * Who may see an image is changed by whoever chooses it, in Studio or by
 * asking, and by nothing else: on one whole brain.
 */

const ORIGIN = "https://brain.test";
let directory: Awaited<ReturnType<typeof createTestDirectory>>;
let app: App;
let service: IEntityService;
let auth: ReturnType<typeof authServiceOf>;
let adminId: string;
let cookie: string;
let drive: string;

async function http(
  method: string,
  path: string,
  init: { headers: Record<string, string>; body: string | Buffer<ArrayBuffer> },
): Promise<Response> {
  const url = new URL(path, ORIGIN);
  const route = app
    .getShell()
    .getPluginWebRoutes()
    .find(
      ({ fullPath, definition }) =>
        (fullPath === url.pathname ||
          (definition.match === "prefix" &&
            url.pathname.startsWith(`${fullPath}/`))) &&
        (definition.method ?? "GET") === method,
    );
  if (!route) throw new Error(`Missing ${method} ${path}`);
  return route.definition.handler(new Request(url, { method, ...init }));
}

async function image(id: string): Promise<BaseEntity> {
  const stored = await service.getEntityRaw({
    entityType: "image",
    id,
    visibilityScope: "restricted",
    source: true,
  });
  if (!stored) throw new Error(`No image ${id}`);
  return stored;
}

async function keep(
  id: string,
  visibility: ContentVisibility,
): Promise<BaseEntity> {
  const staged = await stageImageEntity(service, { bytes: PNG }, { title: id });
  await service.createEntity({
    entity: { ...staged.entity, id, visibility },
    stagedAsset: staged.stagedAsset,
  });
  return image(id);
}

beforeAll(async () => {
  directory = await createTestDirectory();
  app = createFullPresetApp(directory.dir);
  await app.migrate();
  await app.initialize(
    { mode: "startup-check" },
    { migrationsCompleted: true },
  );
  service = app.getShell().getEntityService();
  auth = authServiceOf(app.getShell().getAuthRegistry());
  const admin = await auth.createAuthSession(undefined, { secure: true });
  cookie = admin.cookie;
  adminId = admin.subject;
  const issued = await auth.handleRequest(
    new Request(`${ORIGIN}/auth/account/mutations`, {
      method: "POST",
      headers: {
        Cookie: cookie,
        Origin: ORIGIN,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        action: "createAppPassword",
        confirmation: "createAppPassword",
        label: "Laptop",
        access: "write",
      }),
    }),
  );
  const { username, password } = z
    .looseObject({
      appPassword: z.object({ username: z.string(), password: z.string() }),
    })
    .parse(await issued.json()).appPassword;
  drive = `Basic ${btoa(`${username}:${password}`)}`;
}, 60_000);

afterAll(async () => {
  await app.stop();
  await directory.cleanup();
}, 30_000);

test("an Admin gives a private image to a group in Studio", async () => {
  const before = await keep("harbor", "restricted");
  const { id: groupId } = await auth.peopleGroups.apply(adminId, {
    action: "create",
    name: "Board",
  });
  const share = async (action: Record<string, string>): Promise<unknown> => {
    const response = await http("POST", "/studio/api/record-sharing", {
      headers: {
        Origin: ORIGIN,
        "Content-Type": "application/json",
        Cookie: cookie,
      },
      body: JSON.stringify({
        entityType: "image",
        id: "harbor",
        contentHash: before.contentHash,
        ...action,
      }),
    });
    expect(response.status).toBe(200);
    return response.json();
  };
  const { confirmation } = z
    .looseObject({ confirmation: z.string() })
    .parse(await share({ action: "prepare" }));

  await share({
    action: "grant-group",
    groupId,
    confirmation,
    operationId: crypto.randomUUID(),
  });

  expect(await image("harbor")).toMatchObject({
    visibility: "restricted",
    groups: ["Board"],
  });
});

test("an Admin opens a private image by asking", async () => {
  await keep("bridge", "restricted");
  const operator: ToolContext = {
    interfaceType: "mcp",
    actor: { kind: "user", userId: "operator" },
    userPermissionLevel: "admin",
  };
  const tool = app
    .getShell()
    .getMCPService()
    .listTools()
    .find((one) => one.tool.name === "system_update")?.tool;
  const proposal: unknown = await tool?.handler(
    {
      entityType: "image",
      id: "bridge",
      operation: { fields: { visibility: "public" } },
    },
    operator,
  );
  if (!isRecord(proposal) || !isRecord(proposal["args"]))
    throw new Error("The update asked for no confirmation");

  expect(await tool?.handler(proposal["args"], operator)).toMatchObject({
    success: true,
  });

  expect((await image("bridge")).visibility).toBe("public");
});

test("a new file for an image does not open what was made private while it arrived", async () => {
  const before = await keep("passport", "public");
  const stage = service.stageAsset.bind(service);
  const arriving = spyOn(service, "stageAsset").mockImplementationOnce(
    async (...file) => {
      const staged = await stage(...file);
      await service.updateEntity({
        entity: { ...before, visibility: "restricted" },
      });
      return staged;
    },
  );

  const saved = await http("PUT", "/dav/image/passport.png", {
    headers: { authorization: drive },
    body: Buffer.concat([PNG, Buffer.from("taken again")]),
  });

  arriving.mockRestore();
  expect(saved.status).toBe(412);
  expect(await image("passport")).toMatchObject({
    visibility: "restricted",
    content: before.content,
  });
});
