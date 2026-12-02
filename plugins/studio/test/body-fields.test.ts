import { describe, expect, it } from "bun:test";
import { authServiceOf, authServicePlugin } from "@brains/auth-service";
import {
  BaseEntityAdapter,
  baseEntitySchema,
  type BaseEntity,
} from "@brains/plugins";
import {
  createMockShell,
  createTempDataDir,
  type MockShell,
} from "@brains/plugins/test";
import { parseMarkdown } from "@brains/utils/markdown";
import { z } from "@brains/utils/zod";
import { studioPlugin } from "./studio-plugins";

/**
 * A type whose stored form keeps some fields in its body, though they are
 * fields and not writing, has Studio edit them beside its header: read from
 * the stored file, and written back into its body by the type itself.
 */

const header = z.object({ title: z.string() });
const blurbs = z.record(z.string(), z.string());

/** Its title in the header; its blurbs in the body, a line each. */
class ShelfAdapter extends BaseEntityAdapter<BaseEntity> {
  public readonly bodyFieldKeys = ["blurbs"];
  public readonly bodyFieldsSchema = z.object({ blurbs: blurbs.optional() });

  constructor() {
    super({
      entityType: "shelf",
      purpose: "A shelf whose blurbs are kept in its body.",
      schema: baseEntitySchema,
      frontmatterSchema: header,
      isSingleton: true,
      hasBody: false,
    });
  }

  public fromMarkdown(markdown: string): Partial<BaseEntity> {
    const { frontmatter, content } = parseMarkdown(markdown);
    const lines = content.trim() === "" ? [] : content.trim().split("\n");
    return {
      entityType: "shelf",
      content: markdown,
      metadata: {
        ...frontmatter,
        ...(lines.length > 0 && {
          blurbs: Object.fromEntries(lines.map((line) => line.split(": "))),
        }),
      },
    };
  }

  public override toMarkdown(entity: BaseEntity): string {
    const { title, blurbs: written } = z
      .object({ title: z.string(), blurbs: blurbs.optional() })
      .parse(entity.metadata);
    return `---\ntitle: ${title}\n---\n${Object.entries(written ?? {})
      .map(([key, blurb]) => `${key}: ${blurb}`)
      .join("\n")}\n`;
  }
}

const stored = "---\ntitle: Shelf\n---\nessays: On essays\nnotes: On notes\n";

async function studio(): Promise<{
  shell: MockShell;
  cookie: string;
  route: (
    path: string,
    method?: string,
  ) => (request: Request) => Promise<Response> | Response;
}> {
  const shell = createMockShell({ domain: "yeehaa.io" });
  const registry = shell.getEntityRegistry();
  registry.registerEntityType("shelf", baseEntitySchema, new ShelfAdapter());
  registry.getEffectiveFrontmatterSchema = (
    type: string,
  ): z.ZodObject<z.ZodRawShape> | undefined =>
    type === "shelf" ? header : undefined;
  await shell.getEntityService().createEntity({
    entity: {
      id: "shelf",
      entityType: "shelf",
      content: stored,
      metadata: new ShelfAdapter().fromMarkdown(stored).metadata ?? {},
      visibility: "public",
      created: "2026-07-01T00:00:00.000Z",
      updated: "2026-07-01T00:00:00.000Z",
    },
  });
  const authPlugin = authServicePlugin({
    storageDir: await createTempDataDir("brains-studio-body-fields-"),
  });
  await authPlugin.register(shell);
  const { cookie } = await authServiceOf(
    shell.getAuthRegistry(),
  ).createAuthSession();
  const plugin = studioPlugin();
  await plugin.register(shell);
  return {
    shell,
    cookie,
    route: (
      path: string,
      method = "GET",
    ): ((request: Request) => Promise<Response> | Response) => {
      const found = plugin
        .getWebRoutes()
        .find(
          (candidate) =>
            candidate.path === path && (candidate.method ?? "GET") === method,
        );
      if (!found) throw new Error(`Missing ${method} ${path}`);
      return found.handler;
    },
  };
}

function request(cookie: string, path: string, body?: unknown): Request {
  return new Request(`https://yeehaa.io${path}`, {
    method: body === undefined ? "GET" : "PUT",
    headers: {
      Cookie: cookie,
      ...(body !== undefined && {
        "Content-Type": "application/json",
        Origin: "https://yeehaa.io",
      }),
    },
    ...(body !== undefined && { body: JSON.stringify(body) }),
  });
}

const entitySchema = z.object({
  entity: z.object({
    frontmatter: z.record(z.string(), z.unknown()),
    contentHash: z.string(),
  }),
});

async function save(
  frontmatter: Record<string, unknown>,
): Promise<{ status: number; content: string | undefined }> {
  const { shell, cookie, route } = await studio();
  const read = entitySchema.parse(
    await (
      await route("/studio/api/entities")(
        request(cookie, "/studio/api/entities?type=shelf&id=shelf"),
      )
    ).json(),
  );
  const response = await route(
    "/studio/api/entities",
    "PUT",
  )(
    request(cookie, "/studio/api/entities", {
      entityType: "shelf",
      id: "shelf",
      baseContentHash: read.entity.contentHash,
      frontmatter,
    }),
  );
  const saved = await shell.getEntityService().getEntity({
    entityType: "shelf",
    id: "shelf",
    visibilityScope: "restricted",
  });
  return { status: response.status, content: saved?.content };
}

describe("fields a type keeps in its body", () => {
  it("are presented after its header's fields", async () => {
    const { cookie, route } = await studio();
    const schema = z
      .object({ fields: z.array(z.object({ name: z.string() })) })
      .parse(
        await (
          await route("/studio/api/schema")(
            request(cookie, "/studio/api/schema?type=shelf"),
          )
        ).json(),
      );
    expect(schema.fields.map((field) => field.name)).toEqual([
      "title",
      "blurbs",
      "visibility",
    ]);
  });

  it("are read from the stored file beside its header", async () => {
    const { cookie, route } = await studio();
    const read = entitySchema.parse(
      await (
        await route("/studio/api/entities")(
          request(cookie, "/studio/api/entities?type=shelf&id=shelf"),
        )
      ).json(),
    );
    expect(read.entity.frontmatter).toEqual({
      title: "Shelf",
      blurbs: { essays: "On essays", notes: "On notes" },
      visibility: "public",
    });
  });

  it("are saved into its body by the type, its header as it was", async () => {
    const { status, content } = await save({
      title: "Shelf",
      blurbs: { essays: "Longer pieces", notes: "On notes" },
      visibility: "public",
    });
    expect(status).toBe(200);
    expect(parseMarkdown(content ?? "").frontmatter).toEqual({
      title: "Shelf",
    });
    expect(parseMarkdown(content ?? "").content.trim()).toBe(
      "essays: Longer pieces\nnotes: On notes",
    );
  });

  it("go when a save leaves them out, as a cleared field goes", async () => {
    const { status, content } = await save({
      title: "Shelf",
      visibility: "public",
    });
    expect(status).toBe(200);
    expect(parseMarkdown(content ?? "").content.trim()).toBe("");
  });

  it("are refused, like a header field, when they are not of their kind", async () => {
    const { status } = await save({
      title: "Shelf",
      blurbs: { essays: 3 },
      visibility: "public",
    });
    expect(status).toBe(400);
  });
});

it("are written into the body of an entry Studio creates", async () => {
  const { shell, cookie, route } = await studio();
  await shell.getEntityService().deleteEntity({
    entityType: "shelf",
    id: "shelf",
  });
  const response = await route(
    "/studio/api/entities",
    "POST",
  )(
    new Request("https://yeehaa.io/studio/api/entities", {
      method: "POST",
      headers: {
        Cookie: cookie,
        "Content-Type": "application/json",
        Origin: "https://yeehaa.io",
      },
      body: JSON.stringify({
        entityType: "shelf",
        idPath: ["shelf"],
        frontmatter: { title: "New shelf", blurbs: { essays: "On essays" } },
      }),
    }),
  );
  expect(response.status).toBeLessThan(300);
  const created = await shell.getEntityService().getEntity({
    entityType: "shelf",
    id: "shelf",
    visibilityScope: "restricted",
  });
  expect(parseMarkdown(created?.content ?? "").frontmatter).toEqual({
    title: "New shelf",
  });
  expect(parseMarkdown(created?.content ?? "").content.trim()).toBe(
    "essays: On essays",
  );
});
