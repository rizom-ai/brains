import { describe, expect, it } from "bun:test";
import { baseEntitySchema } from "@brains/plugins";
import { z } from "@brains/utils/zod";
import {
  entityIdPayloadSchema,
  entityPayloadSchema,
  TestAdapter,
  createEditorTestShell,
  versionOf,
  seedPost,
  createSessionCookie,
  registerPlugin,
  findRoute,
  apiRequest,
} from "./editor-api-fixture";

const skippedPayloadSchema = z.object({ skipped: z.boolean() });
describe("studio editor writes and preconditions", () => {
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

  it("saves an entry around a field its file says another way, as written", async () => {
    const shell = createEditorTestShell();
    const cookie = await createSessionCookie(shell);
    await shell.getEntityService().createEntity({
      entity: {
        id: "plan",
        entityType: "post",
        content: "---\ntitle: Plan\npublished: soon\n---\nFirst.\n",
        metadata: { title: "Plan" },
        visibility: "public",
        created: "2026-07-01T00:00:00.000Z",
        updated: "2026-07-01T00:00:00.000Z",
      },
    });
    const plugin = await registerPlugin(shell);
    const save = async (published: string): Promise<Response> =>
      findRoute(plugin, "/studio/api/entities", "PUT").handler(
        apiRequest("/studio/api/entities", {
          cookie,
          method: "PUT",
          body: {
            entityType: "post",
            id: "plan",
            baseContentHash: await versionOf(shell, "post", "plan"),
            frontmatter: { title: "New plan", published },
            body: "Second.",
          },
        }),
      );

    expect((await save("soon")).status).toBe(200);
    const stored = await shell.getEntityService().getEntity({
      entityType: "post",
      id: "plan",
      visibilityScope: "restricted",
    });
    expect(stored?.content).toContain("title: New plan");
    expect(stored?.content).toContain("published: soon");
    expect(stored?.content).toContain("Second.");

    // A value the person sets is still held to what the field accepts.
    expect((await save("later")).status).toBe(400);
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
