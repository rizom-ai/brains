import {
  consoleJumpDestinationsContract,
  directorySyncStatusContract,
} from "@brains/contracts";
import { describe, expect, it } from "bun:test";
import { authServiceOf } from "@brains/auth-service";
import type { WebRouteDefinition } from "@brains/plugins";
import { baseEntitySchema } from "@brains/plugins";
import { z } from "@brains/utils/zod";
import { studioPlugin } from "./studio-plugins";
import {
  postFrontmatterSchema,
  TestAdapter,
  createEditorTestShell,
  versionOf,
  seedPost,
  createSessionCookie,
  registerPlugin,
  findRoute,
  apiRequest,
} from "./editor-api-fixture";

const adminVisibilityField = {
  name: "visibility",
  label: "Visibility",
  widget: "select",
  required: true,
  default: "public",
  options: ["public", "shared", "restricted"],
};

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

describe("studio editor discovery and access", () => {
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
