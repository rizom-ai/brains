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
 * A type whose body is fields, some of them the brain's own record (a
 * peer's card, say) and one the owner's: Studio shows the brain's as facts,
 * edits the owner's, offers no body to rewrite as text, and a save keeps
 * the stored value of every body field the brain owns.
 */

const header = z.object({
  name: z.string().meta({ studioWidget: "provenance" }),
});
const bodyFieldsSchema = z.object({
  about: z.string().meta({ studioWidget: "provenance" }),
  skills: z.array(z.string()).meta({ studioWidget: "provenance" }),
  checksum: z.string().optional().meta({ studioWidget: "hidden" }),
  notes: z.string().optional().meta({ studioWidget: "text" }),
});

const body = z.record(z.string(), z.unknown());

/** Its name in the header; its body the fields as one JSON line. */
class PeerAdapter extends BaseEntityAdapter<BaseEntity> {
  public readonly bodyFieldsSchema = bodyFieldsSchema;
  public readonly documentBodyFields = {
    read: (document: string): Record<string, unknown> =>
      body.parse(JSON.parse(parseMarkdown(document).content)),
    write: (document: string, values: Record<string, unknown>): string =>
      `---\nname: ${String(parseMarkdown(document).frontmatter["name"])}\n---\n${JSON.stringify(values)}\n`,
  };

  constructor() {
    super({
      entityType: "peer",
      purpose: "A peer whose card is kept in its body.",
      schema: baseEntitySchema,
      frontmatterSchema: header,
    });
  }

  public fromMarkdown(markdown: string): Partial<BaseEntity> {
    return {
      entityType: "peer",
      content: markdown,
      metadata: parseMarkdown(markdown).frontmatter,
    };
  }
}

const card = {
  about: "From the card",
  skills: ["mapping"],
  checksum: "abc",
  notes: "Mine",
};
const stored = `---\nname: Mira\n---\n${JSON.stringify(card)}\n`;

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
  registry.registerEntityType("peer", baseEntitySchema, new PeerAdapter());
  registry.getEffectiveFrontmatterSchema = (
    type: string,
  ): z.ZodObject<z.ZodRawShape> | undefined =>
    type === "peer" ? header : undefined;
  await shell.getEntityService().createEntity({
    entity: {
      id: "mira",
      entityType: "peer",
      content: stored,
      metadata: { name: "Mira" },
      visibility: "public",
      created: "2026-07-01T00:00:00.000Z",
      updated: "2026-07-01T00:00:00.000Z",
    },
  });
  const authPlugin = authServicePlugin({
    storageDir: await createTempDataDir("brains-studio-owned-body-fields-"),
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

function request(cookie: string, path: string, payload?: unknown): Request {
  return new Request(`https://yeehaa.io${path}`, {
    method: payload === undefined ? "GET" : "PUT",
    headers: {
      Cookie: cookie,
      ...(payload !== undefined && {
        "Content-Type": "application/json",
        Origin: "https://yeehaa.io",
      }),
    },
    ...(payload !== undefined && { body: JSON.stringify(payload) }),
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
  text?: string,
): Promise<{ status: number; fields: Record<string, unknown> }> {
  const { shell, cookie, route } = await studio();
  const read = entitySchema.parse(
    await (
      await route("/studio/api/entities")(
        request(cookie, "/studio/api/entities?type=peer&id=mira"),
      )
    ).json(),
  );
  const response = await route(
    "/studio/api/entities",
    "PUT",
  )(
    request(cookie, "/studio/api/entities", {
      entityType: "peer",
      id: "mira",
      baseContentHash: read.entity.contentHash,
      frontmatter,
      ...(text !== undefined && { body: text }),
    }),
  );
  const saved = await shell.getEntityService().getEntity({
    entityType: "peer",
    id: "mira",
    visibilityScope: "restricted",
  });
  return {
    status: response.status,
    fields: body.parse(JSON.parse(parseMarkdown(saved?.content ?? "").content)),
  };
}

describe("body fields the brain owns", () => {
  it("are shown as facts, the owner's as a field, and no body to rewrite", async () => {
    const { cookie, route } = await studio();
    const schema = z
      .object({
        hasBody: z.boolean(),
        fields: z.array(z.object({ name: z.string(), widget: z.string() })),
      })
      .parse(
        await (
          await route("/studio/api/schema")(
            request(cookie, "/studio/api/schema?type=peer"),
          )
        ).json(),
      );
    expect(schema.fields.map((field) => [field.name, field.widget])).toEqual([
      ["name", "provenance"],
      ["about", "provenance"],
      ["skills", "provenance"],
      ["notes", "text"],
      ["visibility", "select"],
    ]);
    expect(schema.hasBody).toBe(false);
  });

  it("are listed as a type without a body to write", async () => {
    const { cookie, route } = await studio();
    const listed = z
      .object({
        types: z.array(
          z.object({ entityType: z.string(), hasBody: z.boolean() }),
        ),
      })
      .parse(
        await (
          await route("/studio/api/types")(request(cookie, "/studio/api/types"))
        ).json(),
      );
    expect(
      listed.types.find((type) => type.entityType === "peer")?.hasBody,
    ).toBe(false);
  });

  it("are read from the stored file beside its header", async () => {
    const { cookie, route } = await studio();
    const read = entitySchema.parse(
      await (
        await route("/studio/api/entities")(
          request(cookie, "/studio/api/entities?type=peer&id=mira"),
        )
      ).json(),
    );
    expect(read.entity.frontmatter).toEqual({
      name: "Mira",
      ...card,
      visibility: "public",
    });
  });

  it("keep their stored values when a save carries others, the owner's field saved", async () => {
    const { status, fields } = await save({
      name: "Mira",
      about: "Rewritten by the owner",
      skills: ["anything"],
      checksum: "forged",
      notes: "Still mine, and changed",
      visibility: "public",
    });
    expect(status).toBe(200);
    expect(fields).toEqual({ ...card, notes: "Still mine, and changed" });
  });

  it("keep their stored values when a save leaves them out", async () => {
    const { status, fields } = await save({
      name: "Mira",
      notes: "Changed",
      visibility: "public",
    });
    expect(status).toBe(200);
    expect(fields).toEqual({ ...card, notes: "Changed" });
  });

  it("are not rewritten by a body a save carries as text", async () => {
    const { fields } = await save(
      { name: "Mira", notes: "Mine", visibility: "public" },
      JSON.stringify({ about: "Rewritten as text", skills: [] }),
    );
    expect(fields).toEqual(card);
  });
});
