import { describe, expect, it } from "bun:test";
import { z } from "@brains/utils/zod";
import {
  entityPayloadSchema,
  createEditorTestShell,
  versionOf,
  createSessionCookie,
  registerPlugin,
  findRoute,
  apiRequest,
} from "./editor-api-fixture";

describe("studio editor source and visibility", () => {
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
});
