import {
  createMockShell,
  createTempDataDir,
  type MockShell,
} from "@brains/plugins/test";
import { expect } from "bun:test";
import { authServiceOf, authServicePlugin } from "@brains/auth-service";
import type { BaseEntity, WebRouteDefinition } from "@brains/plugins";
import { BaseEntityAdapter, baseEntitySchema } from "@brains/plugins";
import { z } from "@brains/utils/zod";
import { studioPlugin, type StudioPlugin } from "./studio-plugins";

export const postFrontmatterSchema: z.ZodObject<{
  title: z.ZodString;
  summary: z.ZodOptional<z.ZodString>;
  tags: z.ZodOptional<z.ZodArray<z.ZodString>>;
  published: z.ZodOptional<z.ZodBoolean>;
}> = z.object({
  title: z.string(),
  summary: z.string().optional(),
  tags: z.array(z.string()).optional(),
  published: z.boolean().optional(),
});

const siteInfoFrontmatterSchema = z.object({
  siteName: z.string(),
  tagline: z.string().optional(),
});

// Mirrors the real note frontmatter schema: system bookkeeping fields that
// must never surface as authoring form fields — notes are raw markdown.
const noteFrontmatterSchema = z.object({
  title: z.string().optional(),
  status: z.string().optional(),
  error: z.string().optional(),
});

// Derived, restricted types (mail-item is the shipped example) declare strict
// frontmatter, so any stray key is a hard rejection rather than a silent strip.
const briefFrontmatterSchema = z.strictObject({ title: z.string() });

// Mirrors the opportunity header: the brain's prepared call is bookkeeping
// Studio leaves out of the form; the pass theme is an ordinary field.
const brainOwned = { studioWidget: "hidden" } as const;
const opportunityFrontmatterSchema = z.object({
  title: z.string(),
  status: z.string(),
  passedTheme: z.string().optional(),
  suggestedCall: z.enum(["go", "pass"]).optional().meta(brainOwned),
  suggestedReason: z.string().optional().meta(brainOwned),
  suggestedFit: z.string().optional().meta(brainOwned),
  suggestionBasis: z.string().optional().meta(brainOwned),
  suggestionPreparedAt: z.string().optional().meta(brainOwned),
});

// Mirrors a record of another party: where it lives is a fact the brain
// reads from that party, shown read-only; the name it is shown under is the
// owner's.
const contactFrontmatterSchema = z.object({
  shownAs: z.string().optional(),
  endpoint: z.string().meta({ studioWidget: "provenance" }),
  cardCid: z.string().optional().meta(brainOwned),
});

const frontmatterSchemas: Record<string, z.ZodObject<z.ZodRawShape>> = {
  contact: contactFrontmatterSchema,
  opportunity: opportunityFrontmatterSchema,
  post: postFrontmatterSchema,
  "site-info": siteInfoFrontmatterSchema,
  note: noteFrontmatterSchema,
  brief: briefFrontmatterSchema,
};

export const entityIdPayloadSchema: z.ZodType<{ entityId: string }> = z.object({
  entityId: z.string(),
});
export const entityPayloadSchema: z.ZodType<{
  entity: {
    id: string;
    entityType: string;
    frontmatter: Record<string, unknown>;
    body: string;
    contentHash: string;
  };
}> = z.object({
  entity: z.object({
    id: z.string(),
    entityType: z.string(),
    frontmatter: z.record(z.string(), z.unknown()),
    body: z.string(),
    contentHash: z.string(),
  }),
});
export class TestAdapter extends BaseEntityAdapter<BaseEntity> {
  constructor(options: {
    entityType: string;
    frontmatterSchema: z.ZodObject<z.ZodRawShape>;
    isSingleton?: boolean;
    hasBody?: boolean;
    supportsCoverImage?: boolean;
  }) {
    super({
      entityType: options.entityType,
      purpose: `${options.entityType} test entities`,
      schema: baseEntitySchema,
      frontmatterSchema: options.frontmatterSchema,
      ...(options.isSingleton !== undefined && {
        isSingleton: options.isSingleton,
      }),
      ...(options.hasBody !== undefined && { hasBody: options.hasBody }),
      ...(options.supportsCoverImage && { supportsCoverImage: true }),
    });
  }

  public fromMarkdown(markdown: string): Partial<BaseEntity> {
    return { entityType: this.entityType, content: markdown };
  }

  // Store exactly what the editor wrote — keeps assertions byte-precise
  // and matches raw-note semantics.
  public override toMarkdown(entity: BaseEntity): string {
    return entity.content;
  }
}

export function createEditorTestShell(): MockShell {
  const shell = createMockShell({ domain: "yeehaa.io" });
  const registry = shell.getEntityRegistry();
  registry.registerEntityType(
    "post",
    baseEntitySchema,
    new TestAdapter({
      entityType: "post",
      frontmatterSchema: postFrontmatterSchema,
      isSingleton: false,
      hasBody: true,
    }),
  );
  registry.registerEntityType(
    "site-info",
    baseEntitySchema,
    new TestAdapter({
      entityType: "site-info",
      frontmatterSchema: siteInfoFrontmatterSchema,
      isSingleton: true,
      hasBody: false,
    }),
  );
  registry.registerEntityType(
    "note",
    baseEntitySchema,
    new TestAdapter({
      entityType: "note",
      frontmatterSchema: noteFrontmatterSchema,
      isSingleton: false,
      hasBody: true,
    }),
  );
  registry.registerEntityType(
    "brief",
    baseEntitySchema,
    new TestAdapter({
      entityType: "brief",
      frontmatterSchema: briefFrontmatterSchema,
      isSingleton: false,
      hasBody: true,
    }),
  );
  registry.registerEntityType(
    "opportunity",
    baseEntitySchema,
    new TestAdapter({
      entityType: "opportunity",
      frontmatterSchema: opportunityFrontmatterSchema,
      isSingleton: false,
      hasBody: true,
    }),
  );
  registry.registerEntityType(
    "contact",
    baseEntitySchema,
    new TestAdapter({
      entityType: "contact",
      frontmatterSchema: contactFrontmatterSchema,
      isSingleton: false,
      hasBody: true,
    }),
  );
  registry.getEffectiveFrontmatterSchema = (
    type: string,
  ): z.ZodObject<z.ZodRawShape> | undefined => frontmatterSchemas[type];

  return shell;
}

/** The stored version a save names as the one it edited. */
export async function versionOf(
  shell: MockShell,
  entityType: string,
  id: string,
): Promise<string> {
  const stored = await shell.getEntityService().getEntity({
    entityType,
    id,
    visibilityScope: "restricted",
  });
  return stored?.contentHash ?? "no-such-version";
}

export async function seedPost(
  shell: MockShell,
  overrides: { id?: string; title?: string; body?: string } = {},
): Promise<string> {
  const id = overrides.id ?? "hello-world";
  const title = overrides.title ?? "Hello World";
  const body = overrides.body ?? "The original body.";
  await shell.getEntityService().createEntity({
    entity: {
      id,
      entityType: "post",
      content: `---\ntitle: ${title}\n---\n\n${body}\n`,
      metadata: { title },
      visibility: "public",
      created: "2026-07-01T00:00:00.000Z",
      updated: "2026-07-01T00:00:00.000Z",
    },
  });
  return id;
}

export async function createSessionCookie(shell: MockShell): Promise<string> {
  const authPlugin = authServicePlugin({
    storageDir: await createTempDataDir("brains-studio-editor-auth-"),
  });
  await authPlugin.register(shell);
  const session = await authServiceOf(
    shell.getAuthRegistry(),
  ).createAuthSession();
  return session.cookie;
}

export async function registerPlugin(shell: MockShell): Promise<StudioPlugin> {
  const plugin = studioPlugin();
  await plugin.register(shell);
  return plugin;
}

export function findRoute(
  plugin: StudioPlugin,
  path: string,
  method: WebRouteDefinition["method"] = "GET",
): WebRouteDefinition {
  const route = plugin
    .getWebRoutes()
    .find(
      (candidate) =>
        candidate.path === path && (candidate.method ?? "GET") === method,
    );
  if (!route) throw new Error(`Missing ${method} route: ${path}`);
  return route;
}

export function apiRequest(
  path: string,
  options: { cookie?: string; method?: string; body?: unknown } = {},
): Request {
  return new Request(`https://yeehaa.io${path}`, {
    method: options.method ?? "GET",
    headers: {
      ...(options.cookie ? { Cookie: options.cookie } : {}),
      ...(options.body !== undefined
        ? {
            "Content-Type": "application/json",
            Origin: "https://yeehaa.io",
          }
        : {}),
    },
    ...(options.body !== undefined
      ? { body: JSON.stringify(options.body) }
      : {}),
  });
}

/** Two people open the same details, and both save. */
export async function expectLaterSaveRefused(
  brain: { shell: MockShell; plugin: StudioPlugin; cookie: string },
  entry: { type: "image" | "document"; id: string; text: string },
): Promise<void> {
  const { shell, plugin, cookie } = brain;
  const { type, id, text } = entry;
  const path = `/studio/api/${type}-details`;
  const versionSchema = z.object({ version: z.string() });
  const opened = versionSchema.parse(
    await (
      await findRoute(plugin, path).handler(
        apiRequest(`${path}?id=${id}`, { cookie }),
      )
    ).json(),
  );
  const save = async (
    baseVersion: string,
    title: string,
    said: string,
  ): Promise<Response> =>
    findRoute(plugin, path, "PUT").handler(
      apiRequest(path, {
        cookie,
        method: "PUT",
        body: { id, title, [text]: said, baseVersion },
      }),
    );

  const first = await save(opened.version, "First", "Theirs");
  expect(first.status).toBe(200);
  expect((await save(opened.version, "Second", "Mine")).status).toBe(409);
  const stored = await shell.getEntityService().getEntityRaw({
    entityType: type,
    id,
    visibilityScope: "restricted",
    source: true,
  });
  expect(stored?.metadata).toMatchObject({ title: "First", [text]: "Theirs" });

  // Whoever saved goes on from what they saved.
  const saved = versionSchema.parse(await first.json());
  expect((await save(saved.version, "Third", "Theirs")).status).toBe(200);
}
