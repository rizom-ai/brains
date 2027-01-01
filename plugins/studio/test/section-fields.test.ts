import { describe, expect, it, spyOn } from "bun:test";
import { authServiceOf, authServicePlugin } from "@brains/auth-service";
import {
  sitePageTextsContract,
  siteSectionOfTextContract,
} from "@brains/contracts";
import {
  BaseEntityAdapter,
  baseEntitySchema,
  type BaseEntity,
} from "@brains/plugins";
import {
  createMockShell,
  createTempDataDir,
  probeService,
  type MockShell,
} from "@brains/plugins/test";
import { z } from "@brains/utils/zod";
import { studioPlugin } from "./studio-plugins";

/**
 * A site text is the copy of one section of a page, written in the section's
 * template (docs/plans/site-copy-in-the-brain.md). Studio edits it as the
 * section's fields and has the template write its text; a text no page has,
 * or one that does not fit its section, is edited as its text.
 */

const intro = z.object({
  headline: z.string(),
  points: z.array(z.object({ label: z.string() })),
  note: z.string().default(""),
});

/** A headline, then a point a line; a note after a blank line. */
const introFormatter = {
  format: (data: unknown): string => {
    const { headline, points, note } = intro.parse(data);
    return [
      headline,
      ...points.map((point) => `- ${point.label}`),
      ...(note === "" ? [] : ["", note]),
    ].join("\n");
  },
  parse: (text: string): z.output<typeof intro> => {
    const [lines = "", note = ""] = text.trim().split("\n\n");
    const [headline, ...points] = lines.split("\n");
    if (!headline || points.some((point) => !point.startsWith("- ")))
      throw new Error("Not an intro");
    return {
      headline,
      points: points.map((point) => ({ label: point.slice(2) })),
      note,
    };
  },
};

/** Site texts as their type keeps them: the text is the whole document. */
class SiteTextAdapter extends BaseEntityAdapter<BaseEntity> {
  constructor() {
    super({
      entityType: "site-content",
      purpose: "Site texts for unit tests.",
      schema: baseEntitySchema,
      frontmatterSchema: z.object({}),
    });
  }
  public override toMarkdown(entity: BaseEntity): string {
    return entity.content;
  }
  public fromMarkdown(markdown: string): Partial<BaseEntity> {
    return { content: markdown, metadata: {} };
  }
}

const texts: Record<string, string> = {
  "contact:intro": "Write to us\n- Mail\n- Phone",
  "zh-tw:contact:intro": "寫信給我們\n- 郵件",
  "contact:broken": "Just words\nand no points",
  "contact:longer": "Write to us\n- Mail\n\nA note.\n\nA second note.",
  "old:gone": "A page that is no more",
};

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
  registry.registerEntityType(
    "site-content",
    baseEntitySchema,
    new SiteTextAdapter(),
  );
  registry.getEffectiveFrontmatterSchema = (
    type: string,
  ): z.ZodObject<z.ZodRawShape> | undefined =>
    type === "site-content" ? z.object({}) : undefined;
  for (const [id, content] of Object.entries(texts))
    await shell.getEntityService().createEntity({
      entity: {
        id,
        entityType: "site-content",
        content,
        metadata: {},
        visibility: "public",
      },
    });
  // Folders are grouped in SQLite, which this shell leaves out.
  spyOn(shell.getEntityService(), "queryEntityHierarchy").mockImplementation(
    async ({ prefix }) => ({
      prefix: prefix ? [prefix[0], ...prefix.slice(1)] : null,
      folders: [],
      entities: [],
      offset: 0,
      totalEntities: 0,
    }),
  );
  // The site: its contact page's intro and broken sections, in two languages.
  const { runtime } = await probeService(shell, { id: "site" });
  runtime.template(
    "intro",
    {
      name: "intro",
      description: "A page's intro",
      schema: intro,
      basePrompt: "",
      requiredPermission: "public",
      formatter: introFormatter,
    },
    { namespace: "talk" },
  );
  runtime.answer(siteSectionOfTextContract, async ({ request: { id } }) => {
    const original = id.replace(/^zh-tw:/, "");
    return ["contact:intro", "contact:broken"].includes(original)
      ? {
          template: "talk:intro",
          language: id === original ? "en" : "zh-TW",
          original,
        }
      : null;
  });
  // The contact page's texts: its intro, and an outro no text is written for.
  runtime.answer(sitePageTextsContract, async ({ request: { page } }) =>
    page === "contact" || page === "zh-tw:contact"
      ? {
          language: page === "contact" ? "en" : "zh-TW",
          isDefault: page === "contact",
          texts: [`${page}:intro`, `${page}:outro`],
        }
      : null,
  );
  const authPlugin = authServicePlugin({
    storageDir: await createTempDataDir("brains-studio-section-fields-"),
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

const schemaResponse = z.object({
  hasBody: z.boolean(),
  fields: z.array(
    z.object({ name: z.string(), empty: z.boolean().optional() }),
  ),
});

async function schemaOf(id?: string): Promise<z.output<typeof schemaResponse>> {
  const { cookie, route } = await studio();
  const query = id ? `&id=${encodeURIComponent(id)}` : "";
  return schemaResponse.parse(
    await (
      await route("/studio/api/schema")(
        request(cookie, `/studio/api/schema?type=site-content${query}`),
      )
    ).json(),
  );
}

const entityResponse = z.object({
  entity: z.object({
    frontmatter: z.record(z.string(), z.unknown()),
    body: z.string(),
    contentHash: z.string(),
    reference: z
      .object({
        language: z.string(),
        values: z.record(z.string(), z.unknown()),
      })
      .optional(),
  }),
});

async function read(
  context: Awaited<ReturnType<typeof studio>>,
  id: string,
): Promise<z.output<typeof entityResponse>["entity"]> {
  return entityResponse.parse(
    await (
      await context.route("/studio/api/entities")(
        request(
          context.cookie,
          `/studio/api/entities?type=site-content&id=${encodeURIComponent(id)}`,
        ),
      )
    ).json(),
  ).entity;
}

async function save(
  id: string,
  frontmatter: Record<string, unknown>,
): Promise<{ status: number; error: unknown; content: string | undefined }> {
  const context = await studio();
  const before = await read(context, id);
  const response = await context.route(
    "/studio/api/entities",
    "PUT",
  )(
    request(context.cookie, "/studio/api/entities", {
      entityType: "site-content",
      id,
      baseContentHash: before.contentHash,
      frontmatter,
    }),
  );
  const saved = await context.shell.getEntityService().getEntity({
    entityType: "site-content",
    id,
    visibilityScope: "restricted",
  });
  return {
    status: response.status,
    error: response.status === 200 ? undefined : await response.json(),
    content: saved?.content,
  };
}

describe("a site text", () => {
  it("is presented as the fields of its section, in either language", async () => {
    for (const id of ["contact:intro", "zh-tw:contact:intro"]) {
      const schema = await schemaOf(id);
      expect(schema.hasBody).toBe(false);
      expect(schema.fields.map((field) => field.name)).toEqual([
        "headline",
        "points",
        "note",
        "visibility",
      ]);
      // A section's text may be empty, as a translation may leave one.
      expect(schema.fields[0]?.empty).toBe(true);
    }
  });

  it("is read as its section's content", async () => {
    const context = await studio();
    expect((await read(context, "zh-tw:contact:intro")).frontmatter).toEqual({
      headline: "寫信給我們",
      points: [{ label: "郵件" }],
      note: "",
      visibility: "public",
    });
  });

  it("in another language comes with the default language's text of its section", async () => {
    const context = await studio();
    expect((await read(context, "zh-tw:contact:intro")).reference).toEqual({
      language: "en",
      values: {
        headline: "Write to us",
        points: [{ label: "Mail" }, { label: "Phone" }],
        note: "",
      },
    });
    expect((await read(context, "contact:intro")).reference).toBeUndefined();
  });

  it("is written by its section's template", async () => {
    const { status, content } = await save("contact:intro", {
      headline: "Talk to us",
      points: [{ label: "Mail" }],
      note: "We answer within a day.",
      visibility: "public",
    });
    expect(status).toBe(200);
    expect(content?.trim()).toBe(
      "Talk to us\n- Mail\n\nWe answer within a day.",
    );
  });

  it("is refused with the field named when a field is not of its kind", async () => {
    const { status, content } = await save("contact:intro", {
      headline: "Talk to us",
      points: "Mail",
      visibility: "public",
    });
    expect(status).toBe(400);
    expect(content).toBe(texts["contact:intro"]);
  });

  it("is edited as its text when no page has its section, or it does not fit", async () => {
    for (const id of ["old:gone", "contact:broken"]) {
      const schema = await schemaOf(id);
      expect(schema.hasBody).toBe(true);
      expect(schema.fields.map((field) => field.name)).toEqual(["visibility"]);
      const context = await studio();
      expect((await read(context, id)).body).toBe(texts[id] ?? "");
    }
  });

  // A save of the fields writes the text the template lays out from them.
  it("is edited as its text when its fields do not hold all of it", async () => {
    const schema = await schemaOf("contact:longer");
    expect(schema.hasBody).toBe(true);
    expect(schema.fields.map((field) => field.name)).toEqual(["visibility"]);
  });

  it("is presented by the type's fields when no text is named", async () => {
    const schema = await schemaOf();
    expect(schema.hasBody).toBe(true);
  });
});

describe("a page of site texts in another language", () => {
  const pageResponse = z.object({
    pageTexts: z
      .object({
        language: z.string(),
        total: z.number(),
        missing: z.array(z.string()),
      })
      .optional(),
  });
  const listing = async (prefix: string[]): Promise<unknown> => {
    const { cookie, route } = await studio();
    return pageResponse.parse(
      await (
        await route("/studio/api/hierarchy")(
          request(
            cookie,
            `/studio/api/hierarchy?type=site-content&prefix=${encodeURIComponent(JSON.stringify(prefix))}`,
          ),
        )
      ).json(),
    ).pageTexts;
  };

  it("counts the sections that have no text in its language yet", async () => {
    expect(await listing(["zh-tw", "contact"])).toEqual({
      language: "zh-TW",
      total: 2,
      missing: ["outro"],
    });
  });

  it("counts nothing in the default language, or outside a page", async () => {
    expect(await listing(["contact"])).toBeUndefined();
    expect(await listing(["zh-tw"])).toBeUndefined();
  });
});
