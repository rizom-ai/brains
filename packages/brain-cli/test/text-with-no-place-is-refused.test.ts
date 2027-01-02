import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { createClient } from "@libsql/client";
import type { App } from "@brains/app";
import { authServiceOf } from "@brains/auth-service";
import type { BaseEntity } from "@brains/entity-service";
import type { ToolContext } from "@brains/plugins";
import { createTestDirectory } from "@brains/test-utils";
import { isRecord } from "@brains/utils/is-record";
import { computeContentHash } from "@brains/utils/hash";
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

// What a model adds to an answer, and the brain leaves out of what it writes
// itself, a person means: their text is refused where it has no place.
describe.each([
  ["closing-remark", "A closing remark."],
  ["title", "# My own title"],
  ["comment", "<!-- Ask Mira. -->"],
])("a %s under the last entry", (kind, text) => {
  const body = `${KEPT}\n${text}\n`;
  const named = `“${text}” has no place`;

  test("is refused in Studio", async () => {
    const refused = await studio("POST", {
      entityType: "guide",
      idPath: [`${kind}-by-studio`],
      frontmatter: GUIDE,
      body,
    });

    expect(refused.status).toBe(400);
    expect(JSON.stringify(await refused.json())).toContain(named);
  });

  test("is refused over the drive", async () => {
    await guideCalled(`${kind}-by-drive`);
    const refused = await http("PUT", `/dav/guide/${kind}-by-drive.md`, {
      headers: { authorization: drive },
      body: guide(body),
    });

    expect(refused.status).toBe(422);
    expect(await refused.text()).toContain(named);
  });

  test("is refused by an assistant's update", async () => {
    await guideCalled(`${kind}-by-assistant`);

    expect(
      await agreed("system_update", {
        entityType: "guide",
        id: `${kind}-by-assistant`,
        operation: { document: guide(body) },
      }),
    ).toMatchObject({ success: false, error: expect.stringContaining(named) });
  });
});

// The database gives a text back only up to one, whatever its type.
describe("a note with a NUL character", () => {
  const body = "We agreed\u0000 to meet again.";
  const named = "The text after “We agreed” cannot be kept: a NUL character";

  test("is refused in Studio", async () => {
    const refused = await studio("POST", {
      entityType: "note",
      idPath: ["nul-by-studio"],
      frontmatter: { title: "Minutes" },
      body,
    });

    expect(refused.status).toBe(400);
    expect(JSON.stringify(await refused.json())).toContain(named);
    expect(await stored("note", "nul-by-studio")).toBeNull();
  });

  test("is refused over the drive", async () => {
    await app
      .getShell()
      .getEntityService()
      .createEntityFromMarkdown({
        input: { entityType: "note", id: "minutes", markdown: "We met." },
      });
    const refused = await http("PUT", "/dav/minutes.md", {
      headers: { authorization: drive },
      body,
    });

    expect(refused.status).toBe(422);
    expect(await refused.text()).toContain(named);
    expect((await stored("note", "minutes"))?.content).toContain("We met.");
  });

  test("is refused when an assistant creates it", async () => {
    expect(
      await agreed("system_create", {
        entityType: "note",
        title: "Second meeting",
        source: { kind: "text", content: body },
      }),
    ).toMatchObject({ success: false, error: expect.stringContaining(named) });
  });
});

describe("a guide an earlier release stored with such a sentence", () => {
  const change = { ...GUIDE, order: 2 };
  const older = async (id: string): Promise<string> => {
    await guideCalled(id);
    const document = guide(WITH_LOOSE);
    const contentHash = computeContentHash(document);
    const db = createClient({ url: `file:${directory.dir}/entities.db` });
    await db.execute({
      sql: "UPDATE entities SET content = ?, contentHash = ? WHERE entityType = 'guide' AND id = ?",
      args: [document, contentHash, id],
    });
    db.close();
    return contentHash;
  };

  test("keeps it when Studio changes a field", async () => {
    const baseContentHash = await older("older-studio");

    const saved = await studio("PUT", {
      entityType: "guide",
      id: "older-studio",
      frontmatter: change,
      body: WITH_LOOSE,
      baseContentHash,
    });

    expect(saved.status).toBe(200);
    const content = (await stored("guide", "older-studio"))?.content;
    expect(content).toContain("order: 2");
    expect(content).toContain(WITH_LOOSE);
  });

  test("keeps it when an assistant changes a field", async () => {
    await older("older-assistant");

    expect(
      await agreed("system_update", {
        entityType: "guide",
        id: "older-assistant",
        operation: { fields: { order: 2 } },
      }),
    ).toMatchObject({ success: true });
    const content = (await stored("guide", "older-assistant"))?.content;
    expect(content).toContain("order: 2");
    expect(content).toContain(WITH_LOOSE);
  });
});
