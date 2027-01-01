import { afterAll, beforeAll, describe, expect, it } from "bun:test";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import type { App } from "@brains/app";
import { authServiceOf } from "@brains/auth-service";
import type { Shell } from "@brains/core";
import type { DirectorySync } from "@brains/directory-sync";
import { createTestDirectory } from "@brains/test-utils";
import { z } from "@brains/utils/zod";
import { createFullPresetApp } from "./helpers/full-preset-app";
import { withObservedDirectorySync } from "./helpers/observed-directory-sync";

/**
 * Who reads an entry nobody named an audience for, on one whole brain:
 * whatever way it is made, it starts where its type's documentation says.
 */

const ORIGIN = "https://brain.test";
// Nothing runs by itself, and an entry with no file yet is not one removed.
const SYNC = {
  autoSync: false,
  initialSync: false,
  seedContent: false,
  deleteOnFileRemoval: false,
};
const brainYaml = `brain: brain
bundleContract: capability-bundles-v1
anchor: person
kind: professional
bundles: [core, web, chat]
add: [calendar, opportunity]
plugins:
  auth-service:
    issuer: ${ORIGIN}
  directory-sync: ${JSON.stringify(SYNC)}
`;

const START = "2027-02-03T10:00:00+01:00";

let directory: Awaited<ReturnType<typeof createTestDirectory>>;
let app: App;
let shell: Shell;
let sync: () => DirectorySync;
let owner: { cookie: string; userId: string };

async function http(
  method: "GET" | "POST",
  path: string,
  options: { cookie?: string; body?: unknown } = {},
): Promise<Response> {
  const url = new URL(path, ORIGIN);
  const route = shell
    .getPluginWebRoutes()
    .find(
      ({ fullPath, definition }) =>
        fullPath === url.pathname && (definition.method ?? "GET") === method,
    );
  if (!route) throw new Error(`Missing ${method} ${path}`);
  return route.definition.handler(
    new Request(url, {
      method,
      headers: {
        Origin: ORIGIN,
        "Content-Type": "application/json",
        ...(options.cookie && { Cookie: options.cookie }),
      },
      ...(options.body !== undefined && {
        body: JSON.stringify(options.body),
      }),
    }),
  );
}

const formSchema = z.object({
  fields: z.array(
    z.looseObject({
      name: z.string(),
      default: z.unknown().optional(),
      options: z.array(z.string()).optional(),
    }),
  ),
});

/** The audience a new entry's form offers, and the one it starts at. */
async function offered(
  entityType: string,
): Promise<{ starts: unknown; options: string[] | undefined }> {
  const response = await http("GET", `/studio/api/schema?type=${entityType}`, {
    cookie: owner.cookie,
  });
  const field = formSchema
    .parse(await response.json())
    .fields.find(({ name }) => name === "visibility");
  return { starts: field?.default, options: field?.options };
}

/** A new entry as Studio's editor saves it. */
function save(
  entityType: string,
  frontmatter: Record<string, unknown>,
  body = "",
): Promise<Response> {
  return http("POST", "/studio/api/entities", {
    cookie: owner.cookie,
    body: { entityType, frontmatter, body },
  });
}

async function saved(
  ...entry: Parameters<typeof save>
): Promise<{ id: string; visibility: string | undefined }> {
  const response = await save(...entry);
  const reply = await response.text();
  expect(response.status, reply).toBe(201);
  const { entityId } = z
    .object({ entityId: z.string() })
    .parse(JSON.parse(reply));
  return { id: entityId, visibility: await audienceOf(entry[0], entityId) };
}

async function audienceOf(
  entityType: string,
  id: string,
): Promise<string | undefined> {
  const entity = await shell
    .getEntityService()
    .getEntity({ entityType, id, visibilityScope: "restricted" });
  return entity?.visibility;
}

/** The events anyone reads, asked for without signing in. */
async function publicCalendar(): Promise<string> {
  const response = await http("GET", "/calendar/public.ics");
  expect(response.status).toBe(200);
  return response.text();
}

/** A file put in the content folder by hand, and read in. */
async function imported(path: string, text: string): Promise<void> {
  const file = join(directory.dir, "content", path);
  await mkdir(dirname(file), { recursive: true });
  await writeFile(file, text);
  const result = await sync().importEntities([path]);
  expect(result.errors).toEqual([]);
  expect(result.imported).toBe(1);
}

/** What system_create asks to have approved, and what the approval saves. */
async function asked(
  input: Record<string, unknown>,
): Promise<{ preview: string; approve: () => Promise<unknown> }> {
  const tool = shell
    .getMCPService()
    .listTools()
    .find(({ tool: { name } }) => name === "system_create")?.tool;
  if (!tool) throw new Error("No system_create");
  const caller = {
    interfaceType: "mcp",
    actor: { kind: "user" as const, userId: owner.userId },
    userPermissionLevel: "admin" as const,
  };
  const answer = await tool.handler(input, caller);
  const { preview, args } = z
    .object({
      preview: z.string(),
      args: z.record(z.string(), z.unknown()),
    })
    .parse(answer);
  return { preview, approve: () => tool.handler(args, caller) };
}

beforeAll(async () => {
  directory = await createTestDirectory();
  app = createFullPresetApp(directory.dir, brainYaml, (config) => {
    const observed = withObservedDirectorySync(config.plugins ?? [], SYNC);
    sync = observed.directorySync;
    return {
      ...config,
      plugins: observed.plugins,
      shellConfig: {
        ...config.shellConfig,
        embedding: { enabled: false },
        encryptionKey: "a".repeat(32),
      },
    };
  });
  await app.migrate();
  await app.initialize(
    { mode: "startup-check" },
    { migrationsCompleted: true },
  );
  shell = app.getShell();
  const auth = authServiceOf(shell.getAuthRegistry());
  const user = await auth.createUser({
    displayName: "Ada",
    role: "admin",
    status: "active",
  });
  owner = {
    userId: user.userId,
    cookie: (await auth.createAuthSession(user.userId)).cookie,
  };
}, 120_000);

afterAll(async () => {
  await app.stop();
  await directory.cleanup();
});

describe("an event nobody opened to anyone", () => {
  it("starts Restricted in the editor, which still offers the other levels", async () => {
    expect(await offered("event")).toEqual({
      starts: "restricted",
      options: ["public", "shared", "restricted"],
    });
  });

  it("is Restricted when the editor saves it, and is in no public calendar", async () => {
    const { starts } = await offered("event");
    const preset = await saved("event", {
      title: "Doctor",
      start: START,
      visibility: starts,
    });
    const unnamed = await saved("event", { title: "Dentist", start: START });
    expect([preset.visibility, unnamed.visibility]).toEqual([
      "restricted",
      "restricted",
    ]);
    const calendar = await publicCalendar();
    expect(calendar).not.toContain("Doctor");
    expect(calendar).not.toContain("Dentist");
  });

  it("is Restricted when a file that names no audience brings it in", async () => {
    await imported(
      "event/surgery.md",
      `---\ntitle: Surgery\nstart: '${START}'\n---\nBring the papers.\n`,
    );
    expect(await audienceOf("event", "surgery")).toBe("restricted");
    expect(await publicCalendar()).not.toContain("Surgery");
  });

  it("is Restricted when the chat tool makes it, as its approval says", async () => {
    const { preview, approve } = await asked({
      entityType: "event",
      title: "Therapy",
      source: { kind: "text", content: "Every week." },
      fields: { start: START },
    });
    expect(preview).toContain("Visibility: restricted");
    expect(await approve()).toMatchObject({ success: true });
    expect(await audienceOf("event", "therapy-2027-02-03")).toBe("restricted");
  });
});

describe("an event someone made Public", () => {
  it("is in the public calendar, and its file says so, so a rebuilt brain keeps it there", async () => {
    const { id, visibility } = await saved("event", {
      title: "Open evening",
      start: START,
      visibility: "public",
    });
    expect(visibility).toBe("public");
    expect(await publicCalendar()).toContain("Open evening");

    await sync().exportEntities(["event"]);
    const path = `event/${id}.md`;
    const text = await readFile(join(directory.dir, "content", path), "utf8");
    expect(text).toContain("visibility: public");
    await shell.getEntityService().deleteEntity({ entityType: "event", id });
    expect(await publicCalendar()).not.toContain("Open evening");
    await imported(path, text);
    expect(await publicCalendar()).toContain("Open evening");
  });

  it("stays so when its file, which an earlier release wrote, names no audience", async () => {
    const { id } = await saved("event", {
      title: "Concert",
      start: START,
      visibility: "public",
    });
    await imported(
      `event/${id}.md`,
      `---\ntitle: Concert\nstart: '${START}'\nlocation: The harbor hall\n---\n`,
    );
    expect(await audienceOf("event", id)).toBe("public");
    expect(await publicCalendar()).toContain("The harbor hall");
  });
});

describe("another type with an audience of its own", () => {
  it("stores an opportunity as Restricted and refuses a wider audience", async () => {
    const fields = {
      title: "Harbor fund",
      kind: "grant",
      status: "watch",
      applicant: "foundation",
    };
    expect((await saved("opportunity", fields)).visibility).toBe("restricted");
    const wider = await save("opportunity", {
      ...fields,
      title: "Pier fund",
      visibility: "shared",
    });
    expect(wider.status).toBe(400);
    expect(await wider.json()).toMatchObject({
      issues: [
        {
          path: ["visibility"],
          message:
            "Visibility for opportunity entries is always restricted. It cannot be set to shared.",
        },
      ],
    });
  });

  it.each(["decision", "insight"])(
    "never offers a %s to everyone, or saves one so",
    async (entityType) => {
      expect(await offered(entityType)).toEqual({
        starts: "shared",
        options: ["shared", "restricted"],
      });
      const made = await saved(
        entityType,
        { status: "active" },
        "# We open on Saturdays",
      );
      expect(made.visibility).toBe("shared");
      const open = await save(
        entityType,
        { status: "active", visibility: "public" },
        "# We close on Mondays",
      );
      expect(open.status).toBe(403);
    },
  );

  it("starts a note where it did: open to everyone, from who may publish one", async () => {
    expect((await offered("note")).starts).toBe("public");
    expect((await saved("note", {}, "Hello.")).visibility).toBe("public");
  });
});
