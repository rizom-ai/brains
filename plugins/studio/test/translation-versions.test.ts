import { describe, expect, it, spyOn } from "bun:test";
import { authServiceOf, authServicePlugin } from "@brains/auth-service";
import {
  BaseEntityAdapter,
  baseEntitySchema,
  decodeEntityIdPath,
  encodeEntityIdPath,
  parseMarkdownWithFrontmatter,
  type BaseEntity,
  type WebRouteDefinition,
} from "@brains/plugins";
import {
  createMockShell,
  createTempDataDir,
  type MockShell,
} from "@brains/plugins/test";
import { z } from "@brains/utils/zod";
import { studioPlugin, type StudioPlugin } from "./studio-plugins";

const text = z.string().meta({ translatable: true });
const quizSchema = z.object({
  title: text,
  path: z.string(),
  intro: text.optional(),
  steps: z
    .array(z.object({ id: z.string(), title: text.optional() }))
    .meta({ translationKey: "id" }),
});
const memoSchema = z.object({ title: z.string() });

class FrontmatterAdapter extends BaseEntityAdapter<BaseEntity> {
  constructor(entityType: string, frontmatterSchema: z.ZodObject) {
    super({
      entityType,
      purpose: `${entityType} fixtures`,
      schema: baseEntitySchema,
      frontmatterSchema,
      hasBody: false,
    });
  }

  public fromMarkdown(markdown: string): Partial<BaseEntity> {
    const { metadata } = parseMarkdownWithFrontmatter(
      markdown,
      z.looseObject({}),
    );
    return { entityType: this.entityType, content: markdown, metadata };
  }

  public override toMarkdown(entity: BaseEntity): string {
    return entity.content;
  }
}

/** As the translation type reads a version: its stored document whole,
 * with no metadata of its own. */
class VersionAdapter extends FrontmatterAdapter {
  public override fromMarkdown(markdown: string): Partial<BaseEntity> {
    return { entityType: "translation", content: markdown, metadata: {} };
  }
}

/** A version's texts, as the header of its stored document. */
function textsOf(
  entity: BaseEntity | null,
): Record<string, unknown> | undefined {
  return entity
    ? parseMarkdownWithFrontmatter(entity.content, z.looseObject({})).metadata
    : undefined;
}

const quiz = `---
title: Brand test
path: /brand-test
steps:
  - id: one
    title: Who you are
  - id: two
---
`;

async function setup(): Promise<{
  shell: MockShell;
  plugin: StudioPlugin;
  cookie: string;
}> {
  const shell = createMockShell({ domain: "brain.test" });
  const registry = shell.getEntityRegistry();
  registry.registerEntityType(
    "quiz",
    baseEntitySchema,
    new FrontmatterAdapter("quiz", quizSchema),
    { storage: "yaml" },
  );
  registry.registerEntityType(
    "memo",
    baseEntitySchema,
    new FrontmatterAdapter("memo", memoSchema),
  );
  registry.registerEntityType(
    "translation",
    baseEntitySchema,
    new VersionAdapter("translation", z.looseObject({})),
    { storage: "yaml", classification: "system" },
  );
  const entities = shell.getEntityService();
  // The mock keeps no hierarchy; an entry's versions are its id's children.
  spyOn(entities, "queryEntityHierarchy").mockImplementation(async (query) => {
    const { prefix } = query;
    if (!prefix) throw new Error("A version is listed under its entry");
    const within = `${encodeEntityIdPath(prefix)}:`;
    const children = (
      await entities.listEntities({
        entityType: query.entityType,
        options: { filter: { visibilityScope: query.visibilityScope } },
      })
    ).filter(
      (entity) =>
        entity.id.startsWith(within) &&
        !entity.id.slice(within.length).includes(":"),
    );
    return {
      prefix: decodeEntityIdPath(encodeEntityIdPath(prefix)),
      folders: [],
      entities: children.map((entity) => ({
        entity,
        path: decodeEntityIdPath(entity.id),
      })),
      offset: 0,
      totalEntities: children.length,
    };
  });
  await entities.createEntity({
    entity: {
      id: "brand-test",
      entityType: "quiz",
      content: quiz,
      metadata: {},
      visibility: "shared",
    },
  });
  await entities.createEntity({
    entity: {
      id: "quiz:brand-test:zh-TW",
      entityType: "translation",
      content: "---\ntitle: 品牌測驗\n---\n",
      metadata: {},
      visibility: "shared",
    },
  });
  const auth = authServicePlugin({
    storageDir: await createTempDataDir("brains-studio-versions-auth-"),
  });
  await auth.register(shell);
  const { cookie } = await authServiceOf(
    shell.getAuthRegistry(),
  ).createAuthSession();
  const plugin = studioPlugin();
  await plugin.register(shell);
  return { shell, plugin, cookie };
}

function route(
  plugin: StudioPlugin,
  path: string,
  method: WebRouteDefinition["method"] = "GET",
): WebRouteDefinition {
  const found = plugin
    .getWebRoutes()
    .find(
      (candidate) =>
        candidate.path === path && (candidate.method ?? "GET") === method,
    );
  if (!found) throw new Error(`Missing ${method} ${path}`);
  return found;
}

function request(
  path: string,
  cookie: string,
  body?: Record<string, unknown>,
): Request {
  return new Request(`https://brain.test${path}`, {
    method: body ? "PUT" : "GET",
    headers: {
      Cookie: cookie,
      ...(body && {
        "Content-Type": "application/json",
        Origin: "https://brain.test",
      }),
    },
    ...(body && { body: JSON.stringify(body) }),
  });
}

async function saveVersion(
  setup: { plugin: StudioPlugin; cookie: string },
  body: Record<string, unknown>,
): Promise<Response> {
  return route(setup.plugin, "/studio/api/translations", "PUT").handler(
    request("/studio/api/translations", setup.cookie, {
      entityType: "quiz",
      id: "brand-test",
      ...body,
    }),
  );
}

async function storedVersion(
  shell: MockShell,
  language: string,
): Promise<BaseEntity | null> {
  return shell.getEntityService().getEntity({
    entityType: "translation",
    id: `quiz:brand-test:${language}`,
    visibilityScope: "restricted",
  });
}

/** What the editor opened a version at. */
async function openedAt(
  shell: MockShell,
  language: string,
): Promise<{ baseContentHash: string | null }> {
  const version = await storedVersion(shell, language);
  return { baseContentHash: version?.contentHash ?? null };
}

const openedSchema = z.object({
  entity: z.object({
    versions: z
      .array(
        z.object({
          language: z.string(),
          texts: z.record(z.string(), z.unknown()),
          contentHash: z.string(),
        }),
      )
      .optional(),
  }),
});

describe("an entry's language versions in Studio", () => {
  it("opens an entry with its versions", async () => {
    const { plugin, cookie } = await setup();
    const response = await route(plugin, "/studio/api/entities").handler(
      request("/studio/api/entities?type=quiz&id=brand-test", cookie),
    );
    const { entity } = openedSchema.parse(await response.json());
    expect(entity.versions).toEqual([
      {
        language: "zh-TW",
        texts: { title: "品牌測驗" },
        contentHash: expect.any(String),
      },
    ]);
  });

  it("opens an entry of a type with nothing to translate without versions", async () => {
    const context = await setup();
    await context.shell.getEntityService().createEntity({
      entity: {
        id: "note-1",
        entityType: "memo",
        content: "---\ntitle: Memo\n---\n",
        metadata: {},
        visibility: "shared",
      },
    });
    const response = await route(
      context.plugin,
      "/studio/api/entities",
    ).handler(
      request("/studio/api/entities?type=memo&id=note-1", context.cookie),
    );
    const { entity } = openedSchema.parse(await response.json());
    expect(entity.versions).toBeUndefined();
  });

  it("writes a new version beside its entry, with the entry's visibility and only its texts", async () => {
    const context = await setup();
    const response = await saveVersion(context, {
      language: "fr",
      texts: {
        title: "Test de marque",
        steps: [
          { id: "one", title: "Qui vous êtes" },
          { id: "gone", title: "Disparu" },
        ],
      },
    });
    expect(response.status).toBe(201);
    const stored = await storedVersion(context.shell, "fr");
    expect(stored?.visibility).toBe("shared");
    expect(stored?.content).toMatch(/^---\n[\s\S]*---\n$/u);
    expect(textsOf(stored)).toEqual({
      title: "Test de marque",
      steps: [{ id: "one", title: "Qui vous êtes" }],
    });
  });

  it("keeps a version from other brains where its entry is", async () => {
    const context = await setup();
    const entities = context.shell.getEntityService();
    const entry = await entities.getEntity({
      entityType: "quiz",
      id: "brand-test",
      visibilityScope: "shared",
    });
    if (!entry) throw new Error("Missing entry");
    await entities.updateEntity({
      entity: { ...entry, fromBrains: ["third.example"] },
    });
    await saveVersion(context, { language: "fr", texts: { title: "Test" } });
    expect((await storedVersion(context.shell, "fr"))?.fromBrains).toEqual([
      "third.example",
    ]);
  });

  it("keeps what a version translates outside the fields Studio edits", async () => {
    const context = await setup();
    await saveVersion(context, {
      language: "fr",
      texts: {
        title: "Test de marque",
        intro: "Une intro",
        path: "/fr/test",
        body: "Corps",
      },
    });
    const stored = textsOf(await storedVersion(context.shell, "fr"));
    // In the order it was sent.
    expect(Object.keys(stored ?? {})).toEqual([
      "title",
      "intro",
      "path",
      "body",
    ]);
    expect(stored).toEqual({
      path: "/fr/test",
      body: "Corps",
      title: "Test de marque",
      intro: "Une intro",
    });
  });

  it("keeps a translation of a text the entry leaves empty", async () => {
    const context = await setup();
    await saveVersion(context, {
      language: "fr",
      texts: { title: "Test de marque", intro: "Une intro" },
    });
    expect(textsOf(await storedVersion(context.shell, "fr"))).toEqual({
      title: "Test de marque",
      intro: "Une intro",
    });
  });

  it("updates a version, and deletes it once it holds no text", async () => {
    const context = await setup();
    const updated = await saveVersion(context, {
      language: "zh-tw",
      texts: { title: "品牌測驗", steps: [{ id: "one", title: "你是誰" }] },
      ...(await openedAt(context.shell, "zh-TW")),
    });
    expect(updated.status).toBe(200);
    expect(textsOf(await storedVersion(context.shell, "zh-TW"))).toEqual({
      title: "品牌測驗",
      steps: [{ id: "one", title: "你是誰" }],
    });

    const cleared = await saveVersion(context, {
      language: "zh-TW",
      texts: {},
      ...(await openedAt(context.shell, "zh-TW")),
    });
    expect(await cleared.json()).toMatchObject({ deleted: true });
    expect(await storedVersion(context.shell, "zh-TW")).toBeNull();
  });

  it("keeps a stored version's order, whatever order the editor sends", async () => {
    const context = await setup();
    await saveVersion(context, {
      language: "fr",
      texts: { title: "Test", steps: [{ id: "one", title: "Un" }] },
    });
    await saveVersion(context, {
      language: "fr",
      texts: { steps: [{ id: "one", title: "Premier" }], title: "Test" },
      ...(await openedAt(context.shell, "fr")),
    });
    expect(textsOf(await storedVersion(context.shell, "fr"))).toMatchObject({
      steps: [{ title: "Premier" }],
    });
    expect(
      Object.keys(textsOf(await storedVersion(context.shell, "fr")) ?? {}),
    ).toEqual(["title", "steps"]);
  });

  it("refuses a version over one changed since it was opened", async () => {
    const context = await setup();
    const response = await saveVersion(context, {
      language: "zh-TW",
      texts: { title: "新標題" },
      baseContentHash: "a-version-long-gone",
    });
    expect(response.status).toBe(409);
    expect(textsOf(await storedVersion(context.shell, "zh-TW"))).toEqual({
      title: "品牌測驗",
    });
  });

  it("refuses a version over one written since the entry was opened without it", async () => {
    const context = await setup();
    // The editor says it opened without one; a page that does not is no
    // more certain of it.
    for (const base of [{ baseContentHash: null }, {}]) {
      const response = await saveVersion(context, {
        language: "zh-TW",
        texts: { title: "測驗" },
        ...base,
      });
      expect(response.status).toBe(409);
      expect(await response.json()).toMatchObject({
        error: expect.stringContaining("Reload to review"),
      });
    }
    expect(textsOf(await storedVersion(context.shell, "zh-TW"))).toEqual({
      title: "品牌測驗",
    });
  });

  it("refuses to clear a version changed since it was opened", async () => {
    const context = await setup();
    const response = await saveVersion(context, {
      language: "zh-TW",
      texts: {},
      baseContentHash: "a-version-long-gone",
    });
    expect(response.status).toBe(409);
    // One written after the entry was opened was never seen either.
    const unseen = await saveVersion(context, {
      language: "zh-TW",
      texts: {},
    });
    expect(unseen.status).toBe(409);
    expect(textsOf(await storedVersion(context.shell, "zh-TW"))).toEqual({
      title: "品牌測驗",
    });
  });

  it("refuses what is not a text in a text's place, naming it, and writes nothing", async () => {
    const context = await setup();
    const response = await saveVersion(context, {
      language: "fr",
      texts: { steps: [{ id: "one", title: { text: "Qui" } }] },
    });
    expect(response.status).toBe(400);
    expect(await response.json()).toMatchObject({
      issues: [{ path: ["steps", "one", "title"] }],
    });
    expect(await storedVersion(context.shell, "fr")).toBeNull();
  });

  it("refuses a language that is not a tag", async () => {
    const context = await setup();
    const response = await saveVersion(context, {
      language: "not a language",
      texts: { title: "x" },
    });
    expect(response.status).toBe(400);
    expect(await response.json()).toMatchObject({
      issues: [{ path: ["language"] }],
    });
  });

  it("refuses a version of an entry the caller cannot read", async () => {
    const context = await setup();
    const response = await route(
      context.plugin,
      "/studio/api/translations",
      "PUT",
    ).handler(
      request("/studio/api/translations", context.cookie, {
        entityType: "quiz",
        id: "no-such-quiz",
        language: "fr",
        texts: { title: "x" },
      }),
    );
    expect(response.status).toBe(404);
  });

  it("refuses a version of a type with nothing to translate", async () => {
    const context = await setup();
    const response = await route(
      context.plugin,
      "/studio/api/translations",
      "PUT",
    ).handler(
      request("/studio/api/translations", context.cookie, {
        entityType: "memo",
        id: "note-1",
        language: "fr",
        texts: { title: "x" },
      }),
    );
    expect(response.status).toBe(404);
  });

  it("leaves versions out of the types Studio lists", async () => {
    const { plugin, cookie } = await setup();
    const response = await route(plugin, "/studio/api/types").handler(
      request("/studio/api/types", cookie),
    );
    const { types } = z
      .object({ types: z.array(z.object({ entityType: z.string() })) })
      .parse(await response.json());
    expect(types.map((type) => type.entityType)).toContain("quiz");
    expect(types.map((type) => type.entityType)).not.toContain("translation");
  });
});
