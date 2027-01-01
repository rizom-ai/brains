import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import type { App } from "@brains/app";
import { authServiceOf } from "@brains/auth-service";
import type { BaseEntity } from "@brains/entity-service";
import type { ToolContext } from "@brains/plugins";
import { createTestDirectory } from "@brains/test-utils";
import { isRecord } from "@brains/utils/is-record";
import { z } from "@brains/utils/zod";
import { createFullPresetApp } from "./helpers/full-preset-app";

/**
 * A guide opens on "## For" and "## Material", a skill on "## Description"
 * and "## Examples". Text typed there is stored, or the save is refused and
 * says where the text stands: in Studio, over the drive and by the tools an
 * assistant writes with, on one whole brain.
 */

const ORIGIN = "https://brain.test";
const brainYaml = `brain: brain
bundleContract: capability-bundles-v1
anchor: person
kind: professional
bundles: [core, web, chat, site]
add: [guides]
site:
  package: "@brains/site-default"
  theme: "@rizom/theme-default"
plugins:
  auth-service:
    issuer: ${ORIGIN}
  directory-sync:
    autoSync: false
    initialSync: false
    seedContent: false
`;

const LOOSE = "Loose words.";
const MATERIAL =
  "“Loose words.” has no place under “Material”. “Material” takes entries, each under its own ### heading.";
const GUIDE = { title: "Hosting", slug: "hosting", order: 1, persona: "Host" };
const header = Object.entries(GUIDE)
  .map(([key, value]) => `${key}: ${value}\n`)
  .join("");
const guide = (body: string): string => `---\n${header}---\n${body}`;
const withMaterial = (text: string): string =>
  `## For\n\nPeople who host.\n\n## Material\n\n${text}### Menu\n\n- **Where:** A drawer\n- **Becomes:** note\n- **How:** Paste it in chat\n`;
const KEPT = withMaterial("");
const WITH_LOOSE = withMaterial(`${LOOSE}\n\n`);

let directory: Awaited<ReturnType<typeof createTestDirectory>>;
let app: App;
let cookie: string;
let drive: string;

async function http(
  method: string,
  path: string,
  init: { headers?: Record<string, string>; body?: string } = {},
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

const studio = (method: string, body: unknown): Promise<Response> =>
  http(method, "/studio/api/entities", {
    headers: {
      Origin: ORIGIN,
      "Content-Type": "application/json",
      Cookie: cookie,
    },
    body: JSON.stringify(body),
  });

/** What an assistant asks for, agreed to by the person it asks. */
async function agreed(
  name: "system_create" | "system_update",
  input: Record<string, unknown>,
): Promise<unknown> {
  const operator: ToolContext = {
    interfaceType: "mcp",
    actor: { kind: "user", userId: "operator" },
    userPermissionLevel: "admin",
  };
  const tool = app
    .getShell()
    .getMCPService()
    .listTools()
    .find((one) => one.tool.name === name)?.tool;
  if (!tool) throw new Error(`No tool ${name}`);
  const proposal: unknown = await tool.handler(input, operator);
  const args = isRecord(proposal) ? proposal["args"] : undefined;
  return isRecord(args) ? tool.handler(args, operator) : proposal;
}

/** A guide that is there already. */
async function guideCalled(id: string): Promise<void> {
  await app
    .getShell()
    .getEntityService()
    .createEntityFromMarkdown({
      input: { entityType: "guide", id, markdown: guide(KEPT) },
    });
}

const stored = (entityType: string, id: string): Promise<BaseEntity | null> =>
  app.getShell().getEntityService().getEntity({
    entityType,
    id,
    visibilityScope: "restricted",
    source: true,
  });

beforeAll(async () => {
  directory = await createTestDirectory();
  app = createFullPresetApp(directory.dir, brainYaml);
  await app.migrate();
  await app.initialize(
    { mode: "startup-check" },
    { migrationsCompleted: true },
  );
  const auth = authServiceOf(app.getShell().getAuthRegistry());
  cookie = (await auth.createAuthSession(undefined, { secure: true })).cookie;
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

describe("in Studio", () => {
  const refusal = {
    error: "Invalid entity data",
    issues: [{ path: ["body"], message: expect.stringContaining(MATERIAL) }],
  };
  const create = (id: string, body: string): Promise<Response> =>
    studio("POST", {
      entityType: "guide",
      idPath: [id],
      frontmatter: { ...GUIDE, visibility: "restricted" },
      body,
    });

  test("a new guide with a sentence under Material is refused at its text", async () => {
    const refused = await create(
      "new",
      "## For\n\n## Material\n\nLoose words.",
    );

    expect(refused.status).toBe(400);
    expect(await refused.json()).toEqual(refusal);
    expect(await stored("guide", "new")).toBeNull();
  });

  test("a guide saved with such a sentence keeps what it said", async () => {
    await guideCalled("saved");
    const before = await stored("guide", "saved");

    const refused = await studio("PUT", {
      entityType: "guide",
      id: "saved",
      frontmatter: { ...GUIDE, visibility: "restricted" },
      body: WITH_LOOSE,
      baseContentHash: before?.contentHash,
    });

    expect(refused.status).toBe(400);
    expect(await refused.json()).toEqual(refusal);
    expect((await stored("guide", "saved"))?.content).toBe(
      before?.content ?? "",
    );
  });

  test("a new skill keeps a sentence under Examples as one of them", async () => {
    const saved = await studio("POST", {
      entityType: "skill",
      idPath: ["host-dinners"],
      frontmatter: { name: "Host dinners", tags: ["hosting"] },
      body: `## Description\n\nHost a dinner.\n\n## Examples\n\n${LOOSE}`,
    });

    expect(saved.status).toBe(201);
    expect((await stored("skill", "host-dinners"))?.content).toContain(
      `## Examples\n\n- ${LOOSE}\n`,
    );
  });
});

describe("over the drive", () => {
  const put = (id: string, text: string): Promise<Response> =>
    http("PUT", `/dav/guide/${id}.md`, {
      headers: { authorization: drive },
      body: text,
    });

  // A type's folder is there once it holds an entry.
  beforeAll(() => guideCalled("edited"));

  test("a new file is refused with the reason", async () => {
    const refused = await put("dropped-in", guide(WITH_LOOSE));

    expect(refused.status).toBe(422);
    expect(await refused.text()).toContain(MATERIAL);
    expect(await stored("guide", "dropped-in")).toBeNull();
  });

  test("so is a save whose only change is such a sentence", async () => {
    const refused = await put("edited", guide(WITH_LOOSE));

    expect(refused.status).toBe(422);
    expect(await refused.text()).toContain(MATERIAL);
  });
});

describe("by an assistant", () => {
  const refused = { success: false, error: expect.stringContaining(MATERIAL) };

  test("a guide it creates is refused with the reason", async () => {
    expect(
      await agreed("system_create", {
        entityType: "guide",
        title: "Hosting",
        source: { kind: "document", document: guide(WITH_LOOSE) },
      }),
    ).toMatchObject(refused);
  });

  test("so is a guide it rewrites", async () => {
    await guideCalled("rewritten");

    expect(
      await agreed("system_update", {
        entityType: "guide",
        id: "rewritten",
        operation: { document: guide(WITH_LOOSE) },
      }),
    ).toMatchObject(refused);
    expect((await stored("guide", "rewritten"))?.content).toContain(
      "People who host.",
    );
  });
});
