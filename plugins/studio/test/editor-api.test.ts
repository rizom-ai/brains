import {
  MCP_INTERACTION_ID,
  WEBDAV_INTERACTION_ID,
  a2aAgentsContract,
  a2aCallContract,
  consoleJumpDestinationsContract,
  directorySyncStatusContract,
} from "@brains/contracts";
import { testEpub } from "@brains/document/test";
import { studioAssetManifestSchema } from "../src/ui-assets";

async function readAssetManifest(): Promise<
  z.output<typeof studioAssetManifestSchema>
> {
  return studioAssetManifestSchema.parse(
    await Bun.file(
      new URL("../dist/ui/studio-asset-manifest.json", import.meta.url),
    ).json(),
  );
}
import {
  createMockShell,
  createTempDataDir,
  type MockShell,
} from "@brains/plugins/test";
import { describe, expect, it } from "bun:test";
import { authServiceOf, authServicePlugin } from "@brains/auth-service";
import type {
  BaseEntity,
  RegisteredWebRoute,
  WebRouteDefinition,
} from "@brains/plugins";
import { BaseEntityAdapter, baseEntitySchema } from "@brains/plugins";
import type { EntityReadText } from "@brains/entity-service";

import { z } from "@brains/utils/zod";
import { studioPlugin, type StudioPlugin } from "./studio-plugins";

const postFrontmatterSchema = z.object({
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

const adminVisibilityField = {
  name: "visibility",
  label: "Visibility",
  widget: "select",
  required: true,
  default: "public",
  options: ["public", "shared", "restricted"],
};

const entityIdPayloadSchema = z.object({ entityId: z.string() });
const suggestionPayloadSchema = z.object({ suggestion: z.string() });
const skippedPayloadSchema = z.object({ skipped: z.boolean() });
const entityPayloadSchema = z.object({
  entity: z.object({
    id: z.string(),
    entityType: z.string(),
    frontmatter: z.record(z.string(), z.unknown()),
    body: z.string(),
    contentHash: z.string(),
  }),
});
const entityListPayloadSchema = z.object({
  total: z.number().int().nonnegative(),
  entities: z.array(
    z.object({
      id: z.string(),
      entityType: z.string().optional(),
      frontmatter: z.record(z.string(), z.unknown()),
    }),
  ),
});
const typeListPayloadSchema = z.object({
  types: z.array(
    z.looseObject({
      entityType: z.string(),
      label: z.string().optional(),
      singularLabel: z.string().optional(),
      isSingleton: z.boolean(),
      hasBody: z.boolean(),
      count: z.number().optional(),
      capabilities: z.record(z.string(), z.boolean()).optional(),
    }),
  ),
});
const syncStatusPayloadSchema = z.object({
  directorySync: z.unknown(),
  git: z.unknown(),
});

class TestAdapter extends BaseEntityAdapter<BaseEntity> {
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

function createEditorTestShell(): MockShell {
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
async function versionOf(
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

async function seedPost(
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

function mcpInteraction(): Parameters<MockShell["registerInteraction"]>[0] {
  return {
    id: MCP_INTERACTION_ID,
    pluginId: "mcp",
    label: "MCP",
    href: "/mcp",
    kind: "protocol",
    visibility: "trusted",
  };
}

function webdavInteraction(): Parameters<MockShell["registerInteraction"]>[0] {
  return {
    id: WEBDAV_INTERACTION_ID,
    pluginId: "webdav",
    label: "Drive",
    href: "/dav/",
    kind: "protocol",
    visibility: "trusted",
  };
}

async function createSessionCookie(shell: MockShell): Promise<string> {
  const authPlugin = authServicePlugin({
    storageDir: await createTempDataDir("brains-studio-editor-auth-"),
  });
  await authPlugin.register(shell);
  const session = await authServiceOf(
    shell.getAuthRegistry(),
  ).createAuthSession();
  return session.cookie;
}

async function registerPlugin(shell: MockShell): Promise<StudioPlugin> {
  const plugin = studioPlugin();
  await plugin.register(shell);
  return plugin;
}

function findRoute(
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

function apiRequest(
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

function uploadRequest(
  options: {
    cookie?: string;
    file?: File;
    visibility?: string;
    writing?: { principal: string; id?: string };
  } = {},
): Request {
  const form = new FormData();
  if (options.file) form.set("file", options.file);
  if (options.visibility) form.set("visibility", options.visibility);
  if (options.writing) {
    form.set("writingType", "note");
    form.set("principal", options.writing.principal);
    if (options.writing.id) form.set("writingId", options.writing.id);
  }
  return new Request("https://yeehaa.io/studio/api/upload", {
    method: "POST",
    headers: options.cookie
      ? { Cookie: options.cookie, Origin: "https://yeehaa.io" }
      : {},
    body: form,
  });
}

describe("studio editor uploads", () => {
  const pngFile = (): File =>
    new File([new Uint8Array([0x89, 0x50, 0x4e, 0x47])], "photo.png", {
      type: "image/png",
    });

  it("requires an auth session", async () => {
    const shell = createEditorTestShell();
    const plugin = await registerPlugin(shell);

    const response = await findRoute(
      plugin,
      "/studio/api/upload",
      "POST",
    ).handler(uploadRequest({ file: pngFile() }));

    expect(response.status).toBe(401);
  });

  it("promotes an uploaded image through the registered upload-save handler", async () => {
    const shell = createEditorTestShell();
    const cookie = await createSessionCookie(shell);
    const seen: Array<{ kind: string; id: string }> = [];
    shell.getEntityRegistry().registerUploadSaveHandler({
      entityType: "image",
      mediaTypes: ["image/*"],
      handler: async (input) => {
        seen.push(input.upload);
        return {
          success: true,
          data: { entityId: "image-42", status: "created" },
        };
      },
    });
    const plugin = await registerPlugin(shell);

    const response = await findRoute(
      plugin,
      "/studio/api/upload",
      "POST",
    ).handler(uploadRequest({ cookie, file: pngFile() }));
    const payload = entityIdPayloadSchema.parse(await response.json());

    expect(response.status).toBe(201);
    expect(payload.entityId).toBe("image-42");
    // The handler received a runtime-upload reference, not raw bytes.
    expect(seen).toHaveLength(1);
    expect(seen[0]?.kind).toBe("upload");
    expect(seen[0]?.id.length).toBeGreaterThan(0);
  });

  it("checks image uploads against the current account and saved entry before staging", async () => {
    const shell = createEditorTestShell();
    await createSessionCookie(shell);
    const auth = authServiceOf(shell.getAuthRegistry());
    const admin = await auth.createAuthSession();
    const member = await auth.createUser({
      displayName: "Viewer",
      role: "trusted",
      status: "active",
    });
    const trusted = await auth.createAuthSession(member.userId);
    const seen: (string | undefined)[] = [];
    shell.getEntityRegistry().registerUploadSaveHandler({
      entityType: "image",
      mediaTypes: ["image/*"],
      handler: async (input) => {
        seen.push(input.visibility);
        return {
          success: true,
          data: { entityId: "picture", status: "created" },
        };
      },
    });
    const plugin = await registerPlugin(shell);
    const route = findRoute(plugin, "/studio/api/upload", "POST");
    const upload = async (
      session: typeof admin,
      visibility: string,
      id?: string,
      principal = session.subject,
    ): Promise<number> =>
      (
        await route.handler(
          uploadRequest({
            cookie: session.cookie,
            file: pngFile(),
            visibility,
            writing: { principal, ...(id && { id }) },
          }),
        )
      ).status;
    await shell.getEntityService().createEntity({
      entity: {
        entityType: "note",
        id: "secret",
        content: "Draft",
        metadata: {},
        visibility: "restricted",
      },
    });
    expect(await upload(admin, "unknown")).toBe(400);
    expect(await upload(admin, "public", "secret", trusted.subject)).toBe(403);
    expect(await upload(admin, "public", "secret")).toBe(409);
    expect(await upload(admin, "shared", "secret")).toBe(409);
    expect(await upload(trusted, "shared", "secret")).toBe(404);
    expect(await upload(trusted, "restricted")).toBe(403);
    expect(await upload(admin, "restricted", "secret")).toBe(201);
    expect(await upload(admin, "restricted")).toBe(201);
    expect(await upload(trusted, "shared")).toBe(201);
    expect(await upload(admin, "public")).toBe(201);
    expect(seen).toEqual(["restricted", "restricted", "shared", "public"]);
  });

  it("checks the document audience before promotion and sets it on the initial write", async () => {
    const shell = createEditorTestShell();
    const admin = await createSessionCookie(shell);
    const auth = authServiceOf(shell.getAuthRegistry());
    const member = await auth.createUser({
      displayName: "Alice",
      role: "trusted",
      status: "active",
    });
    const trusted = (await auth.createAuthSession(member.userId)).cookie;
    const seen: (string | undefined)[] = [];
    shell.getEntityRegistry().registerUploadSaveHandler({
      entityType: "document",
      mediaTypes: ["application/pdf"],
      handler: async (input) => {
        seen.push(input.visibility);
        return {
          success: true,
          data: { entityId: "report", status: "created" },
        };
      },
    });
    const plugin = await registerPlugin(shell);
    const route = findRoute(plugin, "/studio/api/upload", "POST");
    const file = new File(["%PDF-1.4"], "report.pdf", {
      type: "application/pdf",
    });
    const upload = async (
      cookie: string,
      visibility: string,
    ): Promise<Response> =>
      route.handler(uploadRequest({ cookie, file, visibility }));
    expect((await upload(admin, "unknown")).status).toBe(400);
    expect((await upload(trusted, "restricted")).status).toBe(403);
    expect((await upload(admin, "restricted")).status).toBe(201);
    expect((await upload(trusted, "shared")).status).toBe(201);
    expect(seen).toEqual(["restricted", "shared"]);
  });

  it("answers a file its type refuses with 422 and the reason, keeping nothing", async () => {
    const shell = createEditorTestShell();
    const cookie = await createSessionCookie(shell);
    shell.getEntityRegistry().registerUploadSaveHandler({
      entityType: "document",
      mediaTypes: ["application/epub+zip"],
      // The file was read and is not what it claims to be.
      handler: async () => ({
        success: false,
        error: "The file is not a PDF or an EPUB",
      }),
    });
    const plugin = await registerPlugin(shell);

    const response = await findRoute(
      plugin,
      "/studio/api/upload",
      "POST",
    ).handler(
      uploadRequest({
        cookie,
        file: new File(["just text"], "fake.epub", {
          type: "application/epub+zip",
        }),
      }),
    );

    // The request is what is wrong, not the brain: a proxy passes it on.
    expect(response.status).toBe(422);
    expect(await response.json()).toEqual({
      error: "The file is not a PDF or an EPUB",
    });
  });

  it("answers 500, without the reason, when keeping the file fails", async () => {
    const shell = createEditorTestShell();
    const cookie = await createSessionCookie(shell);
    shell.getEntityRegistry().registerUploadSaveHandler({
      entityType: "image",
      mediaTypes: ["image/*"],
      handler: async () => {
        throw new Error("the disk is full at /var/secret/path");
      },
    });
    const plugin = await registerPlugin(shell);

    const response = await findRoute(
      plugin,
      "/studio/api/upload",
      "POST",
    ).handler(uploadRequest({ cookie, file: pngFile() }));

    expect(response.status).toBe(500);
    expect(await response.json()).toEqual({ error: "Upload promotion failed" });
  });

  it("rejects media types no handler claims", async () => {
    const shell = createEditorTestShell();
    const cookie = await createSessionCookie(shell);
    const plugin = await registerPlugin(shell);

    const response = await findRoute(
      plugin,
      "/studio/api/upload",
      "POST",
    ).handler(
      uploadRequest({
        cookie,
        file: new File(["%PDF-1.4"], "doc.pdf", { type: "application/pdf" }),
      }),
    );

    expect(response.status).toBe(415);
  });

  it("rejects uploads without a file", async () => {
    const shell = createEditorTestShell();
    const cookie = await createSessionCookie(shell);
    const plugin = await registerPlugin(shell);

    const response = await findRoute(
      plugin,
      "/studio/api/upload",
      "POST",
    ).handler(uploadRequest({ cookie }));

    expect(response.status).toBe(400);
  });
});

describe("studio editor shell", () => {
  it("redirects to passkey login without a session", async () => {
    const shell = createEditorTestShell();
    const plugin = await registerPlugin(shell);

    const response = await findRoute(plugin, "/studio").handler(
      apiRequest("/studio"),
    );

    expect(response.status).toBe(302);
    expect(response.headers.get("location")).toBe("/login?return_to=%2Fstudio");
  });

  it("serves the editor shell with an auth session", async () => {
    const shell = createEditorTestShell();
    const cookie = await createSessionCookie(shell);
    const plugin = await registerPlugin(shell);

    const response = await findRoute(plugin, "/studio").handler(
      apiRequest("/studio", { cookie }),
    );
    const html = await response.text();

    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toContain("text/html");
    const manifest = await readAssetManifest();
    expect(html).toContain(`/studio/assets/${manifest.entrypoints.script}`);
    expect(html).toContain(`/studio/assets/${manifest.entrypoints.stylesheet}`);
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(html).toContain('data-studio-base-path="/studio"');
    expect(html).not.toContain("sveltia");
    expect(html).toContain('rel="manifest" href="/studio/app.webmanifest"');
  });

  it("refuses to be framed, so no other site can overlay a click on Studio", async () => {
    const shell = createEditorTestShell();
    const cookie = await createSessionCookie(shell);
    const plugin = await registerPlugin(shell);

    const response = await findRoute(plugin, "/studio").handler(
      apiRequest("/studio", { cookie }),
    );

    expect(response.status).toBe(200);
    expect(response.headers.get("x-frame-options")).toBe("DENY");
    expect(response.headers.get("content-security-policy")).toContain(
      "frame-ancestors 'none'",
    );
  });

  it("runs only the scripts Studio ships, and posts forms only here or to this computer", async () => {
    const shell = createEditorTestShell();
    const cookie = await createSessionCookie(shell);
    const plugin = await registerPlugin(shell);
    const open = (): Promise<Response> | Response =>
      findRoute(plugin, "/studio").handler(apiRequest("/studio", { cookie }));

    const response = await open();
    const policy = response.headers.get("content-security-policy") ?? "";
    const directives = new Map(
      policy.split("; ").map((directive) => {
        const [name = "", ...sources] = directive.split(" ");
        return [name, sources];
      }),
    );
    const nonce = /'nonce-([\w-]{36})'/.exec(policy)?.[1];
    expect(directives.get("script-src")).toEqual([
      "'self'",
      `'nonce-${nonce}'`,
    ]);
    expect(directives.get("default-src")).toEqual(["'self'"]);
    expect(directives.get("connect-src")).toEqual(["'self'"]);
    expect(directives.get("object-src")).toEqual(["'none'"]);
    expect(directives.get("base-uri")).toEqual(["'none'"]);
    // `brain vault` waits on this computer for the app password Connect posts.
    expect(directives.get("form-action")).toEqual([
      "'self'",
      "http://127.0.0.1:*",
      "http://localhost:*",
    ]);
    // The Site page frames the preview, whatever its address; documents are blobs.
    expect(directives.get("frame-src")).toEqual([
      "'self'",
      "blob:",
      "http:",
      "https:",
    ]);

    const html = await response.text();
    const inline = html.match(/<script(?![^>]*\ssrc=)[^>]*>/g) ?? [];
    expect(inline.length).toBeGreaterThan(0);
    expect(inline.filter((tag) => !tag.includes(`nonce="${nonce}"`))).toEqual(
      [],
    );
    // Every page has a nonce of its own.
    expect((await open()).headers.get("content-security-policy")).not.toBe(
      policy,
    );
  });

  it("serves native Studio Chat at the canonical /chat URL without redirecting", async () => {
    const shell = createEditorTestShell();
    const getPluginWebRoutes = shell.getPluginWebRoutes.bind(shell);
    shell.getPluginWebRoutes = (): RegisteredWebRoute[] => [
      ...getPluginWebRoutes(),
      {
        pluginId: "web-chat",
        fullPath: "/api/chat",
        definition: {
          path: "/api/chat",
          method: "POST",
          role: "chat-api",
          public: true,
          handler: (_request: Request): Response => new Response(),
        },
      },
      {
        pluginId: "web-chat",
        fullPath: "/api/chat/actions",
        definition: {
          path: "/api/chat/actions",
          method: "POST",
          public: true,
          handler: (_request: Request): Response => new Response(),
        },
      },
    ];
    shell.addPlugin({
      id: "web-chat",
      version: "0.0.0-test",
      type: "interface",
      packageName: "@brains/web-chat",
      register: async () => ({ tools: [], resources: [] }),
    });
    const cookie = await createSessionCookie(shell);
    const plugin = await registerPlugin(shell);

    const response = await findRoute(plugin, "/chat").handler(
      apiRequest("/chat?session=thread-1", { cookie }),
    );
    const html = await response.text();

    expect(response.status).toBe(200);
    expect(response.headers.get("location")).toBeNull();
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(html).toContain('rel="manifest" href="/studio/app.webmanifest"');
    const manifest = await findRoute(plugin, "/studio/app.webmanifest").handler(
      apiRequest("/studio/app.webmanifest"),
    );
    expect(await manifest.json()).toMatchObject({
      shortcuts: [
        { name: "Home", url: "/studio" },
        { name: "Chat", url: "/chat" },
      ],
    });
    expect(html).toContain(
      `/studio/assets/${(await readAssetManifest()).entrypoints.script}`,
    );
    expect(html).toContain('data-studio-base-path="/studio"');
    expect(html).not.toContain('class="console-strip"');
    expect(html).not.toContain("data-console-surface=");
    expect(html).toContain(
      'href="/logout?return_to=%2Fchat%3Fsession%3Dthread-1"',
    );
  });

  it("serves the Account view inside the shell to an active Public session", async () => {
    const shell = createEditorTestShell();
    const authPlugin = authServicePlugin({
      storageDir: await createTempDataDir("brains-studio-account-view-"),
    });
    await authPlugin.register(shell);
    const person = await authServiceOf(shell.getAuthRegistry()).createUser({
      displayName: "Public account holder",
      role: "public",
      status: "active",
    });
    const session = await authServiceOf(
      shell.getAuthRegistry(),
    ).createAuthSession(person.userId);
    const plugin = await registerPlugin(shell);

    const response = await findRoute(plugin, "/studio/workspaces").handler(
      apiRequest("/studio/workspaces/studio%3Aaccount", {
        cookie: session.cookie,
      }),
    );
    const html = await response.text();

    expect(response.status).toBe(200);
    expect(html).toContain('data-studio-base-path="/studio"');
    expect(html).toContain(
      'data-studio-principal-name="Public account holder"',
    );
    expect(html).toContain('data-studio-principal-role="public"');
  });

  it("gives the Account view the brain's MCP address when MCP serves over HTTP", async () => {
    const shell = createEditorTestShell();
    shell.registerInteraction(mcpInteraction());
    const cookie = await createSessionCookie(shell);
    const plugin = await registerPlugin(shell);

    const response = await findRoute(plugin, "/studio/workspaces").handler(
      apiRequest("/studio/workspaces/studio%3Aaccount", { cookie }),
    );

    expect(await response.text()).toContain(
      'data-studio-mcp-url="https://yeehaa.io/mcp"',
    );
  });

  it("builds the MCP address from the forwarded public origin", async () => {
    const shell = createEditorTestShell();
    shell.registerInteraction(mcpInteraction());
    const cookie = await createSessionCookie(shell);
    const plugin = await registerPlugin(shell);
    const request = new Request(
      "http://internal:8080/studio/workspaces/studio%3Aaccount",
      {
        headers: {
          Cookie: cookie,
          "X-Forwarded-Proto": "https",
          "X-Forwarded-Host": "yeehaa.io",
        },
      },
    );

    const response = await findRoute(plugin, "/studio/workspaces").handler(
      request,
    );

    expect(await response.text()).toContain(
      'data-studio-mcp-url="https://yeehaa.io/mcp"',
    );
  });

  it("gives the Account view the brain's drive address when the WebDAV plugin serves one", async () => {
    const shell = createEditorTestShell();
    shell.registerInteraction(webdavInteraction());
    const cookie = await createSessionCookie(shell);
    const plugin = await registerPlugin(shell);

    const response = await findRoute(plugin, "/studio/workspaces").handler(
      apiRequest("/studio/workspaces/studio%3Aaccount", { cookie }),
    );

    expect(await response.text()).toContain(
      'data-studio-dav-url="https://yeehaa.io/dav/"',
    );
  });

  it("omits the drive address without the WebDAV plugin", async () => {
    const shell = createEditorTestShell();
    const cookie = await createSessionCookie(shell);
    const plugin = await registerPlugin(shell);

    const response = await findRoute(plugin, "/studio/workspaces").handler(
      apiRequest("/studio/workspaces/studio%3Aaccount", { cookie }),
    );

    expect(await response.text()).not.toContain("data-studio-dav-url");
  });

  it("omits the MCP address without an HTTP MCP interface", async () => {
    const shell = createEditorTestShell();
    const cookie = await createSessionCookie(shell);
    const plugin = await registerPlugin(shell);

    const response = await findRoute(plugin, "/studio/workspaces").handler(
      apiRequest("/studio/workspaces/studio%3Aaccount", { cookie }),
    );

    expect(await response.text()).not.toContain("data-studio-mcp-url");
  });

  it("omits the MCP address for a person whose role cannot use it", async () => {
    const shell = createEditorTestShell();
    shell.registerInteraction(mcpInteraction());
    const authPlugin = authServicePlugin({
      storageDir: await createTempDataDir("brains-studio-account-mcp-"),
    });
    await authPlugin.register(shell);
    const person = await authServiceOf(shell.getAuthRegistry()).createUser({
      displayName: "Public account holder",
      role: "public",
      status: "active",
    });
    const session = await authServiceOf(
      shell.getAuthRegistry(),
    ).createAuthSession(person.userId);
    const plugin = await registerPlugin(shell);

    const response = await findRoute(plugin, "/studio/workspaces").handler(
      apiRequest("/studio/workspaces/studio%3Aaccount", {
        cookie: session.cookie,
      }),
    );

    expect(await response.text()).not.toContain("data-studio-mcp-url");
  });

  it("serves the authenticated shell for a deep entity route", async () => {
    const shell = createEditorTestShell();
    const cookie = await createSessionCookie(shell);
    const plugin = await registerPlugin(shell);

    const response = await findRoute(plugin, "/studio/entities").handler(
      apiRequest("/studio/entities/note/journal%2Fday-one", { cookie }),
    );
    const html = await response.text();

    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(html).toContain('data-studio-base-path="/studio"');
    expect(html).toContain(
      'href="/logout?return_to=%2Fstudio%2Fentities%2Fnote%2Fjournal%252Fday-one"',
    );
  });

  it("registers the editor asset route", async () => {
    const shell = createEditorTestShell();
    const plugin = await registerPlugin(shell);

    const manifest = await readAssetManifest();
    const assetRoute = findRoute(plugin, "/studio/assets");
    expect(assetRoute.match).toBe("prefix");

    const response = await assetRoute.handler(
      apiRequest(`/studio/assets/${manifest.entrypoints.script}`),
    );
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe(
      "public, max-age=31536000, immutable",
    );
    for (const path of [
      "app.js",
      "app.css",
      "studio-app-obsolete.js",
      "studio-app.js",
    ]) {
      const missing = await assetRoute.handler(
        apiRequest(`/studio/assets/${path}`),
      );
      expect(missing.status).toBe(404);
      expect(missing.headers.get("cache-control")).toBe("no-store");
    }
    const css = await assetRoute.handler(
      apiRequest(`/studio/assets/${manifest.entrypoints.stylesheet}`),
    );
    expect(css.status).toBe(200);
    expect(css.headers.get("content-type")).toContain("text/css");

    // Rebuilds/cache restores can retain older chunks. Test a published asset,
    // not an arbitrary obsolete file that the manifest correctly refuses.
    const accountChunk = Object.keys(manifest.assets).find((asset) =>
      /^studio-chunks\/account-view-.*\.js$/.test(asset),
    );
    if (!accountChunk) throw new Error("Missing built Account chunk");
    const chunkResponse = await assetRoute.handler(
      apiRequest(`/studio/assets/${accountChunk}`),
    );
    expect(chunkResponse.status).toBe(200);
    expect(chunkResponse.headers.get("content-type")).toContain(
      "text/javascript",
    );

    const traversal = await assetRoute.handler(
      apiRequest("/studio/assets/%2F..%2Fpackage.json"),
    );
    expect(traversal.status).toBe(404);
  });
});

describe("studio editor api", () => {
  it("checks member assignments submitted directly on create and update against the picker roster", async () => {
    const shell = createEditorTestShell();
    const cookie = await createSessionCookie(shell);
    const auth = authServiceOf(shell.getAuthRegistry());
    const reader = await auth.createUser({
      displayName: "Reader",
      role: "public",
    });
    const invited = await auth.createUser({
      displayName: "Member",
      role: "trusted",
      status: "invited",
    });
    const plugin = await registerPlugin(shell);
    const people = await findRoute(plugin, "/studio/api/members").handler(
      apiRequest("/studio/api/members", { cookie }),
    );
    const roster = await people.text();
    expect(roster).toContain(invited.userId);
    expect(roster).not.toContain(reader.userId);
    const id = await seedPost(shell);
    const schema = postFrontmatterSchema.extend({
      owners: z
        .array(z.union([z.string(), z.object({ id: z.string() })]))
        .optional()
        .meta({ studioWidget: "members" }),
    });
    shell.getEntityRegistry().getEffectiveFrontmatterSchema =
      (): typeof schema => schema;
    const path = "/studio/api/entities";
    const save = async (
      method: "POST" | "PUT",
      owner: unknown,
    ): Promise<Response> =>
      findRoute(plugin, path, method).handler(
        apiRequest(path, {
          cookie,
          method,
          body: {
            entityType: "post",
            id,
            baseContentHash: await versionOf(shell, "post", id),
            frontmatter: { title: "Post", owners: [owner] },
          },
        }),
      );
    const ref = `user:${reader.userId}`;
    for (const response of [
      await save("POST", ref),
      await save("PUT", { id: ref }),
    ]) {
      expect(response.status).toBe(400);
      expect(await response.json()).toMatchObject({
        error: "Choose an assignable member.",
      });
    }
    expect((await save("PUT", { id: `user:${invited.userId}` })).status).toBe(
      200,
    );
  });

  it("rejects every api route without an auth session", async () => {
    const shell = createEditorTestShell();
    await seedPost(shell);
    const plugin = await registerPlugin(shell);

    const attempts: Array<[WebRouteDefinition, Request]> = [
      [findRoute(plugin, "/studio/api/types"), apiRequest("/studio/api/types")],
      [
        findRoute(plugin, "/studio/api/push", "POST"),
        apiRequest("/studio/api/push", {
          method: "POST",
          body: { action: "disable" },
        }),
      ],
      [
        findRoute(plugin, "/studio/api/schema"),
        apiRequest("/studio/api/schema?type=post"),
      ],
      [
        findRoute(plugin, "/studio/api/entities"),
        apiRequest("/studio/api/entities?type=post"),
      ],
      [
        findRoute(plugin, "/studio/api/entities", "PUT"),
        apiRequest("/studio/api/entities", {
          method: "PUT",
          body: {
            entityType: "post",
            id: "hello-world",
            frontmatter: { title: "X" },
          },
        }),
      ],
      [
        findRoute(plugin, "/studio/api/entities", "POST"),
        apiRequest("/studio/api/entities", {
          method: "POST",
          body: { entityType: "post", frontmatter: { title: "X" } },
        }),
      ],
      [
        findRoute(plugin, "/studio/api/entities", "DELETE"),
        apiRequest("/studio/api/entities?type=post&id=hello-world", {
          method: "DELETE",
        }),
      ],
      [
        findRoute(plugin, "/studio/api/assist", "POST"),
        apiRequest("/studio/api/assist", {
          method: "POST",
          body: {
            entityType: "post",
            instruction: "tighten",
            selection: "The original body.",
            body: "The original body.",
            frontmatter: { title: "Hello World" },
          },
        }),
      ],
      [
        findRoute(plugin, "/studio/api/agents"),
        apiRequest("/studio/api/agents"),
      ],
      [
        findRoute(plugin, "/studio/api/ask-agent", "POST"),
        apiRequest("/studio/api/ask-agent", {
          method: "POST",
          body: {
            agent: "docs.example",
            instruction: "fact-check",
            selection: "The original body.",
          },
        }),
      ],
    ];

    for (const [route, request] of attempts) {
      const response = await route.handler(request);
      expect(response.status).toBe(401);
      expect(await response.json()).toEqual({
        error: "Authentication required",
      });
    }
  });

  it("rewrites a selected markdown range through AI without writing entities", async () => {
    const shell = createEditorTestShell();
    const cookie = await createSessionCookie(shell);
    await seedPost(shell, { id: "hello-world", body: "The original body." });
    const prompts: string[] = [];
    shell.generateObject = async <T>(
      prompt: string,
      schema: z.ZodType<T>,
    ): Promise<{ object: T }> => {
      prompts.push(prompt);
      return {
        object: schema.parse({ suggestion: "A tighter body." }),
      };
    };
    const plugin = await registerPlugin(shell);

    const response = await findRoute(
      plugin,
      "/studio/api/assist",
      "POST",
    ).handler(
      apiRequest("/studio/api/assist", {
        cookie,
        method: "POST",
        body: {
          entityType: "post",
          id: "hello-world",
          instruction: "tighten this",
          selection: "The original body.",
          body: "The original body.",
          frontmatter: { title: "Hello World" },
        },
      }),
    );
    const payload = suggestionPayloadSchema.parse(await response.json());

    expect(response.status).toBe(200);
    expect(payload.suggestion).toBe("A tighter body.");
    expect(prompts).toHaveLength(1);
    expect(prompts[0]).toContain("tighten this");
    expect(prompts[0]).toContain("Selected markdown");

    const stored = await shell.getEntityService().getEntity({
      entityType: "post",
      id: "hello-world",
    });
    expect(stored?.content).toContain("The original body.");
    expect(stored?.content).not.toContain("A tighter body.");
  });

  it("suggests a body summary and tags without writing entities", async () => {
    const shell = createEditorTestShell();
    const cookie = await createSessionCookie(shell);
    await seedPost(shell, {
      id: "hello-world",
      body: "A detailed original body.",
    });
    const prompts: string[] = [];
    shell.generateObject = async <T>(
      prompt: string,
      schema: z.ZodType<T>,
    ): Promise<{ object: T }> => {
      prompts.push(prompt);
      return {
        object: schema.parse(
          prompt.includes("Suggest tags")
            ? { suggestions: ["studio", "authoring"] }
            : { suggestion: "A concise summary." },
        ),
      };
    };
    const plugin = await registerPlugin(shell);
    const route = findRoute(plugin, "/studio/api/assist", "POST");

    const summary = await route.handler(
      apiRequest("/studio/api/assist", {
        cookie,
        method: "POST",
        body: {
          variant: "summarize",
          entityType: "post",
          id: "hello-world",
          targetField: "summary",
          body: "A detailed original body.",
          frontmatter: { title: "Hello World" },
        },
      }),
    );
    expect(summary.status).toBe(200);
    expect(await summary.json()).toEqual({
      variant: "summarize",
      targetField: "summary",
      suggestion: "A concise summary.",
    });

    const tags = await route.handler(
      apiRequest("/studio/api/assist", {
        cookie,
        method: "POST",
        body: {
          variant: "tag-suggest",
          entityType: "post",
          id: "hello-world",
          targetField: "tags",
          body: "A detailed original body.",
          frontmatter: { title: "Hello World" },
        },
      }),
    );
    expect(tags.status).toBe(200);
    expect(await tags.json()).toEqual({
      variant: "tag-suggest",
      targetField: "tags",
      suggestions: ["studio", "authoring"],
    });
    expect(prompts).toHaveLength(2);

    const stored = await shell.getEntityService().getEntity({
      entityType: "post",
      id: "hello-world",
    });
    expect(stored?.content).toContain("A detailed original body.");
    expect(stored?.content).not.toContain("A concise summary.");
    expect(stored?.content).not.toContain("authoring");
  });

  it("rejects prompt variants targeting incompatible fields", async () => {
    const shell = createEditorTestShell();
    const cookie = await createSessionCookie(shell);
    await seedPost(shell, { id: "hello-world", body: "Body" });
    const plugin = await registerPlugin(shell);
    const route = findRoute(plugin, "/studio/api/assist", "POST");

    for (const body of [
      {
        variant: "summarize",
        entityType: "post",
        id: "hello-world",
        targetField: "tags",
        body: "Body",
        frontmatter: { title: "Hello" },
      },
      {
        variant: "tag-suggest",
        entityType: "post",
        id: "hello-world",
        targetField: "title",
        body: "Body",
        frontmatter: { title: "Hello" },
      },
    ]) {
      const response = await route.handler(
        apiRequest("/studio/api/assist", {
          cookie,
          method: "POST",
          body,
        }),
      );
      expect(response.status).toBe(400);
    }
  });

  it("lists approved agents only when the a2a interface answers", async () => {
    const shell = createEditorTestShell();
    await seedPost(shell, { id: "hello-world", body: "The original body." });
    shell.getMessageBus().subscribe(a2aAgentsContract.name, async () => ({
      success: true,
      data: {
        agents: [
          { id: "docs.example", label: "Docs" },
          { id: "review.example", label: "Reviewer" },
        ],
      },
    }));
    const cookie = await createSessionCookie(shell);
    const plugin = await registerPlugin(shell);

    const response = await findRoute(plugin, "/studio/api/agents").handler(
      apiRequest("/studio/api/agents?type=post&id=hello-world", { cookie }),
    );

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      agents: [
        { id: "docs.example", label: "Docs" },
        { id: "review.example", label: "Reviewer" },
      ],
    });
  });

  it("asks one agent about a selection without writing entities", async () => {
    const shell = createEditorTestShell();
    const cookie = await createSessionCookie(shell);
    await seedPost(shell, { id: "hello-world", body: "The original body." });
    const calls: unknown[] = [];
    const sources = [
      {
        id: "@docs.example/post/guide",
        source: "entity",
        address: "@docs.example/post/guide",
        url: "https://docs.example/articles/guide",
      },
    ];
    shell.getMessageBus().subscribe(a2aCallContract.name, async (message) => {
      calls.push(message.payload);
      return {
        success: true,
        data: {
          state: "completed",
          response: "The claim is accurate.",
          sources,
        },
      };
    });
    const plugin = await registerPlugin(shell);

    const response = await findRoute(
      plugin,
      "/studio/api/ask-agent",
      "POST",
    ).handler(
      apiRequest("/studio/api/ask-agent", {
        cookie,
        method: "POST",
        body: {
          entityType: "post",
          id: "hello-world",
          agent: "docs.example",
          instruction: "Is this accurate?",
          selection: "The original body.",
        },
      }),
    );

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      agentId: "docs.example",
      state: "completed",
      response: "The claim is accurate.",
      sources,
    });
    expect(calls).toEqual([
      expect.objectContaining({
        agent: "docs.example",
        instruction: "Is this accurate?",
        selection: "The original body.",
        entityType: "post",
        entityId: "hello-world",
        actor: expect.objectContaining({ kind: "user" }),
        interfaceType: "studio",
      }),
    ]);
    const stored = await shell.getEntityService().getEntity({
      entityType: "post",
      id: "hello-world",
    });
    expect(stored?.content).toContain("The original body.");
    expect(stored?.content).not.toContain("The claim is accurate.");
  });

  it("answers an agent the a2a handler refuses with the refusal's code and status", async () => {
    const shell = createEditorTestShell();
    await seedPost(shell, { id: "hello-world", body: "Text" });
    shell.getMessageBus().subscribe(a2aCallContract.name, async () => ({
      success: false,
      error: "Agent unknown.example is not saved or approved.",
      code: "permission_denied",
    }));
    const cookie = await createSessionCookie(shell);
    const plugin = await registerPlugin(shell);

    const response = await findRoute(
      plugin,
      "/studio/api/ask-agent",
      "POST",
    ).handler(
      apiRequest("/studio/api/ask-agent", {
        cookie,
        method: "POST",
        body: {
          entityType: "post",
          id: "hello-world",
          agent: "unknown.example",
          instruction: "Review",
          selection: "Text",
        },
      }),
    );

    expect(response.status).toBe(403);
    expect(await response.json()).toEqual({
      error: "Agent unknown.example is not saved or approved.",
      code: "permission_denied",
    });
  });

  it("keeps an a2a failure's diagnostic out of the author's answer", async () => {
    const shell = createEditorTestShell();
    await seedPost(shell, { id: "hello-world", body: "Text" });
    shell.getMessageBus().subscribe(a2aCallContract.name, async () => ({
      success: false,
      error: "socket hang up at 10.0.0.7:443",
    }));
    const cookie = await createSessionCookie(shell);
    const plugin = await registerPlugin(shell);

    const response = await findRoute(
      plugin,
      "/studio/api/ask-agent",
      "POST",
    ).handler(
      apiRequest("/studio/api/ask-agent", {
        cookie,
        method: "POST",
        body: {
          entityType: "post",
          id: "hello-world",
          agent: "approved.example",
          instruction: "Review",
          selection: "Text",
        },
      }),
    );

    expect(response.status).toBe(500);
    expect(await response.json()).toEqual({
      error: "The operation failed",
      code: "handler_failed",
    });
  });

  it("degrades to model-only discovery when a2a is not installed", async () => {
    const shell = createEditorTestShell();
    await seedPost(shell, { id: "hello-world", body: "Text" });
    const cookie = await createSessionCookie(shell);
    const plugin = await registerPlugin(shell);

    const agents = await findRoute(plugin, "/studio/api/agents").handler(
      apiRequest("/studio/api/agents?type=post&id=hello-world", { cookie }),
    );
    expect(await agents.json()).toEqual({ agents: [] });

    const ask = await findRoute(
      plugin,
      "/studio/api/ask-agent",
      "POST",
    ).handler(
      apiRequest("/studio/api/ask-agent", {
        cookie,
        method: "POST",
        body: {
          entityType: "post",
          id: "hello-world",
          agent: "docs.example",
          instruction: "Review",
          selection: "Text",
        },
      }),
    );
    expect(ask.status).toBe(503);
    expect(await ask.json()).toEqual({ error: "Agent asking is unavailable" });
  });

  it("rejects empty and oversized assist selections", async () => {
    const shell = createEditorTestShell();
    const cookie = await createSessionCookie(shell);
    const plugin = await registerPlugin(shell);
    const route = findRoute(plugin, "/studio/api/assist", "POST");

    for (const selection of ["", "x".repeat(8_001)]) {
      const response = await route.handler(
        apiRequest("/studio/api/assist", {
          cookie,
          method: "POST",
          body: {
            entityType: "post",
            instruction: "tighten",
            selection,
            body: selection,
            frontmatter: { title: "Hello World" },
          },
        }),
      );
      expect(response.status).toBe(400);
    }
  });

  it("offers its pages to the ⌘K palette, by the caller's permission", async () => {
    const shell = createEditorTestShell();
    await registerPlugin(shell);
    const ask = async (
      permissionLevel: "public" | "trusted" | "admin",
    ): Promise<unknown> =>
      (
        await shell.getMessageBus().collect({
          type: consoleJumpDestinationsContract.name,
          sender: "test",
          payload: { permissionLevel },
        })
      ).flatMap((answer) =>
        "data" in answer && Array.isArray(answer.data) ? answer.data : [],
      );

    const admin = await ask("admin");
    expect(admin).toContainEqual(
      expect.objectContaining({
        title: "Home",
        href: "/studio/workspaces/studio%3Aoverview",
        primary: true,
      }),
    );
    expect(admin).toContainEqual(
      expect.objectContaining({ title: "Account", primary: true }),
    );
    expect(admin).toContainEqual({
      id: "studio/entities/post",
      title: "Posts",
      sub: "Library",
      href: "/studio/entities/post",
    });
    // The site's details are the Site page's settings, wherever it is shown.
    expect(admin).toContainEqual(
      expect.objectContaining({ title: "Site info", sub: "Publishing" }),
    );

    const visitor = JSON.stringify(await ask("public"));
    expect(visitor).toContain("Account");
    expect(visitor).not.toContain("studio:overview");
    expect(visitor).not.toContain("Posts");
  });

  it("lists entity types with adapter flags", async () => {
    const shell = createEditorTestShell();
    const cookie = await createSessionCookie(shell);
    await seedPost(shell);
    const plugin = await registerPlugin(shell);

    const response = await findRoute(plugin, "/studio/api/types").handler(
      apiRequest("/studio/api/types", { cookie }),
    );
    const payload = typeListPayloadSchema.parse(await response.json());

    expect(response.status).toBe(200);
    const post = payload.types.find((t) => t.entityType === "post");
    expect(post).toEqual({
      entityType: "post",
      classification: "content",
      label: "Posts",
      singularLabel: "Post",
      isSingleton: false,
      hasBody: true,
      count: 1,
      capabilities: {
        canRead: true,
        canCreate: true,
        canUpdate: true,
        canDelete: true,
        canExtract: true,
        canPublish: true,
        canAssist: true,
      },
      collection: false,
      hierarchy: { kind: "folder", nested: true },
    });
  });

  it("includes installed media without editable frontmatter, but not absent media", async () => {
    const shell = createEditorTestShell();
    shell.getEntityRegistry().registerEntityType(
      "image",
      baseEntitySchema,
      new TestAdapter({
        entityType: "image",
        frontmatterSchema: z.object({}),
      }),
    );
    const cookie = await createSessionCookie(shell);
    const plugin = await registerPlugin(shell);
    const response = await findRoute(plugin, "/studio/api/types").handler(
      apiRequest("/studio/api/types", { cookie }),
    );
    const payload = typeListPayloadSchema
      .extend({ mediaCounts: z.record(z.string(), z.number()) })
      .parse(await response.json());
    expect(payload.mediaCounts).toEqual({ images: 0 });
    expect(payload.types.some((type) => type.entityType === "image")).toBe(
      false,
    );
  });

  it("honours entityDisplay overrides in type labels", async () => {
    const shell = createEditorTestShell();
    const cookie = await createSessionCookie(shell);
    const plugin = studioPlugin({
      entityDisplay: { post: { label: "Essay" } },
    });
    await plugin.register(shell);

    const response = await findRoute(plugin, "/studio/api/types").handler(
      apiRequest("/studio/api/types", { cookie }),
    );
    const payload = typeListPayloadSchema.parse(await response.json());

    expect(payload.types.find((t) => t.entityType === "post")?.label).toBe(
      "Essays",
    );
    expect(
      payload.types.find((t) => t.entityType === "post")?.singularLabel,
    ).toBe("Essay");
  });

  it("names the cover a type's rows show, as its adapter declares it", async () => {
    const shell = createEditorTestShell();
    const essaySchema = z.object({
      title: z.string(),
      coverImageId: z.string().optional(),
    });
    const registry = shell.getEntityRegistry();
    registry.registerEntityType(
      "essay",
      baseEntitySchema,
      new TestAdapter({
        entityType: "essay",
        frontmatterSchema: essaySchema,
        supportsCoverImage: true,
      }),
    );
    const known = registry.getEffectiveFrontmatterSchema.bind(registry);
    registry.getEffectiveFrontmatterSchema = (
      type: string,
    ): z.ZodObject<z.ZodRawShape> | undefined =>
      type === "essay" ? essaySchema : known(type);
    const cookie = await createSessionCookie(shell);
    const plugin = await registerPlugin(shell);
    const fieldsOf = async (type: string): Promise<unknown> =>
      z
        .object({ fields: z.array(z.record(z.string(), z.unknown())) })
        .parse(
          await (
            await findRoute(plugin, "/studio/api/schema").handler(
              apiRequest(`/studio/api/schema?type=${type}`, { cookie }),
            )
          ).json(),
        )
        .fields.find((field) => field["name"] === "coverImageId");

    expect(await fieldsOf("essay")).toMatchObject({
      name: "coverImageId",
      widget: "image",
      column: "cover",
    });
  });

  it("returns field descriptors for a type", async () => {
    const shell = createEditorTestShell();
    const cookie = await createSessionCookie(shell);
    const plugin = await registerPlugin(shell);

    const response = await findRoute(plugin, "/studio/api/schema").handler(
      apiRequest("/studio/api/schema?type=post", { cookie }),
    );
    const payload = z
      .object({
        entityType: z.string(),
        isSingleton: z.boolean(),
        hasBody: z.boolean(),
        fields: z.array(z.record(z.string(), z.unknown())),
      })
      .parse(await response.json());

    expect(response.status).toBe(200);
    expect(payload.entityType).toBe("post");
    expect(payload.isSingleton).toBe(false);
    expect(payload.hasBody).toBe(true);
    expect(payload.fields).toEqual([
      { name: "title", label: "Title", widget: "string" },
      { name: "summary", label: "Summary", widget: "text", required: false },
      {
        name: "tags",
        label: "Tags",
        widget: "list",
        required: false,
        field: { name: "tags", label: "Tags", widget: "string" },
      },
      {
        name: "published",
        label: "Published",
        widget: "boolean",
        required: false,
      },
      adminVisibilityField,
    ]);
  });

  it("starts Team Home and new notes at Shared without changing other entry defaults", async () => {
    const shell = createEditorTestShell();
    const cookie = await createSessionCookie(shell);
    const plugin = studioPlugin({ defaultNoteVisibility: "shared" });
    await plugin.register(shell);
    const page = await findRoute(plugin, "/studio/workspaces").handler(
      apiRequest("/studio/workspaces/studio%3Aoverview", { cookie }),
    );
    expect(page.status).toBe(200);
    expect(await page.text()).toContain('data-studio-note-visibility="shared"');
    for (const [type, audience] of [
      ["note", "shared"],
      ["post", "public"],
    ] as const) {
      const response = await findRoute(plugin, "/studio/api/schema").handler(
        apiRequest(`/studio/api/schema?type=${type}`, { cookie }),
      );
      expect(response.status).toBe(200);
      expect(await response.json()).toMatchObject({
        fields: expect.arrayContaining([
          { ...adminVisibilityField, default: audience },
        ]),
      });
    }
  });

  it("treats base notes as raw markdown with no frontmatter form", async () => {
    const shell = createEditorTestShell();
    const cookie = await createSessionCookie(shell);
    const plugin = await registerPlugin(shell);

    const response = await findRoute(plugin, "/studio/api/schema").handler(
      apiRequest("/studio/api/schema?type=note", { cookie }),
    );
    const payload = z
      .object({
        format: z.string(),
        hasBody: z.boolean(),
        fields: z.array(z.unknown()),
      })
      .parse(await response.json());

    expect(response.status).toBe(200);
    expect(payload.format).toBe("raw");
    expect(payload.hasBody).toBe(true);
    // The note's domain frontmatter bookkeeping stays hidden, while the
    // system-owned visibility control remains available for every entity.
    expect(payload.fields).toEqual([adminVisibilityField]);
  });

  it("exposes adapter-owned raw-note titles without adding an editable title property", async () => {
    const shell = createEditorTestShell();
    const cookie = await createSessionCookie(shell);
    const content = "# A readable heading\n\nBody";
    await shell.getEntityService().createEntity({
      entity: {
        id: "opaque-note-id",
        entityType: "note",
        content,
        metadata: { title: "A readable heading" },
        visibility: "public",
        created: "2026-07-01T00:00:00.000Z",
        updated: "2026-07-01T00:00:00.000Z",
      },
    });
    const plugin = await registerPlugin(shell);
    const route = findRoute(plugin, "/studio/api/entities");
    const detail = await route.handler(
      apiRequest("/studio/api/entities?type=note&id=opaque-note-id", {
        cookie,
      }),
    );
    const labelSchema = z.object({
      id: z.string(),
      displayTitle: z.string(),
      frontmatter: z.record(z.string(), z.unknown()),
    });
    const decoded = z
      .object({ entity: labelSchema.extend({ body: z.string() }) })
      .parse(await detail.json());
    expect(decoded.entity.displayTitle).toBe("A readable heading");
    expect(decoded.entity.frontmatter).toEqual({ visibility: "public" });
    expect(decoded.entity.body).toBe(content);
    const list = await route.handler(
      apiRequest("/studio/api/entities?type=note", { cookie }),
    );
    expect(
      z.object({ entities: z.array(labelSchema) }).parse(await list.json())
        .entities[0]?.displayTitle,
    ).toBe("A readable heading");
  });

  it("uses current adapter title projections on list and detail without writing stored notes", async () => {
    const shell = createEditorTestShell();
    const cookie = await createSessionCookie(shell);
    const service = shell.getEntityService();
    await service.createEntity({
      entity: {
        id: "stored-placeholder",
        entityType: "note",
        content: "First body line\nSecond line",
        metadata: { title: "Untitled" },
        visibility: "public",
        created: "2026-07-01T00:00:00.000Z",
        updated: "2026-07-01T00:00:00.000Z",
      },
    });
    const before = await service.getEntity({
      entityType: "note",
      id: "stored-placeholder",
    });
    shell.getEntityRegistry().getAdapter("note").extractMetadata = (
      entity,
    ): Record<string, unknown> => ({
      ...entity.metadata,
      title: "Adapter-projected fallback",
    });
    const plugin = await registerPlugin(shell);
    const route = findRoute(plugin, "/studio/api/entities");
    const label = z.object({ displayTitle: z.string() });
    const list = await route.handler(
      apiRequest("/studio/api/entities?type=note", { cookie }),
    );
    expect(
      z.object({ entities: z.array(label) }).parse(await list.json())
        .entities[0]?.displayTitle,
    ).toBe("Adapter-projected fallback");
    const detail = await route.handler(
      apiRequest("/studio/api/entities?type=note&id=stored-placeholder", {
        cookie,
      }),
    );
    expect(
      z.object({ entity: label }).parse(await detail.json()).entity
        .displayTitle,
    ).toBe("Adapter-projected fallback");
    expect(
      await service.getEntity({ entityType: "note", id: "stored-placeholder" }),
    ).toEqual(before);
  });

  for (const entityType of ["note", "post", "brief"]) {
    for (const example of [
      {
        name: "authored frontmatter title",
        content:
          "---\ntitle: Actual title\ntags: [example]\n---\n\n# Body heading",
        metadata: { title: "Actual title" },
        expected: "Actual title",
      },
      {
        name: "projected title without an authored title",
        content: "---\nstatus: draft\n---\n\n# Body heading",
        metadata: { title: "Projected title" },
        expected: "Projected title",
      },
      {
        name: "adapter title independent of frontmatter and body",
        content:
          "---\ntitle: Different source title\n---\n\n# Different heading",
        metadata: { title: "Adapter-owned title" },
        expected: "Adapter-owned title",
      },
      {
        name: "malformed frontmatter",
        content: "---\ntitle: [broken\nstatus: draft\n---\n\n# Actual heading",
        metadata: { title: "Adapter-owned title" },
        expected: "Adapter-owned title",
      },
      {
        name: "missing projected title",
        content: "---\nstatus: draft\n---\n\n# Not an adapter title",
        metadata: {},
        expected: undefined,
      },
      {
        name: "invalid projected title",
        content: "---\nstatus: draft\n---\n\n# Not an adapter title",
        metadata: { title: 42 },
        expected: undefined,
      },
      {
        name: "blank projected title",
        content: "---\nstatus: draft\n---\n\n# Not an adapter title",
        metadata: { title: "   " },
        expected: undefined,
      },
    ]) {
      it(`keeps ${entityType} ${example.name} out of YAML-derived list labels`, async () => {
        const shell = createEditorTestShell();
        const cookie = await createSessionCookie(shell);
        await shell.getEntityService().createEntity({
          entity: {
            id: "label-regression",
            entityType,
            content: example.content,
            metadata: example.metadata,
            visibility: "public",
            created: "2026-07-01T00:00:00.000Z",
            updated: "2026-07-01T00:00:00.000Z",
          },
        });
        const plugin = await registerPlugin(shell);
        const route = findRoute(plugin, "/studio/api/entities");
        const labelSchema = z.object({ displayTitle: z.string().optional() });
        const list = await route.handler(
          apiRequest(`/studio/api/entities?type=${entityType}`, { cookie }),
        );
        const decodedList = z
          .object({ entities: z.array(labelSchema) })
          .parse(await list.json());
        expect(decodedList.entities).toHaveLength(1);
        expect(decodedList.entities[0]?.displayTitle).toBe(example.expected);
        const detail = await route.handler(
          apiRequest(
            `/studio/api/entities?type=${entityType}&id=label-regression`,
            { cookie },
          ),
        );
        const decoded = z
          .object({
            entity: labelSchema.extend({
              body: z.string(),
              frontmatter: z.record(z.string(), z.unknown()),
            }),
          })
          .parse(await detail.json());
        expect(decoded.entity.displayTitle).toBe(example.expected);
        if (entityType === "note") {
          expect(decoded.entity.body).toBe(example.content);
          expect(decoded.entity.frontmatter).toEqual({ visibility: "public" });
        }
        const stored = await shell
          .getEntityService()
          .getEntity({ entityType, id: "label-regression" });
        expect(stored?.content).toBe(example.content);
      });
    }
  }

  it("round-trips a raw note verbatim, even when it opens with a horizontal rule", async () => {
    const shell = createEditorTestShell();
    const cookie = await createSessionCookie(shell);
    // A leading --- here is a markdown horizontal rule, not frontmatter.
    const content = "---\n\nStarts with a rule.\n\n---\n\nEnds with one.\n";
    await shell.getEntityService().createEntity({
      entity: {
        id: "rule-note",
        entityType: "note",
        content,
        metadata: {},
        visibility: "public",
        created: "2026-07-01T00:00:00.000Z",
        updated: "2026-07-01T00:00:00.000Z",
      },
    });
    const plugin = await registerPlugin(shell);

    const readBack = await findRoute(plugin, "/studio/api/entities").handler(
      apiRequest("/studio/api/entities?type=note&id=rule-note", { cookie }),
    );
    const payload = entityPayloadSchema.parse(await readBack.json());
    expect(payload.entity.frontmatter).toEqual({ visibility: "public" });
    expect(payload.entity.body).toBe(content);

    const newBody = "Rewritten.\n\n---\n\nStill raw.\n";
    const update = await findRoute(
      plugin,
      "/studio/api/entities",
      "PUT",
    ).handler(
      apiRequest("/studio/api/entities", {
        cookie,
        method: "PUT",
        body: {
          entityType: "note",
          id: "rule-note",
          baseContentHash: await versionOf(shell, "note", "rule-note"),
          frontmatter: { visibility: "restricted" },
          body: newBody,
        },
      }),
    );
    expect(update.status).toBe(200);

    const stored = await shell.getEntityService().getEntity({
      entityType: "note",
      id: "rule-note",
      visibilityScope: "restricted",
    });
    expect(stored?.content).toBe(newBody);
    expect(stored?.visibility).toBe("restricted");
  });

  it("keeps the fields the form leaves out when only the title and body are edited", async () => {
    const shell = createEditorTestShell();
    const cookie = await createSessionCookie(shell);
    const header = [
      "title: Open Knowledge Fellowship",
      "status: watch",
      "passedTheme: Eligibility or geography",
      "suggestedCall: go",
      "suggestedReason: Fits the commons work.",
      "suggestedFit: It funds open tools.",
      "suggestionBasis: a1b2c3d4e5f60718",
      "suggestionPreparedAt: '2026-12-11T12:00:00.000Z'",
    ];
    await shell.getEntityService().createEntity({
      entity: {
        id: "okf",
        entityType: "opportunity",
        content: `---\n${header.join("\n")}\n---\n\nWhy it fits.\n`,
        metadata: {},
        visibility: "restricted",
        created: "2026-07-01T00:00:00.000Z",
        updated: "2026-07-01T00:00:00.000Z",
      },
    });
    const plugin = await registerPlugin(shell);

    // The form the editor presents, and the values it loaded into it.
    const schema = z
      .object({ fields: z.array(z.object({ name: z.string() })) })
      .parse(
        await (
          await findRoute(plugin, "/studio/api/schema").handler(
            apiRequest("/studio/api/schema?type=opportunity", { cookie }),
          )
        ).json(),
      );
    const presented = schema.fields.map((field) => field.name);
    expect(presented).toContain("passedTheme");
    expect(presented).not.toContain("suggestedCall");
    const loaded = entityPayloadSchema.parse(
      await (
        await findRoute(plugin, "/studio/api/entities").handler(
          apiRequest("/studio/api/entities?type=opportunity&id=okf", {
            cookie,
          }),
        )
      ).json(),
    ).entity;
    // Saved as the editor saves: only the fields it presents.
    const frontmatter = Object.fromEntries(
      presented.flatMap((name) =>
        Object.hasOwn(loaded.frontmatter, name)
          ? [[name, loaded.frontmatter[name]]]
          : [],
      ),
    );

    const update = await findRoute(
      plugin,
      "/studio/api/entities",
      "PUT",
    ).handler(
      apiRequest("/studio/api/entities", {
        cookie,
        method: "PUT",
        body: {
          entityType: "opportunity",
          id: "okf",
          baseContentHash: await versionOf(shell, "opportunity", "okf"),
          frontmatter: {
            ...frontmatter,
            title: "Open Knowledge Fellowship 2027",
          },
          body: "Why it fits, rewritten.\n",
        },
      }),
    );
    expect(update.status).toBe(200);

    const stored = await shell.getEntityService().getEntity({
      entityType: "opportunity",
      id: "okf",
      visibilityScope: "restricted",
    });
    const content = stored?.content ?? "";
    expect(content).toContain("title: Open Knowledge Fellowship 2027");
    expect(content).toContain("Why it fits, rewritten.");
    for (const kept of header.slice(1)) expect(content).toContain(kept);
  });

  it("keeps the stored value of a field the brain owns when a save carries another", async () => {
    const shell = createEditorTestShell();
    const cookie = await createSessionCookie(shell);
    await shell.getEntityService().createEntity({
      entity: {
        id: "peer",
        entityType: "contact",
        content:
          "---\nshownAs: Peer\nendpoint: https://peer.example\ncardCid: stored-cid\n---\n\nNotes.\n",
        metadata: {},
        visibility: "restricted",
        created: "2026-07-01T00:00:00.000Z",
        updated: "2026-07-01T00:00:00.000Z",
      },
    });
    const plugin = await registerPlugin(shell);

    const update = await findRoute(
      plugin,
      "/studio/api/entities",
      "PUT",
    ).handler(
      apiRequest("/studio/api/entities", {
        cookie,
        method: "PUT",
        body: {
          entityType: "contact",
          id: "peer",
          baseContentHash: await versionOf(shell, "contact", "peer"),
          frontmatter: {
            shownAs: "The peer",
            endpoint: "https://elsewhere.example",
            cardCid: "sent-cid",
          },
          body: "Notes.\n",
        },
      }),
    );
    expect(update.status).toBe(200);

    const stored = await shell.getEntityService().getEntity({
      entityType: "contact",
      id: "peer",
      visibilityScope: "restricted",
    });
    const content = stored?.content ?? "";
    expect(content).toContain("shownAs: The peer");
    expect(content).toContain("https://peer.example");
    expect(content).toContain("cardCid: stored-cid");
    expect(content).not.toContain("elsewhere.example");
    expect(content).not.toContain("sent-cid");
  });

  it("projects authoritative visibility into the editor and keeps it after reload", async () => {
    const shell = createEditorTestShell();
    const cookie = await createSessionCookie(shell);
    await shell.getEntityService().createEntity({
      entity: {
        id: "restricted-brief",
        entityType: "brief",
        // Stored content can lag the top-level policy field. The editor must
        // render the entity's authoritative visibility, not this envelope.
        content: "---\ntitle: Restricted\n---\n\nBody.\n",
        metadata: { title: "Restricted" },
        visibility: "restricted",
        created: "2026-07-01T00:00:00.000Z",
        updated: "2026-07-01T00:00:00.000Z",
      },
    });
    const plugin = await registerPlugin(shell);

    const read = await findRoute(plugin, "/studio/api/entities").handler(
      apiRequest("/studio/api/entities?type=brief&id=restricted-brief", {
        cookie,
      }),
    );
    const loaded = entityPayloadSchema.parse(await read.json());
    expect(loaded.entity.frontmatter).toEqual({
      title: "Restricted",
      visibility: "restricted",
    });

    const update = await findRoute(
      plugin,
      "/studio/api/entities",
      "PUT",
    ).handler(
      apiRequest("/studio/api/entities", {
        cookie,
        method: "PUT",
        body: {
          entityType: "brief",
          id: "restricted-brief",
          baseContentHash: await versionOf(shell, "brief", "restricted-brief"),
          frontmatter: { title: "Restricted", visibility: "public" },
          body: "Edited.\n",
        },
      }),
    );

    expect(update.status).toBe(200);
    const stored = await shell.getEntityService().getEntity({
      entityType: "brief",
      id: "restricted-brief",
      visibilityScope: "restricted",
    });
    expect(stored?.visibility).toBe("public");
    expect(stored?.content).toContain("Edited.");
    expect(stored?.content).not.toContain("visibility:");

    const readAfterSave = await findRoute(
      plugin,
      "/studio/api/entities",
    ).handler(
      apiRequest("/studio/api/entities?type=brief&id=restricted-brief", {
        cookie,
      }),
    );
    const reloaded = entityPayloadSchema.parse(await readAfterSave.json());
    expect(reloaded.entity.frontmatter["visibility"]).toBe("public");
  });

  it("rejects frontmatter writes to raw types", async () => {
    const shell = createEditorTestShell();
    const cookie = await createSessionCookie(shell);
    await shell.getEntityService().createEntity({
      entity: {
        id: "plain-note",
        entityType: "note",
        content: "Just text.\n",
        metadata: {},
        visibility: "public",
        created: "2026-07-01T00:00:00.000Z",
        updated: "2026-07-01T00:00:00.000Z",
      },
    });
    const plugin = await registerPlugin(shell);

    const response = await findRoute(
      plugin,
      "/studio/api/entities",
      "PUT",
    ).handler(
      apiRequest("/studio/api/entities", {
        cookie,
        method: "PUT",
        body: {
          entityType: "note",
          id: "plain-note",
          frontmatter: { title: "Sneaky" },
          body: "Just text.\n",
        },
      }),
    );

    expect(response.status).toBe(400);
  });

  it("rejects schema requests for unknown types", async () => {
    const shell = createEditorTestShell();
    const cookie = await createSessionCookie(shell);
    const plugin = await registerPlugin(shell);

    const response = await findRoute(plugin, "/studio/api/schema").handler(
      apiRequest("/studio/api/schema?type=mystery", { cookie }),
    );

    expect(response.status).toBe(404);
  });

  it("returns filtered totals and stable sorted pages for collection searches", async () => {
    const shell = createEditorTestShell();
    const cookie = await createSessionCookie(shell);
    for (const [id, title, visibility, status, month] of [
      ["a", "Alpha notes", "public", "draft", "01"],
      ["b", "Beta notes", "restricted", "draft", "02"],
      ["c", "Gamma notes", "restricted", "published", "03"],
      ["d", "Unrelated", "restricted", "draft", "04"],
    ] as const) {
      await shell.getEntityService().createEntity({
        entity: {
          id,
          entityType: "post",
          content: `---\ntitle: ${title}\n---\n\nBody`,
          metadata: { status },
          visibility,
          created: `2026-${month}-01T00:00:00Z`,
          updated: `2026-${month}-01T00:00:00Z`,
        },
      });
    }
    const plugin = await registerPlugin(shell);
    const route = findRoute(plugin, "/studio/api/entities");
    const search = async (
      query: string,
    ): Promise<z.infer<typeof entityListPayloadSchema>> => {
      const response = await route.handler(
        apiRequest(`/studio/api/entities?type=post&${query}`, { cookie }),
      );
      expect(response.status).toBe(200);
      return entityListPayloadSchema.parse(await response.json());
    };
    const filtered = await search(
      "q=notes&visibility=restricted&status=draft&limit=1",
    );
    expect(filtered.total).toBe(1);
    expect(filtered.entities.map((entity) => entity.id)).toEqual(["b"]);
    const ascending = await search("q=notes&sort=created-asc&offset=1&limit=1");
    expect(ascending.total).toBe(3);
    expect(ascending.entities.map((entity) => entity.id)).toEqual(["b"]);
    expect(
      (await search("q=notes&sort=created-desc&limit=1")).entities[0]?.id,
    ).toBe("c");
    expect((await search("q=no-match")).total).toBe(0);
    for (const query of [
      "visibility=admin",
      "sort=content",
      `q=${"x".repeat(201)}`,
    ]) {
      expect(
        (
          await route.handler(
            apiRequest(`/studio/api/entities?type=post&${query}`, { cookie }),
          )
        ).status,
      ).toBe(400);
    }
  });

  it("lists entities of a type with their frontmatter", async () => {
    const shell = createEditorTestShell();
    const cookie = await createSessionCookie(shell);
    await seedPost(shell, { id: "first-post", title: "First Post" });
    const plugin = await registerPlugin(shell);

    const response = await findRoute(plugin, "/studio/api/entities").handler(
      apiRequest("/studio/api/entities?type=post", { cookie }),
    );
    const payload = entityListPayloadSchema.parse(await response.json());

    expect(response.status).toBe(200);
    expect(payload.entities).toHaveLength(1);
    expect(payload.entities[0]?.id).toBe("first-post");
    expect(payload.entities[0]?.entityType).toBe("post");
    expect(payload.entities[0]?.frontmatter["title"]).toBe("First Post");
  });

  it("returns bounded entity pages", async () => {
    const shell = createEditorTestShell();
    const cookie = await createSessionCookie(shell);
    for (let index = 1; index <= 12; index += 1) {
      await seedPost(shell, {
        id: `post-${index}`,
        title: `Post ${index}`,
      });
    }
    const plugin = await registerPlugin(shell);
    const route = findRoute(plugin, "/studio/api/entities");

    const response = await route.handler(
      apiRequest("/studio/api/entities?type=post&offset=10&limit=10", {
        cookie,
      }),
    );
    const payload = entityListPayloadSchema.parse(await response.json());

    expect(response.status).toBe(200);
    expect(payload.entities).toHaveLength(2);

    const invalid = await route.handler(
      apiRequest("/studio/api/entities?type=post&limit=0", { cookie }),
    );
    expect(invalid.status).toBe(400);
  });

  it("returns the content hash so edits can carry a precondition", async () => {
    const shell = createEditorTestShell();
    const cookie = await createSessionCookie(shell);
    await seedPost(shell, { id: "hello-world" });
    const plugin = await registerPlugin(shell);

    const response = await findRoute(plugin, "/studio/api/entities").handler(
      apiRequest("/studio/api/entities?type=post&id=hello-world", { cookie }),
    );
    const payload = z
      .object({ entity: z.object({ contentHash: z.string() }) })
      .parse(await response.json());

    expect(payload.entity.contentHash.length).toBeGreaterThan(0);
  });

  it("rejects a stale write when the entity changed under the editor", async () => {
    const shell = createEditorTestShell();
    const cookie = await createSessionCookie(shell);
    await seedPost(shell, { id: "hello-world", title: "Hello World" });
    const plugin = await registerPlugin(shell);

    const response = await findRoute(
      plugin,
      "/studio/api/entities",
      "PUT",
    ).handler(
      apiRequest("/studio/api/entities", {
        cookie,
        method: "PUT",
        body: {
          entityType: "post",
          id: "hello-world",
          frontmatter: { title: "Overwrites concurrent edit" },
          baseContentHash: "hash-of-a-version-that-no-longer-exists",
        },
      }),
    );

    expect(response.status).toBe(409);
    const payload = z
      .object({ error: z.string() })
      .parse(await response.json());
    expect(payload.error).toContain("changed");

    // The stale write must not land.
    const stored = await shell.getEntityService().getEntity({
      entityType: "post",
      id: "hello-world",
    });
    expect(stored?.content).toContain("title: Hello World");
  });

  it("accepts a write whose precondition matches the stored version", async () => {
    const shell = createEditorTestShell();
    const cookie = await createSessionCookie(shell);
    await seedPost(shell, { id: "hello-world", title: "Hello World" });
    const plugin = await registerPlugin(shell);

    const read = await findRoute(plugin, "/studio/api/entities").handler(
      apiRequest("/studio/api/entities?type=post&id=hello-world", { cookie }),
    );
    const { entity } = entityPayloadSchema.parse(await read.json());

    const response = await findRoute(
      plugin,
      "/studio/api/entities",
      "PUT",
    ).handler(
      apiRequest("/studio/api/entities", {
        cookie,
        method: "PUT",
        body: {
          entityType: "post",
          id: "hello-world",
          frontmatter: { title: "Fresh Edit" },
          baseContentHash: entity.contentHash,
        },
      }),
    );

    expect(response.status).toBe(200);
    const stored = await shell.getEntityService().getEntity({
      entityType: "post",
      id: "hello-world",
    });
    expect(stored?.content).toContain("title: Fresh Edit");
  });

  it("tells the client when a save changed nothing", async () => {
    // The entity service skips no-op writes (no event, no export, no
    // commit), so the save-pipeline strip must know not to wait for one.
    const shell = createEditorTestShell();
    const cookie = await createSessionCookie(shell);
    await seedPost(shell, { id: "hello-world" });
    const plugin = await registerPlugin(shell);
    const put = findRoute(plugin, "/studio/api/entities", "PUT");
    const writeBody = {
      entityType: "post",
      id: "hello-world",
      baseContentHash: await versionOf(shell, "post", "hello-world"),
      frontmatter: { title: "Edited Once" },
      body: "The edited body.",
    };

    const first = await put.handler(
      apiRequest("/studio/api/entities", {
        cookie,
        method: "PUT",
        body: writeBody,
      }),
    );
    expect(first.status).toBe(200);
    expect(skippedPayloadSchema.parse(await first.json()).skipped).toBe(false);

    const second = await put.handler(
      apiRequest("/studio/api/entities", {
        cookie,
        method: "PUT",
        body: writeBody,
      }),
    );
    expect(second.status).toBe(200);
    expect(skippedPayloadSchema.parse(await second.json()).skipped).toBe(true);
  });

  it("returns a single entity with frontmatter and body split", async () => {
    const shell = createEditorTestShell();
    const cookie = await createSessionCookie(shell);
    await seedPost(shell, {
      id: "hello-world",
      title: "Hello World",
      body: "The original body.",
    });
    const plugin = await registerPlugin(shell);

    const response = await findRoute(plugin, "/studio/api/entities").handler(
      apiRequest("/studio/api/entities?type=post&id=hello-world", { cookie }),
    );
    const payload = entityPayloadSchema.parse(await response.json());

    expect(response.status).toBe(200);
    expect(payload.entity.id).toBe("hello-world");
    expect(payload.entity.frontmatter).toEqual({
      title: "Hello World",
      visibility: "public",
    });
    expect(payload.entity.body.trim()).toBe("The original body.");
  });

  it("returns 404 for a missing entity", async () => {
    const shell = createEditorTestShell();
    const cookie = await createSessionCookie(shell);
    const plugin = await registerPlugin(shell);

    const response = await findRoute(plugin, "/studio/api/entities").handler(
      apiRequest("/studio/api/entities?type=post&id=nope", { cookie }),
    );

    expect(response.status).toBe(404);
  });

  it("updates frontmatter through the entity service and preserves the body", async () => {
    const shell = createEditorTestShell();
    const cookie = await createSessionCookie(shell);
    await seedPost(shell, {
      id: "hello-world",
      title: "Hello World",
      body: "The original body.",
    });
    const plugin = await registerPlugin(shell);

    const response = await findRoute(
      plugin,
      "/studio/api/entities",
      "PUT",
    ).handler(
      apiRequest("/studio/api/entities", {
        cookie,
        method: "PUT",
        body: {
          entityType: "post",
          id: "hello-world",
          baseContentHash: await versionOf(shell, "post", "hello-world"),
          frontmatter: { title: "Hello Again", summary: "Now with summary" },
        },
      }),
    );
    const payload = entityIdPayloadSchema.parse(await response.json());

    expect(response.status).toBe(200);
    expect(payload.entityId).toBe("hello-world");

    // The write must be observable through the entity service.
    const stored = await shell.getEntityService().getEntity({
      entityType: "post",
      id: "hello-world",
    });
    expect(stored?.content).toContain("title: Hello Again");
    expect(stored?.content).toContain("summary: Now with summary");
    expect(stored?.content).toContain("The original body.");
  });

  it("round-trips body and frontmatter together on update", async () => {
    const shell = createEditorTestShell();
    const cookie = await createSessionCookie(shell);
    await seedPost(shell, {
      id: "hello-world",
      title: "Hello World",
      body: "The original body.",
    });
    const plugin = await registerPlugin(shell);

    const response = await findRoute(
      plugin,
      "/studio/api/entities",
      "PUT",
    ).handler(
      apiRequest("/studio/api/entities", {
        cookie,
        method: "PUT",
        body: {
          entityType: "post",
          id: "hello-world",
          baseContentHash: await versionOf(shell, "post", "hello-world"),
          frontmatter: { title: "Hello Body" },
          body: "A **rewritten** body.\n\nWith two paragraphs.",
        },
      }),
    );

    expect(response.status).toBe(200);

    const readBack = await findRoute(plugin, "/studio/api/entities").handler(
      apiRequest("/studio/api/entities?type=post&id=hello-world", { cookie }),
    );
    const payload = entityPayloadSchema.parse(await readBack.json());
    expect(payload.entity.frontmatter).toEqual({
      title: "Hello Body",
      visibility: "public",
    });
    expect(payload.entity.body).toBe(
      "A **rewritten** body.\n\nWith two paragraphs.",
    );
  });

  it("rejects a body for entity types without one", async () => {
    const shell = createEditorTestShell();
    const cookie = await createSessionCookie(shell);
    await shell.getEntityService().createEntity({
      entity: {
        id: "site-info",
        entityType: "site-info",
        content: "---\nsiteName: Rover\n---\n",
        metadata: {},
        visibility: "public",
        created: "2026-07-01T00:00:00.000Z",
        updated: "2026-07-01T00:00:00.000Z",
      },
    });
    const plugin = await registerPlugin(shell);

    const response = await findRoute(
      plugin,
      "/studio/api/entities",
      "PUT",
    ).handler(
      apiRequest("/studio/api/entities", {
        cookie,
        method: "PUT",
        body: {
          entityType: "site-info",
          id: "site-info",
          frontmatter: { siteName: "Rover" },
          body: "This type has no body.",
        },
      }),
    );

    expect(response.status).toBe(400);
  });

  it("rejects frontmatter that fails schema validation before writing", async () => {
    const shell = createEditorTestShell();
    const cookie = await createSessionCookie(shell);
    await seedPost(shell, { id: "hello-world", title: "Hello World" });
    const plugin = await registerPlugin(shell);

    const response = await findRoute(
      plugin,
      "/studio/api/entities",
      "PUT",
    ).handler(
      apiRequest("/studio/api/entities", {
        cookie,
        method: "PUT",
        body: {
          entityType: "post",
          id: "hello-world",
          // title is required by the schema
          frontmatter: { summary: "no title" },
        },
      }),
    );

    expect(response.status).toBe(400);

    const stored = await shell.getEntityService().getEntity({
      entityType: "post",
      id: "hello-world",
    });
    expect(stored?.content).toContain("title: Hello World");
  });

  it("creates an entity with a server-derived id", async () => {
    const shell = createEditorTestShell();
    const cookie = await createSessionCookie(shell);
    const plugin = await registerPlugin(shell);

    const response = await findRoute(
      plugin,
      "/studio/api/entities",
      "POST",
    ).handler(
      apiRequest("/studio/api/entities", {
        cookie,
        method: "POST",
        body: {
          entityType: "post",
          frontmatter: { title: "Fresh Post" },
          body: "First draft.",
        },
      }),
    );
    const payload = entityIdPayloadSchema.parse(await response.json());

    expect(response.status).toBe(201);
    expect(payload.entityId.length).toBeGreaterThan(0);

    const stored = await shell.getEntityService().getEntity({
      entityType: "post",
      id: payload.entityId,
    });
    expect(stored?.content).toContain("title: Fresh Post");
    expect(stored?.content).toContain("First draft.");
  });

  describe("a type with a fixed visibility", () => {
    function withFixedType(
      visibility: "public" | "shared",
    ): ReturnType<typeof createEditorTestShell> {
      const shell = createEditorTestShell();
      const registry = shell.getEntityRegistry();
      const skillSchema = z.object({ name: z.string() });
      const schemaOf = registry.getEffectiveFrontmatterSchema;
      registry.getEffectiveFrontmatterSchema = (
        type: string,
      ): z.ZodObject<z.ZodRawShape> | undefined =>
        type === "skill" ? skillSchema : schemaOf(type);
      registry.registerEntityType(
        "skill",
        baseEntitySchema,
        new TestAdapter({
          entityType: "skill",
          frontmatterSchema: skillSchema,
          isSingleton: false,
          hasBody: true,
        }),
        { fixedVisibility: visibility },
      );
      return shell;
    }

    it("offers no visibility choice", async () => {
      const shell = withFixedType("public");
      const cookie = await createSessionCookie(shell);
      const plugin = await registerPlugin(shell);

      const response = await findRoute(plugin, "/studio/api/schema").handler(
        apiRequest("/studio/api/schema?type=skill", { cookie }),
      );
      const payload = z
        .object({ fields: z.array(z.object({ name: z.string() })) })
        .parse(await response.json());

      expect(response.status).toBe(200);
      expect(payload.fields.map((field) => field.name)).toEqual(["name"]);
    });

    it("creates a record at its visibility when the form states none", async () => {
      const shell = withFixedType("shared");
      const cookie = await createSessionCookie(shell);
      const plugin = await registerPlugin(shell);

      const response = await findRoute(
        plugin,
        "/studio/api/entities",
        "POST",
      ).handler(
        apiRequest("/studio/api/entities", {
          cookie,
          method: "POST",
          body: {
            entityType: "skill",
            frontmatter: { name: "Plan a workshop" },
            body: "Design and run a workshop.",
          },
        }),
      );
      const payload = entityIdPayloadSchema.parse(await response.json());

      expect(response.status).toBe(201);
      const stored = await shell.getEntityService().getEntity({
        entityType: "skill",
        id: payload.entityId,
        visibilityScope: "shared",
      });
      expect(stored?.visibility).toBe("shared");
    });
  });

  it("rejects creates that fail schema validation before writing", async () => {
    const shell = createEditorTestShell();
    const cookie = await createSessionCookie(shell);
    const plugin = await registerPlugin(shell);

    const response = await findRoute(
      plugin,
      "/studio/api/entities",
      "POST",
    ).handler(
      apiRequest("/studio/api/entities", {
        cookie,
        method: "POST",
        // title is required by the schema
        body: { entityType: "post", frontmatter: { summary: "no title" } },
      }),
    );

    expect(response.status).toBe(400);
    const listed = await shell
      .getEntityService()
      .listEntities({ entityType: "post" });
    expect(listed).toHaveLength(0);
  });

  it("rejects creates for unknown entity types", async () => {
    const shell = createEditorTestShell();
    const cookie = await createSessionCookie(shell);
    const plugin = await registerPlugin(shell);

    const response = await findRoute(
      plugin,
      "/studio/api/entities",
      "POST",
    ).handler(
      apiRequest("/studio/api/entities", {
        cookie,
        method: "POST",
        body: { entityType: "mystery", frontmatter: { title: "X" } },
      }),
    );

    expect(response.status).toBe(404);
  });

  it("deletes an entity through the entity service", async () => {
    const shell = createEditorTestShell();
    const cookie = await createSessionCookie(shell);
    await seedPost(shell, { id: "doomed", title: "Doomed" });
    const plugin = await registerPlugin(shell);

    const response = await findRoute(
      plugin,
      "/studio/api/entities",
      "DELETE",
    ).handler(
      apiRequest("/studio/api/entities?type=post&id=doomed", {
        cookie,
        method: "DELETE",
        body: {
          confirmed: true,
          baseContentHash: await versionOf(shell, "post", "doomed"),
        },
      }),
    );

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ deleted: true });

    const stored = await shell.getEntityService().getEntity({
      entityType: "post",
      id: "doomed",
    });
    expect(stored).toBeNull();
  });

  it("refuses to delete an entry that changed since the editor loaded it", async () => {
    const shell = createEditorTestShell();
    const cookie = await createSessionCookie(shell);
    await seedPost(shell, { id: "doomed", title: "Doomed" });
    const plugin = await registerPlugin(shell);

    const read = await findRoute(plugin, "/studio/api/entities").handler(
      apiRequest("/studio/api/entities?type=post&id=doomed", { cookie }),
    );
    const { entity } = entityPayloadSchema.parse(await read.json());

    // An agent or a sync changes the entry while it is open in Studio.
    const stored = await shell.getEntityService().getEntityRaw({
      entityType: "post",
      id: "doomed",
      visibilityScope: "restricted",
    });
    if (!stored) throw new Error("No seeded post");
    await shell.getEntityService().updateEntity({
      entity: {
        ...stored,
        content: "---\ntitle: Doomed\n---\n\nA newer body.\n",
      },
    });
    const current = await versionOf(shell, "post", "doomed");
    expect(current).not.toBe(entity.contentHash);

    const response = await findRoute(
      plugin,
      "/studio/api/entities",
      "DELETE",
    ).handler(
      apiRequest("/studio/api/entities?type=post&id=doomed", {
        cookie,
        method: "DELETE",
        body: { confirmed: true, baseContentHash: entity.contentHash },
      }),
    );

    expect(response.status).toBe(409);
    const payload = z
      .object({ error: z.string(), currentContentHash: z.string() })
      .parse(await response.json());
    expect(payload.error).toContain("changed since you opened it");
    expect(payload.currentContentHash).toBe(current);

    const kept = await shell.getEntityService().getEntity({
      entityType: "post",
      id: "doomed",
    });
    expect(kept?.content).toContain("A newer body.");
  });

  it("refuses a delete that names no version", async () => {
    const shell = createEditorTestShell();
    const cookie = await createSessionCookie(shell);
    await seedPost(shell, { id: "doomed", title: "Doomed" });
    const plugin = await registerPlugin(shell);

    const response = await findRoute(
      plugin,
      "/studio/api/entities",
      "DELETE",
    ).handler(
      apiRequest("/studio/api/entities?type=post&id=doomed", {
        cookie,
        method: "DELETE",
        body: { confirmed: true },
      }),
    );

    expect(response.status).toBe(400);
    expect(await versionOf(shell, "post", "doomed")).not.toBe(
      "no-such-version",
    );
  });

  it("returns 404 when deleting a missing entity", async () => {
    const shell = createEditorTestShell();
    const cookie = await createSessionCookie(shell);
    const plugin = await registerPlugin(shell);

    const response = await findRoute(
      plugin,
      "/studio/api/entities",
      "DELETE",
    ).handler(
      apiRequest("/studio/api/entities?type=post&id=ghost", {
        cookie,
        method: "DELETE",
        body: { confirmed: true, baseContentHash: "a-version-long-gone" },
      }),
    );

    expect(response.status).toBe(404);
  });

  it("reports singleton types with their adapter flags", async () => {
    const shell = createEditorTestShell();
    const cookie = await createSessionCookie(shell);
    const plugin = await registerPlugin(shell);

    const response = await findRoute(plugin, "/studio/api/types").handler(
      apiRequest("/studio/api/types", { cookie }),
    );
    const payload = typeListPayloadSchema.parse(await response.json());

    const siteInfo = payload.types.find((t) => t.entityType === "site-info");
    expect(siteInfo).toMatchObject({ isSingleton: true, hasBody: false });
  });

  it("serves the singleton record through the same entity endpoints", async () => {
    const shell = createEditorTestShell();
    const cookie = await createSessionCookie(shell);
    await shell.getEntityService().createEntity({
      entity: {
        id: "site-info",
        entityType: "site-info",
        content: "---\nsiteName: Rover\n---\n",
        metadata: {},
        visibility: "public",
        created: "2026-07-01T00:00:00.000Z",
        updated: "2026-07-01T00:00:00.000Z",
      },
    });
    const plugin = await registerPlugin(shell);

    const response = await findRoute(plugin, "/studio/api/entities").handler(
      apiRequest("/studio/api/entities?type=site-info", { cookie }),
    );
    const payload = entityListPayloadSchema.parse(await response.json());

    expect(response.status).toBe(200);
    expect(payload.entities).toHaveLength(1);
    expect(payload.entities[0]?.frontmatter["siteName"]).toBe("Rover");
  });

  it("returns 404 when updating a missing entity", async () => {
    const shell = createEditorTestShell();
    const cookie = await createSessionCookie(shell);
    const plugin = await registerPlugin(shell);

    const response = await findRoute(
      plugin,
      "/studio/api/entities",
      "PUT",
    ).handler(
      apiRequest("/studio/api/entities", {
        cookie,
        method: "PUT",
        body: {
          entityType: "post",
          id: "ghost",
          baseContentHash: await versionOf(shell, "post", "ghost"),
          frontmatter: { title: "Ghost" },
        },
      }),
    );

    expect(response.status).toBe(404);
  });
});

describe("studio editor sync status", () => {
  /** The payload directory-sync answers sync:status:request with. */
  const syncStatusData = {
    syncPath: "/tmp/sync",
    isInitialized: true,
    watchEnabled: true,
    lastSync: "2026-07-09T10:00:00.000Z",
    totalFiles: 3,
    byEntityType: { post: 3 },
    git: {
      branch: "main",
      hasChanges: false,
      ahead: 0,
      behind: 0,
      lastCommit: "abc1234def5678",
      remote: "origin/main",
    },
  };

  it("requires an auth session", async () => {
    const shell = createEditorTestShell();
    const plugin = await registerPlugin(shell);

    const response = await findRoute(plugin, "/studio/api/sync-status").handler(
      apiRequest("/studio/api/sync-status"),
    );

    expect(response.status).toBe(401);
  });

  it("maps the directory-sync status onto the save-pipeline payload", async () => {
    const shell = createEditorTestShell();
    shell
      .getMessageBus()
      .subscribe(directorySyncStatusContract.name, async () => ({
        success: true,
        data: syncStatusData,
      }));
    const cookie = await createSessionCookie(shell);
    const plugin = await registerPlugin(shell);

    const response = await findRoute(plugin, "/studio/api/sync-status").handler(
      apiRequest("/studio/api/sync-status", { cookie }),
    );
    const payload = syncStatusPayloadSchema.parse(await response.json());

    expect(response.status).toBe(200);
    expect(payload.directorySync).toEqual({
      lastSync: "2026-07-09T10:00:00.000Z",
      watching: true,
    });
    expect(payload.git).toEqual({
      branch: "main",
      hasChanges: false,
      ahead: 0,
      behind: 0,
      lastCommit: "abc1234def5678",
      remote: "origin/main",
    });
  });

  it("degrades to nulls when directory-sync is not installed", async () => {
    const shell = createEditorTestShell();
    const cookie = await createSessionCookie(shell);
    const plugin = await registerPlugin(shell);

    const response = await findRoute(plugin, "/studio/api/sync-status").handler(
      apiRequest("/studio/api/sync-status", { cookie }),
    );
    const payload = syncStatusPayloadSchema.parse(await response.json());

    expect(response.status).toBe(200);
    expect(payload.directorySync).toBeNull();
    expect(payload.git).toBeNull();
  });

  it("degrades to nulls when the status payload is malformed", async () => {
    const shell = createEditorTestShell();
    shell
      .getMessageBus()
      .subscribe(directorySyncStatusContract.name, async () => ({
        success: true,
        data: { unexpected: true },
      }));
    const cookie = await createSessionCookie(shell);
    const plugin = await registerPlugin(shell);

    const response = await findRoute(plugin, "/studio/api/sync-status").handler(
      apiRequest("/studio/api/sync-status", { cookie }),
    );
    const payload = syncStatusPayloadSchema.parse(await response.json());

    expect(response.status).toBe(200);
    expect(payload.directorySync).toBeNull();
    expect(payload.git).toBeNull();
  });
});

describe("studio image previews", () => {
  const png = Buffer.from(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
    "base64",
  );

  async function previewShell(
    content: (shell: MockShell) => Promise<string>,
    metadata: Record<string, unknown> = {},
  ): Promise<{ route: WebRouteDefinition; cookie: string }> {
    const shell = createEditorTestShell();
    shell.getEntityRegistry().registerEntityType(
      "image",
      baseEntitySchema,
      new TestAdapter({
        entityType: "image",
        frontmatterSchema: z.object({}),
        hasBody: false,
      }),
    );
    await shell.getEntityService().createEntity({
      entity: {
        id: "cover",
        entityType: "image",
        content: await content(shell),
        metadata,
        visibility: "public",
        created: "2026-07-01T00:00:00.000Z",
        updated: "2026-07-01T00:00:00.000Z",
      },
    });
    const plugin = await registerPlugin(shell);
    return {
      route: findRoute(plugin, "/studio/api/images"),
      cookie: await createSessionCookie(shell),
    };
  }

  it("streams an asset-backed image with its media type", async () => {
    const { route, cookie } = await previewShell(
      async (shell) => (await shell.getEntityService().stageAsset(png)).ref,
      { mediaType: "image/png", sizeBytes: png.byteLength },
    );

    const response = await route.handler(
      apiRequest("/studio/api/images?id=cover", { cookie }),
    );

    expect(response.status).toBe(200);
    expect(response.headers.get("Content-Type")).toBe("image/png");
    expect(response.headers.get("Cache-Control")).toBe("no-store");
    expect(Buffer.from(await response.arrayBuffer())).toEqual(png);
  });

  it("lists the brain's images, newest first, with their titles and alt text", async () => {
    const shell = createEditorTestShell();
    shell.getEntityRegistry().registerEntityType(
      "image",
      baseEntitySchema,
      new TestAdapter({
        entityType: "image",
        frontmatterSchema: z.object({}),
        hasBody: false,
      }),
    );
    const store = async (
      id: string,
      updated: string,
      metadata: Record<string, unknown>,
    ): Promise<void> => {
      await shell.getEntityService().createEntity({
        entity: {
          id,
          entityType: "image",
          content: (await shell.getEntityService().stageAsset(png)).ref,
          metadata: { mediaType: "image/png", ...metadata },
          visibility: id === "ledger" ? "shared" : "public",
          created: updated,
          updated,
        },
      });
    };
    await store("sensor-wall", "2026-07-01T00:00:00.000Z", {
      title: "Sensor wall",
      alt: "Rows of sensors on a brick wall",
      altSource: "owner",
    });
    await store("ledger", "2026-07-03T00:00:00.000Z", { title: "Ledger" });
    const plugin = await registerPlugin(shell);
    const cookie = await createSessionCookie(shell);

    const response = await findRoute(
      plugin,
      "/studio/api/image-library",
    ).handler(apiRequest("/studio/api/image-library?limit=10", { cookie }));
    const publicPicker = await findRoute(
      plugin,
      "/studio/api/image-library",
    ).handler(
      apiRequest("/studio/api/image-library?limit=10&scope=public", { cookie }),
    );
    expect(await publicPicker.json()).toMatchObject({
      total: 1,
      images: [{ id: "sensor-wall" }],
    });

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      total: 2,
      images: [
        {
          id: "ledger",
          title: "Ledger",
          alt: "",
          altSource: "fallback",
          updated: "2026-07-03T00:00:00.000Z",
        },
        {
          id: "sensor-wall",
          title: "Sensor wall",
          alt: "Rows of sensors on a brick wall",
          altSource: "owner",
          updated: "2026-07-01T00:00:00.000Z",
        },
      ],
    });
  });

  it("serves a row's thumbnail small, never the full image", async () => {
    const wide = Buffer.from(
      await new Bun.Image(png).resize(400, 200).png().bytes(),
    );
    const { route, cookie } = await previewShell(
      async (shell) => (await shell.getEntityService().stageAsset(wide)).ref,
      { mediaType: "image/png", sizeBytes: wide.byteLength },
    );

    const thumbnail = await route.handler(
      apiRequest("/studio/api/images?id=cover&width=160", { cookie }),
    );
    expect(thumbnail.status).toBe(200);
    expect(thumbnail.headers.get("Content-Type")).toBe("image/webp");
    expect(thumbnail.headers.get("Cache-Control")).toBe("no-store");
    const bytes = new Uint8Array(await thumbnail.arrayBuffer());
    expect(await new Bun.Image(bytes).metadata()).toMatchObject({
      width: 160,
      height: 80,
    });
    // Only the thumbnail size is served; any other width is refused.
    const other = await route.handler(
      apiRequest("/studio/api/images?id=cover&width=1200", { cookie }),
    );
    expect(other.status).toBe(400);
  });

  it("serves a legacy inline image as bytes", async () => {
    const { route, cookie } = await previewShell(
      async () => `data:image/png;base64,${png.toString("base64")}`,
    );

    const response = await route.handler(
      apiRequest("/studio/api/images?id=cover", { cookie }),
    );

    expect(response.headers.get("Content-Type")).toBe("image/png");
    expect(Buffer.from(await response.arrayBuffer())).toEqual(png);
  });

  it("serves a restricted image's bytes to no lesser session, even through a public twin", async () => {
    const shell = createEditorTestShell();
    shell.getEntityRegistry().registerEntityType(
      "image",
      baseEntitySchema,
      new TestAdapter({
        entityType: "image",
        frontmatterSchema: z.object({}),
        hasBody: false,
      }),
    );
    const asset = await shell.getEntityService().stageAsset(png);
    for (const [id, visibility] of [
      ["private-cover", "restricted"],
      ["public-twin", "public"],
    ] as const) {
      await shell.getEntityService().createEntity({
        entity: {
          id,
          entityType: "image",
          content: asset.ref,
          metadata: { mediaType: "image/png", sizeBytes: png.byteLength },
          visibility,
          created: "2026-07-01T00:00:00.000Z",
          updated: "2026-07-01T00:00:00.000Z",
        },
      });
    }
    const plugin = await registerPlugin(shell);
    const route = findRoute(plugin, "/studio/api/images");
    const authPlugin = authServicePlugin({
      storageDir: await createTempDataDir("brains-studio-preview-scope-"),
    });
    await authPlugin.register(shell);
    const auth = authServiceOf(shell.getAuthRegistry());
    const sessions = await Promise.all(
      (["trusted", "public"] as const).map(async (role) => {
        const user = await auth.createUser({
          displayName: role,
          role,
          status: "active",
        });
        return (await auth.createAuthSession(user.userId)).cookie;
      }),
    );

    // The trusted session is admitted: it previews the public twin.
    const [trustedCookie] = sessions;
    const twin = await route.handler(
      apiRequest("/studio/api/images?id=public-twin", {
        cookie: trustedCookie ?? "",
      }),
    );
    expect(twin.status).toBe(200);

    for (const cookie of sessions) {
      const hidden = await route.handler(
        apiRequest("/studio/api/images?id=private-cover", { cookie }),
      );
      expect(hidden.status).not.toBe(200);
      const byRef = await route.handler(
        apiRequest(`/studio/api/images?id=${encodeURIComponent(asset.ref)}`, {
          cookie,
        }),
      );
      expect(byRef.status).not.toBe(200);
    }
  });

  it("refuses content that is not an image", async () => {
    const { route, cookie } = await previewShell(
      async () => "javascript:alert(1)",
    );

    const response = await route.handler(
      apiRequest("/studio/api/images?id=cover", { cookie }),
    );

    expect(response.status).toBe(404);
  });
});

/** Two people open the same details, and both save. */
async function expectLaterSaveRefused(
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

describe("studio image details", () => {
  const png = Buffer.from(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
    "base64",
  );

  async function detailsShell(): Promise<{
    shell: MockShell;
    plugin: StudioPlugin;
    cookie: string;
    ref: string;
  }> {
    const shell = createEditorTestShell();
    shell.getEntityRegistry().registerEntityType(
      "image",
      baseEntitySchema,
      new TestAdapter({
        entityType: "image",
        frontmatterSchema: z.object({}),
        hasBody: false,
      }),
    );
    const { ref } = await shell.getEntityService().stageAsset(png);
    await shell.getEntityService().createEntity({
      entity: {
        id: "harbor",
        entityType: "image",
        content: ref,
        metadata: {
          title: "Harbor",
          alt: "Fishing boats moored at dawn",
          altSource: "generated",
          mediaType: "image/png",
          sizeBytes: png.byteLength,
        },
        visibility: "public",
        created: "2026-07-01T00:00:00.000Z",
        updated: "2026-07-01T00:00:00.000Z",
      },
    });
    const plugin = await registerPlugin(shell);
    return { shell, plugin, cookie: await createSessionCookie(shell), ref };
  }

  it("reads an image's title and alt text, and who wrote it", async () => {
    const { plugin, cookie } = await detailsShell();

    const response = await findRoute(
      plugin,
      "/studio/api/image-details",
    ).handler(apiRequest("/studio/api/image-details?id=harbor", { cookie }));

    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({
      id: "harbor",
      title: "Harbor",
      alt: "Fishing boats moored at dawn",
      altSource: "generated",
    });
  });

  it("names the entries an image is used in: as a cover or in a body", async () => {
    const { shell, plugin, cookie } = await detailsShell();
    const store = async (
      entityType: string,
      id: string,
      content: string,
    ): Promise<void> => {
      await shell.getEntityService().createEntity({
        entity: {
          id,
          entityType,
          content,
          metadata: {},
          visibility: "public",
          created: "2026-07-02T00:00:00.000Z",
          updated: "2026-07-02T00:00:00.000Z",
        },
      });
    };
    await store(
      "post",
      "harbor-essay",
      "---\ntitle: Harbor essay\ncoverImageId: harbor\n---\nAt dawn.",
    );
    await store(
      "note",
      "dawn-notes",
      "---\ntitle: Dawn notes\n---\n![Boats](entity://image/harbor)",
    );
    // Mentioning the word is not using the image.
    await store(
      "note",
      "harbor-word",
      "---\ntitle: Harbor word\n---\nThe harbor was quiet.",
    );

    const response = await findRoute(
      plugin,
      "/studio/api/image-details",
    ).handler(apiRequest("/studio/api/image-details?id=harbor", { cookie }));
    const { usedIn } = z
      .object({
        usedIn: z.array(
          z.object({ entityType: z.string(), id: z.string() }).loose(),
        ),
      })
      .parse(await response.json());

    expect(
      usedIn.map((entry) => `${entry.entityType}/${entry.id}`).sort(),
    ).toEqual(["note/dawn-notes", "post/harbor-essay"]);
  });

  it("saves a title and alt text as the owner's, keeping the bytes", async () => {
    const { shell, plugin, cookie, ref } = await detailsShell();
    const read = await findRoute(plugin, "/studio/api/image-details").handler(
      apiRequest("/studio/api/image-details?id=harbor", { cookie }),
    );
    const { version } = z
      .object({ version: z.string() })
      .parse(await read.json());

    const response = await findRoute(
      plugin,
      "/studio/api/image-details",
      "PUT",
    ).handler(
      apiRequest("/studio/api/image-details", {
        cookie,
        method: "PUT",
        body: {
          id: "harbor",
          title: "Our harbor",
          alt: "Our harbor, the morning we left",
          baseVersion: version,
        },
      }),
    );

    expect(response.status).toBe(200);
    const stored = await shell.getEntityService().getEntityRaw({
      entityType: "image",
      id: "harbor",
      visibilityScope: "restricted",
      source: true,
    });
    expect(stored?.content).toBe(ref);
    expect(stored?.metadata).toMatchObject({
      title: "Our harbor",
      alt: "Our harbor, the morning we left",
      altSource: "owner",
      mediaType: "image/png",
    });
  });

  it.each(["generated", undefined])(
    "leaves who wrote the alt text (%s) as it is when only the title changes",
    async (altSource) => {
      const { shell, plugin, cookie } = await detailsShell();
      const harbor = (): Promise<BaseEntity | null> =>
        shell.getEntityService().getEntityRaw({
          entityType: "image",
          id: "harbor",
          visibilityScope: "restricted",
          source: true,
        });
      const image = await harbor();
      if (!image) throw new Error("No image");
      const { altSource: _written, ...metadata } = image.metadata;
      await shell.getEntityService().updateEntity({
        entity: {
          ...image,
          metadata: { ...metadata, ...(altSource && { altSource }) },
        },
      });

      const response = await findRoute(
        plugin,
        "/studio/api/image-details",
        "PUT",
      ).handler(
        apiRequest("/studio/api/image-details", {
          cookie,
          method: "PUT",
          body: {
            id: "harbor",
            title: "Our harbor",
            alt: "Fishing boats moored at dawn",
          },
        }),
      );

      expect(response.status).toBe(200);
      const stored = await harbor();
      expect(stored?.metadata["title"]).toBe("Our harbor");
      expect(stored?.metadata["altSource"]).toBe(altSource);
    },
  );

  it("refuses the later of two saves of the same title and alt text", async () => {
    await expectLaterSaveRefused(await detailsShell(), {
      type: "image",
      id: "harbor",
      text: "alt",
    });
  });

  it("refuses a save made against an older version of the image", async () => {
    const { plugin, cookie } = await detailsShell();

    const response = await findRoute(
      plugin,
      "/studio/api/image-details",
      "PUT",
    ).handler(
      apiRequest("/studio/api/image-details", {
        cookie,
        method: "PUT",
        body: {
          id: "harbor",
          title: "Harbor",
          alt: "Boats",
          baseVersion: "stale",
        },
      }),
    );

    expect(response.status).toBe(409);
  });

  it("reports a save that another writer overtook before the write", async () => {
    const { shell, plugin, cookie } = await detailsShell();
    const service = shell.getEntityService();
    const read = (): ReturnType<typeof service.getEntityRaw> =>
      service.getEntityRaw({
        entityType: "image",
        id: "harbor",
        visibilityScope: "restricted",
        source: true,
      });
    const opened = await read();
    if (!opened) throw new Error("The image is missing");
    const { version } = z
      .object({ version: z.string() })
      .parse(
        await (
          await findRoute(plugin, "/studio/api/image-details").handler(
            apiRequest("/studio/api/image-details?id=harbor", { cookie }),
          )
        ).json(),
      );
    const update = service.updateEntity.bind(service);
    // Someone retitles the image between this save's check and its write.
    service.updateEntity = async (
      request,
    ): ReturnType<typeof service.updateEntity> => {
      await update({
        entity: {
          ...opened,
          metadata: { ...opened.metadata, title: "Theirs" },
        },
        options: { contentForm: "document" },
      });
      return update(request);
    };

    const response = await findRoute(
      plugin,
      "/studio/api/image-details",
      "PUT",
    ).handler(
      apiRequest("/studio/api/image-details", {
        cookie,
        method: "PUT",
        body: {
          id: "harbor",
          title: "Harbor",
          alt: "Boats",
          baseVersion: version,
        },
      }),
    );

    const current = await read();
    if (!current) throw new Error("The image is missing");
    expect(response.status).toBe(409);
    expect(current.metadata).toMatchObject({ title: "Theirs" });
    expect(await response.json()).toEqual({
      error:
        "This image changed since it was opened. Reload to review before saving again.",
      currentContentHash: current.contentHash,
    });
  });
});

describe("studio documents", () => {
  const pdf = Buffer.from("%PDF-1.4\n1 0 obj\n<<>>\nendobj\n%%EOF\n");

  const usePayloadSchema = z.object({
    usedIn: z.array(z.object({ entityType: z.string(), id: z.string() })),
  });

  async function documentShell(): Promise<{
    shell: MockShell;
    plugin: StudioPlugin;
    cookie: string;
    ref: string;
  }> {
    const shell = createEditorTestShell();
    shell.getEntityRegistry().registerEntityType(
      "document",
      baseEntitySchema,
      new TestAdapter({
        entityType: "document",
        frontmatterSchema: z.object({}),
        hasBody: false,
      }),
    );
    const { ref } = await shell.getEntityService().stageAsset(pdf);
    const store = async (
      id: string,
      updated: string,
      metadata: Record<string, unknown>,
      visibility: "public" | "private" = "public",
    ): Promise<void> => {
      await shell.getEntityService().createEntity({
        entity: {
          id,
          entityType: "document",
          content: ref,
          metadata: { mimeType: "application/pdf", ...metadata },
          visibility,
          created: updated,
          updated,
        },
      });
    };
    await store("field-report", "2026-07-01T00:00:00.000Z", {
      title: "Field report",
      filename: "field-report.pdf",
      pageCount: 12,
      sizeBytes: pdf.byteLength,
    });
    await store("harbor-deck-carousel", "2026-07-03T00:00:00.000Z", {
      filename: "harbor-deck.pdf",
      sourceEntityType: "post",
      sourceEntityId: "hello-world",
    });
    await seedPost(shell);
    const plugin = await registerPlugin(shell);
    return { shell, plugin, cookie: await createSessionCookie(shell), ref };
  }

  it("serves the Documents page from the Studio shell", async () => {
    const { plugin } = await documentShell();

    expect(findRoute(plugin, "/studio/documents").handler).toBe(
      findRoute(plugin, "/studio/images").handler,
    );
  });

  it("lists the brain's documents, newest first, with their format and facts", async () => {
    const { plugin, cookie } = await documentShell();

    const response = await findRoute(
      plugin,
      "/studio/api/document-library",
    ).handler(apiRequest("/studio/api/document-library?limit=10", { cookie }));

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      total: 2,
      documents: [
        {
          id: "harbor-deck-carousel",
          title: "harbor-deck.pdf",
          format: "PDF",
          updated: "2026-07-03T00:00:00.000Z",
        },
        {
          id: "field-report",
          title: "Field report",
          format: "PDF",
          pageCount: 12,
          sizeBytes: pdf.byteLength,
          updated: "2026-07-01T00:00:00.000Z",
        },
      ],
    });
  });

  it("requires an auth session to list documents", async () => {
    const { plugin } = await documentShell();

    const response = await findRoute(
      plugin,
      "/studio/api/document-library",
    ).handler(apiRequest("/studio/api/document-library"));

    expect(response.status).toBe(401);
  });

  it("streams a document's file to view in the browser", async () => {
    const { plugin, cookie } = await documentShell();

    const response = await findRoute(plugin, "/studio/api/document").handler(
      apiRequest("/studio/api/document?id=field-report", { cookie }),
    );

    expect(response.status).toBe(200);
    expect(response.headers.get("Content-Type")).toBe("application/pdf");
    expect(response.headers.get("Content-Disposition")).toStartWith(
      'inline; filename="field-report.pdf"',
    );
    expect(response.headers.get("Cache-Control")).toBe("no-store");
    expect(Buffer.from(await response.arrayBuffer())).toEqual(pdf);
  });

  it("serves a document as a download under its filename", async () => {
    const { plugin, cookie } = await documentShell();

    const response = await findRoute(plugin, "/studio/api/document").handler(
      apiRequest("/studio/api/document?id=field-report&download=1", {
        cookie,
      }),
    );

    expect(response.status).toBe(200);
    expect(response.headers.get("Content-Disposition")).toStartWith(
      'attachment; filename="field-report.pdf"',
    );
  });

  it("answers 404 for a document that is not there", async () => {
    const { plugin, cookie } = await documentShell();

    const response = await findRoute(plugin, "/studio/api/document").handler(
      apiRequest("/studio/api/document?id=missing", { cookie }),
    );

    expect(response.status).toBe(404);
  });

  it("reads a document's title, facts and version", async () => {
    const { plugin, cookie } = await documentShell();

    const response = await findRoute(
      plugin,
      "/studio/api/document-details",
    ).handler(
      apiRequest("/studio/api/document-details?id=field-report", { cookie }),
    );

    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({
      id: "field-report",
      title: "Field report",
      format: "PDF",
      filename: "field-report.pdf",
      pageCount: 12,
      sizeBytes: pdf.byteLength,
      updated: "2026-07-01T00:00:00.000Z",
      contentHash: expect.any(String),
      usedIn: [],
    });
  });

  it("says an uploaded document is not read yet, and a rendered one is not read", async () => {
    const { plugin, cookie } = await documentShell();
    const details = async (id: string): Promise<unknown> =>
      (
        await findRoute(plugin, "/studio/api/document-details").handler(
          apiRequest(`/studio/api/document-details?id=${id}`, { cookie }),
        )
      ).json();

    expect(await details("field-report")).toMatchObject({
      reading: { status: "waiting" },
    });
    expect(await details("harbor-deck-carousel")).not.toHaveProperty("reading");
  });

  it("says how far a document's text was read", async () => {
    const { shell, plugin, cookie } = await documentShell();
    shell.getEntityService().fileTextOf =
      async (): Promise<EntityReadText> => ({
        status: "read",
        text: "Soundings",
        unit: "page",
        read: 200,
        total: 340,
      });

    const response = await findRoute(
      plugin,
      "/studio/api/document-details",
    ).handler(
      apiRequest("/studio/api/document-details?id=field-report", { cookie }),
    );

    expect(await response.json()).toMatchObject({
      reading: { status: "read", read: 200, total: 340, unit: "page" },
    });
  });

  it("names the posts that attach a document", async () => {
    const { shell, plugin, cookie } = await documentShell();
    const write = async (
      id: string,
      frontmatter: string,
      body: string,
    ): Promise<void> => {
      await shell.getEntityService().createEntity({
        entity: {
          id,
          entityType: "post",
          content: `---\ntitle: ${id}\n${frontmatter}---\n\n${body}\n`,
          metadata: { title: id },
          visibility: "public",
          created: "2026-07-01T00:00:00.000Z",
          updated: "2026-07-01T00:00:00.000Z",
        },
      });
    };
    await write("launch-post", "documentIds:\n  - field-report\n", "Launch.");
    // A mention in prose is not an attachment.
    await write("aside", "", "See field-report for the numbers.");

    const response = await findRoute(
      plugin,
      "/studio/api/document-details",
    ).handler(
      apiRequest("/studio/api/document-details?id=field-report", { cookie }),
    );
    const { usedIn } = usePayloadSchema.parse(await response.json());

    expect(usedIn.map((use) => `${use.entityType}/${use.id}`)).toEqual([
      "post/launch-post",
    ]);
  });

  it("names the entry a rendered document was made from", async () => {
    const { plugin, cookie } = await documentShell();

    const response = await findRoute(
      plugin,
      "/studio/api/document-details",
    ).handler(
      apiRequest("/studio/api/document-details?id=harbor-deck-carousel", {
        cookie,
      }),
    );

    expect(await response.json()).toMatchObject({
      madeFrom: { entityType: "post", id: "hello-world", title: "Hello World" },
    });
  });

  describe("an EPUB", () => {
    async function epubShell(): Promise<{
      plugin: StudioPlugin;
      cookie: string;
      epub: Buffer;
    }> {
      const { shell, plugin, cookie } = await documentShell();
      const epub = Buffer.from(Uint8Array.from(testEpub({ chapters: 3 })));
      const { ref } = await shell.getEntityService().stageAsset(epub);
      await shell.getEntityService().createEntity({
        entity: {
          id: "harbor",
          entityType: "document",
          content: ref,
          metadata: {
            mimeType: "application/epub+zip",
            filename: "harbor.epub",
            title: "Harbor and Tide",
            sectionCount: 3,
            sizeBytes: epub.byteLength,
          },
          visibility: "public",
          created: "2026-07-05T00:00:00.000Z",
          updated: "2026-07-05T00:00:00.000Z",
        },
      });
      return { plugin, cookie, epub };
    }

    it("is listed with its format and the sections of its spine", async () => {
      const { plugin, cookie, epub } = await epubShell();

      const response = await findRoute(
        plugin,
        "/studio/api/document-library",
      ).handler(apiRequest("/studio/api/document-library?limit=1", { cookie }));

      expect(await response.json()).toMatchObject({
        total: 3,
        documents: [
          {
            id: "harbor",
            title: "Harbor and Tide",
            format: "EPUB",
            sectionCount: 3,
            sizeBytes: epub.byteLength,
          },
        ],
      });
    });

    it("opens with its table of contents", async () => {
      const { plugin, cookie } = await epubShell();

      const response = await findRoute(
        plugin,
        "/studio/api/document-details",
      ).handler(
        apiRequest("/studio/api/document-details?id=harbor", { cookie }),
      );

      expect(await response.json()).toMatchObject({
        format: "EPUB",
        filename: "harbor.epub",
        contents: [
          { title: "Part One", depth: 0 },
          { title: "Leaving & arriving", depth: 1 },
          { title: "The long watch", depth: 1 },
          { title: "Afterword", depth: 0 },
        ],
      });
    });

    it("downloads under its own media type and name", async () => {
      const { plugin, cookie, epub } = await epubShell();

      const response = await findRoute(plugin, "/studio/api/document").handler(
        apiRequest("/studio/api/document?id=harbor&download=1", { cookie }),
      );

      expect(response.headers.get("Content-Type")).toBe("application/epub+zip");
      expect(response.headers.get("Content-Disposition")).toStartWith(
        'attachment; filename="harbor.epub"',
      );
      expect(Buffer.from(await response.arrayBuffer()).equals(epub)).toBe(true);
    });

    it("gives a PDF no table of contents", async () => {
      const { plugin, cookie } = await epubShell();

      const response = await findRoute(
        plugin,
        "/studio/api/document-details",
      ).handler(
        apiRequest("/studio/api/document-details?id=field-report", { cookie }),
      );

      expect(await response.json()).not.toHaveProperty("contents");
    });
  });

  it("saves a document's title, keeping the file and its facts", async () => {
    const { shell, plugin, cookie, ref } = await documentShell();
    const read = await findRoute(
      plugin,
      "/studio/api/document-details",
    ).handler(
      apiRequest("/studio/api/document-details?id=field-report", { cookie }),
    );
    const { version } = z
      .object({ version: z.string() })
      .parse(await read.json());

    const response = await findRoute(
      plugin,
      "/studio/api/document-details",
      "PUT",
    ).handler(
      apiRequest("/studio/api/document-details", {
        cookie,
        method: "PUT",
        body: {
          id: "field-report",
          title: "Field report, spring",
          baseVersion: version,
        },
      }),
    );

    expect(response.status).toBe(200);
    const stored = await shell.getEntityService().getEntityRaw({
      entityType: "document",
      id: "field-report",
      visibilityScope: "restricted",
      source: true,
    });
    expect(stored?.content).toBe(ref);
    expect(stored?.metadata).toMatchObject({
      title: "Field report, spring",
      filename: "field-report.pdf",
      pageCount: 12,
      mimeType: "application/pdf",
    });
  });

  it("refuses the later of two saves of the same title and description", async () => {
    await expectLaterSaveRefused(await documentShell(), {
      type: "document",
      id: "field-report",
      text: "description",
    });
  });

  it("lists and reads a document's description, and who wrote it", async () => {
    const { shell, plugin, cookie } = await documentShell();
    const stored = await shell.getEntityService().getEntityRaw({
      entityType: "document",
      id: "field-report",
      visibilityScope: "restricted",
    });
    if (!stored) throw new Error("No field report");
    await shell.getEntityService().updateEntity({
      entity: {
        ...stored,
        metadata: {
          ...stored.metadata,
          description: "Spring readings of the harbor sensors.",
          descriptionSource: "generated",
        },
      },
    });

    const library = await (
      await findRoute(plugin, "/studio/api/document-library").handler(
        apiRequest("/studio/api/document-library", { cookie }),
      )
    ).json();
    const details = await (
      await findRoute(plugin, "/studio/api/document-details").handler(
        apiRequest("/studio/api/document-details?id=field-report", { cookie }),
      )
    ).json();

    expect(library).toMatchObject({
      documents: expect.arrayContaining([
        expect.objectContaining({
          id: "field-report",
          description: "Spring readings of the harbor sensors.",
        }),
      ]),
    });
    expect(details).toMatchObject({
      description: "Spring readings of the harbor sensors.",
      descriptionSource: "generated",
    });
  });

  it("makes a description a person changed theirs, and leaves one they kept", async () => {
    const { shell, plugin, cookie } = await documentShell();
    const save = async (body: Record<string, unknown>): Promise<void> => {
      const read = await findRoute(
        plugin,
        "/studio/api/document-details",
      ).handler(
        apiRequest("/studio/api/document-details?id=field-report", { cookie }),
      );
      const { contentHash } = z
        .object({ contentHash: z.string() })
        .parse(await read.json());
      const response = await findRoute(
        plugin,
        "/studio/api/document-details",
        "PUT",
      ).handler(
        apiRequest("/studio/api/document-details", {
          cookie,
          method: "PUT",
          body: { id: "field-report", baseContentHash: contentHash, ...body },
        }),
      );
      expect(response.status).toBe(200);
    };
    const metadata = async (): Promise<Record<string, unknown> | undefined> =>
      (
        await shell.getEntityService().getEntityRaw({
          entityType: "document",
          id: "field-report",
          visibilityScope: "restricted",
        })
      )?.metadata;

    // A title save with the description as it was leaves it unclaimed.
    await save({ title: "Field report", description: "" });
    expect(await metadata()).not.toHaveProperty("descriptionSource");

    await save({ title: "Field report", description: "Our sensor readings" });
    expect(await metadata()).toMatchObject({
      description: "Our sensor readings",
      descriptionSource: "owner",
    });
  });

  it("refuses a save made against an older version of the document", async () => {
    const { plugin, cookie } = await documentShell();

    const response = await findRoute(
      plugin,
      "/studio/api/document-details",
      "PUT",
    ).handler(
      apiRequest("/studio/api/document-details", {
        cookie,
        method: "PUT",
        body: { id: "field-report", title: "Other", baseVersion: "stale" },
      }),
    );

    expect(response.status).toBe(409);
  });
});

describe("studio upload limits", () => {
  const MB = 1024 * 1024;
  const fileOf = (bytes: number, type: string, name: string): File =>
    new File([new Uint8Array(bytes)], name, { type });

  async function limitShell(): Promise<{
    plugin: StudioPlugin;
    cookie: string;
    stored: string[];
  }> {
    const shell = createEditorTestShell();
    const cookie = await createSessionCookie(shell);
    const stored: string[] = [];
    const handler =
      (entityType: string) =>
      async (): Promise<{
        success: true;
        data: { entityId: string; status: "created" };
      }> => {
        stored.push(entityType);
        return { success: true, data: { entityId: "new", status: "created" } };
      };
    shell.getEntityRegistry().registerUploadSaveHandler({
      entityType: "image",
      mediaTypes: ["image/*"],
      handler: handler("image"),
    });
    shell.getEntityRegistry().registerUploadSaveHandler({
      entityType: "document",
      mediaTypes: ["application/pdf"],
      maxBytes: 25 * MB,
      handler: handler("document"),
    });
    return { plugin: await registerPlugin(shell), cookie, stored };
  }

  const upload = async (
    plugin: StudioPlugin,
    cookie: string,
    file: File,
  ): Promise<Response> =>
    findRoute(plugin, "/studio/api/upload", "POST").handler(
      uploadRequest({ cookie, file }),
    );

  it("takes a file up to its type's own limit", async () => {
    const { plugin, cookie, stored } = await limitShell();

    const response = await upload(
      plugin,
      cookie,
      fileOf(12 * MB, "application/pdf", "report.pdf"),
    );

    expect(response.status).toBe(201);
    expect(stored).toEqual(["document"]);
  });

  it("asks the host for room for files and whole entries, and nothing else", async () => {
    const { plugin } = await limitShell();

    expect(
      plugin
        .getWebRoutes()
        .flatMap(({ method, path, maxBodyBytes }) =>
          maxBodyBytes ? [[method, path, maxBodyBytes]] : [],
        ),
    ).toEqual([
      ["POST", "/studio/api/room-files", 24 * MB + 64 * 1024],
      ["POST", "/studio/api/form-trial", 32 * MB],
      ["POST", "/studio/api/form-file", 32 * MB],
      ["PUT", "/studio/api/entities", 32 * MB],
      ["PUT", "/studio/api/translations", 32 * MB],
      ["POST", "/studio/api/entities", 32 * MB],
      ["POST", "/studio/api/upload", 25 * MB + 64 * 1024],
    ]);
  });

  it("refuses a file over its type's limit with 413 and the limit", async () => {
    const { plugin, cookie, stored } = await limitShell();

    const response = await upload(
      plugin,
      cookie,
      fileOf(12 * MB, "image/png", "photo.png"),
    );

    expect(response.status).toBe(413);
    expect(await response.json()).toEqual({
      error: "This file is too large: the limit is 10 MB.",
    });
    expect(stored).toEqual([]);
  });

  it("refuses a request over the largest limit before reading it", async () => {
    const { plugin, cookie, stored } = await limitShell();
    const request = uploadRequest({
      cookie,
      file: fileOf(1, "application/pdf", "report.pdf"),
    });
    request.headers.set("Content-Length", String(40 * MB));

    const response = await findRoute(
      plugin,
      "/studio/api/upload",
      "POST",
    ).handler(request);

    expect(response.status).toBe(413);
    expect(await response.json()).toEqual({
      error: "This file is too large: the limit is 25 MB.",
    });
    expect(stored).toEqual([]);
  });

  it("says what is accepted when no type takes the file", async () => {
    const { plugin, cookie } = await limitShell();

    const response = await upload(
      plugin,
      cookie,
      fileOf(8, "application/zip", "bundle.zip"),
    );

    expect(response.status).toBe(415);
  });
});
