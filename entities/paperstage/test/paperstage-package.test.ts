import { describe, expect, it } from "bun:test";
import { PNG } from "pngjs";
import { renderToStaticMarkup } from "react-dom/server";
import { PaperstageDetail } from "@brains/paperstage-format";
import { createTestEntity } from "@brains/entity-service/test";
import {
  generateMarkdownWithFrontmatter,
  instantiatePluginPackageDefinition,
  type BaseEntity,
} from "@brains/plugins";
import {
  createPluginHarness,
  isDeclaredEntityType,
  type DeclaredEntityTypePlugin,
} from "@brains/plugins/test";
import {
  BODY_OPENING_BLOCK_CASES,
  createMockProgressReporter,
  createSilentLogger,
} from "@brains/test-utils";
import { z } from "@brains/utils/zod";
import paperstagePackage, {
  paperstagePiecePackage,
  paperstageSetPackage,
} from "../src";
import { paperstageMarkdown } from "../src/lib/paperstage-markdown";

function paperstagePlugin(): DeclaredEntityTypePlugin {
  const [plugin] = instantiatePluginPackageDefinition(
    paperstagePackage,
    {},
    { name: "@brains/paperstage", version: "0.0.0-test" },
    { pluginId: "paperstage" },
  );
  if (!isDeclaredEntityType(plugin)) {
    throw new Error("The paperstage package installs no entity plugin");
  }
  return plugin;
}

async function installed(): Promise<ReturnType<typeof createPluginHarness>> {
  const harness = createPluginHarness({
    logger: createSilentLogger("paperstage"),
  });
  await harness.installPlugin(paperstagePlugin());
  return harness;
}

function storedPaperstage(
  id: string,
  frontmatter: Record<string, string>,
  body: string,
): BaseEntity {
  return createTestEntity("paperstage", {
    id,
    content: generateMarkdownWithFrontmatter(body, frontmatter),
    metadata: frontmatter,
  });
}

describe("the paperstage package", () => {
  it("registers the paperstage type with its list and full-screen detail templates", async () => {
    const harness = await installed();
    const adapter = harness.getEntityRegistry().getAdapter("paperstage");
    expect(adapter.supportsCoverImage).toBe(true);

    const templates = new Map(
      [...harness.getTemplates()].filter(([name]) =>
        name.startsWith("paperstage:"),
      ),
    );
    expect([...templates.keys()].sort()).toEqual([
      "paperstage:generation",
      "paperstage:og-image",
      "paperstage:paperstage-detail",
      "paperstage:paperstage-home",
      "paperstage:paperstage-list",
    ]);
    expect(
      harness
        .getMockShell()
        .getAttachmentRegistry()
        .hasProvider("paperstage", "og-image"),
    ).toBe(true);
    // It is generated and converted through system_generate and system_create.
    const registry = harness.getEntityRegistry();
    expect(registry.getAdapter("paperstage").buildStub).toBeDefined();
    expect(
      harness.getMockShell().getJobQueueService().getRegisteredTypes(),
    ).toContain("paperstage:generation");
    const detail = templates.get("paperstage:paperstage-detail");
    expect(detail?.dataSourceId).toBe("paperstage:entities");
    expect(detail?.layout?.fullscreen).toBe(true);
    expect(detail?.runtimeScripts).toEqual([
      { src: "/scripts/paperstage.js", defer: true },
      { src: "/scripts/paperstage-flat.js", defer: true },
      // Counts a play and each save, in counts only.
      { src: "/scripts/paperstage-use.js", defer: true },
    ]);
    expect(detail?.staticAssets?.["/scripts/paperstage-use.js"]).toContain(
      "/paperstage/events",
    );
    expect(detail?.staticAssets?.["/scripts/paperstage-flat.js"]).toContain(
      "inkFlat",
    );
    expect(detail?.staticAssets?.["/scripts/paperstage.js"]).toContain(
      "class Paperstage",
    );
    // Each stage's typefaces, served by the site and not a font host.
    expect(detail?.staticAssets?.["/fonts/stage-riso.css"]).toContain(
      'src: url("/fonts/bricolage-grotesque.woff2")',
    );
    expect([...harness.getDataSources().keys()]).toContain(
      "paperstage:entities",
    );
  });

  it("leads with featured examples without changing publication order within each group", async () => {
    const harness = await installed();
    const shell = harness.getMockShell();
    shell.addEntities([
      ...[
        ["recent", "2026-12-13", false],
        ["lesson", "2026-12-09", true],
        ["pitch", "2026-12-08", true],
        ["older", "2026-12-01", false],
      ].map(([id, date, featured]) => ({
        ...storedPaperstage(
          String(id),
          {
            title: String(id),
            slug: String(id),
            status: "published",
            publishedAt: String(date),
          },
          `# ${id}\n`,
        ),
        metadata: {
          title: String(id),
          slug: String(id),
          status: "published",
          publishedAt: String(date),
          ...(featured === true && { featured: true }),
        },
      })),
    ]);
    const source = harness.getDataSources().get("paperstage:entities");
    if (!source?.fetch) throw new Error("No paperstage data source");
    const list = await source.fetch(
      { entityType: "paperstage" },
      z.object({ paperstage: z.array(z.object({ id: z.string() })) }),
      { entityService: shell.getEntityService() },
    );
    expect(list.paperstage.map((item) => item.id)).toEqual([
      "lesson",
      "pitch",
      "recent",
      "older",
    ]);
  });

  it("leaves the home page's paperstage out of the gallery, which would show it twice", async () => {
    const harness = await installed();
    const shell = harness.getMockShell();
    const at = (id: string, home: boolean): BaseEntity => {
      const stored = storedPaperstage(
        id,
        { title: id, slug: id, status: "published" },
        `# ${id}\n`,
      );
      return home
        ? { ...stored, metadata: { ...stored.metadata, home: true } }
        : stored;
    };
    shell.addEntities([at("intro", true), at("lesson", false)]);
    const source = harness.getDataSources().get("paperstage:entities");
    if (!source?.fetch) throw new Error("No paperstage data source");
    const list = await source.fetch(
      { entityType: "paperstage" },
      z.object({ paperstage: z.array(z.object({ id: z.string() })) }),
      { entityService: shell.getEntityService() },
    );
    expect(list.paperstage.map((item) => item.id)).toEqual(["lesson"]);
  });

  it("lists paperstage by their frontmatter and parses one for its page", async () => {
    const harness = await installed();
    const shell = harness.getMockShell();
    shell.addEntities([
      storedPaperstage(
        "how-a-brain-works",
        {
          title: "How a brain works",
          slug: "how-a-brain-works",
          status: "published",
        },
        "# How a brain works\n\n## Files\n\nPlain text.\n\n### Underneath\n\nMarkdown.\n",
      ),
    ]);
    const source = harness.getDataSources().get("paperstage:entities");
    if (!source?.fetch) throw new Error("No paperstage data source");
    const context = { entityService: shell.getEntityService() };

    const list = await source.fetch(
      { entityType: "paperstage" },
      z.object({ paperstage: z.array(z.record(z.string(), z.unknown())) }),
      context,
    );
    expect(list.paperstage).toHaveLength(1);
    expect(list.paperstage[0]).toMatchObject({
      id: "how-a-brain-works",
      entityType: "paperstage",
      metadata: {
        title: "How a brain works",
        slug: "how-a-brain-works",
        description: null,
      },
    });

    const page = await source.fetch(
      { entityType: "paperstage", query: { id: "how-a-brain-works" } },
      z.object({
        title: z.string(),
        model: z.object({
          screens: z.array(z.object({ id: z.string() })),
          path: z.array(z.unknown()),
        }),
        entry: z.looseObject({}),
        embed: z.unknown(),
      }),
      context,
    );
    expect(page.title).toBe("How a brain works");
    // Published: other sites may embed it, by its slug.
    expect(page.embed).toEqual({
      frame: "/embed/how-a-brain-works",
      source: "/embed/how-a-brain-works.md",
    });
    // The entry the site builder gives the list's address, which the page
    // offers as a way out.
    expect(page.entry).toEqual({
      id: "how-a-brain-works",
      entityType: "paperstage",
      content: "",
      metadata: { slug: "how-a-brain-works" },
    });
    expect(page.model.screens.map((s) => s.id)).toEqual(["curtain", "files"]);
  });
});

describe("the paperstage page's cut-outs", () => {
  it("names an actor's image for the site build to serve, and leaves out one it cannot see", async () => {
    const harness = await installed();
    const shell = harness.getMockShell();
    const entityService = shell.getEntityService();
    const svg = Buffer.from("<svg xmlns='http://www.w3.org/2000/svg'/>");
    const asset = await entityService.stageAsset(svg);
    const now = new Date().toISOString();
    shell.addEntities([
      storedPaperstage(
        "cutouts",
        { title: "Cut-outs", slug: "cutouts", status: "published" },
        '## Foot\n\n<!-- .actor: src="foot-cutout" enter="stomp" -->\n<!-- .actor: src="missing-cutout" -->\n<!-- .actor: src="/images/hand.png" -->\n',
      ),
      {
        id: "foot-cutout",
        entityType: "image",
        content: asset.ref,
        visibility: "public",
        metadata: {
          title: "Foot",
          format: "svg",
          mediaType: "image/svg+xml",
          width: 300,
          height: 360,
        },
        created: now,
        updated: now,
        contentHash: "foot-cutout-hash",
      },
    ]);
    const source = harness.getDataSources().get("paperstage:entities");
    if (!source?.fetch) throw new Error("No paperstage data source");

    const page = await source.fetch(
      { entityType: "paperstage", query: { id: "cutouts" } },
      z.object({ images: z.record(z.string(), z.string()) }),
      { entityService },
    );
    // The site build serves it as a file, so no picture is inlined.
    expect(page.images).toEqual({
      "foot-cutout": "entity://image/foot-cutout",
    });
  });
});

describe("the paperstage page's pieces from a set", () => {
  it("names every picture for the site build to serve, in a published set or not", async () => {
    const harness = await installed();
    const [setPlugin] = instantiatePluginPackageDefinition(
      paperstageSetPackage,
      {},
      { name: "@brains/paperstage", version: "0.0.0-test" },
      { pluginId: "paperstage-set" },
    );
    if (!setPlugin) throw new Error("No set plugin");
    await harness.installPlugin(setPlugin);
    const shell = harness.getMockShell();
    const entityService = shell.getEntityService();
    const png = Buffer.from("png-bytes");
    const now = new Date().toISOString();
    const image = async (id: string): Promise<BaseEntity> => ({
      id,
      entityType: "image",
      content: (await entityService.stageAsset(png)).ref,
      visibility: "public",
      metadata: { title: id, format: "png", mediaType: "image/png" },
      created: now,
      updated: now,
      contentHash: `${id}-hash`,
    });
    const set = (id: string, status: string, piece: string): BaseEntity =>
      createTestEntity("paperstage-set", {
        id,
        content: `![A piece](entity://image/${piece})\n`,
        metadata: { title: id, status, stages: [] },
      });
    shell.addEntities([
      storedPaperstage(
        "with-sets",
        {
          title: "With sets",
          slug: "with-sets",
          status: "published",
          paper: "kraft",
        },
        '## One\n\n<!-- .actor: src="in-draft" -->\n<!-- .actor: src="in-published" -->\n',
      ),
      await image("in-published"),
      await image("in-draft"),
      set("shown", "published", "in-published"),
      set("unready", "draft", "in-draft"),
    ]);
    const source = harness.getDataSources().get("paperstage:entities");
    if (!source?.fetch) throw new Error("No paperstage data source");
    const page = await source.fetch(
      { entityType: "paperstage", query: { id: "with-sets" } },
      z.object({
        images: z.record(z.string(), z.string()),
        paper: z.string().nullable(),
      }),
      { entityService },
    );
    expect(page.paper).toBe("kraft");
    expect(page.images).toEqual({
      "in-published": "entity://image/in-published",
      "in-draft": "entity://image/in-draft",
    });
  });
});

describe("the paperstage page's drawn pieces", () => {
  it("names a piece drawn for it by the file the intake plugin serves, and drops one never drawn", async () => {
    const harness = await installed();
    const [piecePlugin] = instantiatePluginPackageDefinition(
      paperstagePiecePackage,
      {},
      { name: "@brains/paperstage", version: "0.0.0-test" },
      { pluginId: "paperstage-piece" },
    );
    if (!piecePlugin) throw new Error("No piece plugin");
    await harness.installPlugin(piecePlugin);
    const shell = harness.getMockShell();
    const entityService = shell.getEntityService();
    const now = new Date().toISOString();
    shell.addEntities([
      storedPaperstage(
        "drawn",
        { title: "Drawn", slug: "drawn", status: "published" },
        '## One\n\n<!-- .actor: src="drawn-a1b2c3d4e5f6a1b2c3d4" -->\n<!-- .actor: src="drawn-ffffffffffffffffffff" -->\n',
      ),
      {
        id: "drawn-a1b2c3d4e5f6a1b2c3d4",
        entityType: "paperstage-piece",
        content: (await entityService.stageAsset(Buffer.from("webp"))).ref,
        visibility: "public",
        metadata: {
          prompt: "a boat",
          stage: "paper",
          mediaType: "image/webp",
          format: "webp",
          width: 10,
          height: 10,
        },
        created: now,
        updated: now,
        contentHash: "drawn-hash",
      },
    ]);
    const source = harness.getDataSources().get("paperstage:entities");
    if (!source?.fetch) throw new Error("No paperstage data source");
    const page = await source.fetch(
      { entityType: "paperstage", query: { id: "drawn" } },
      z.object({ images: z.record(z.string(), z.string()) }),
      { entityService },
    );
    expect(page.images).toEqual({
      "drawn-a1b2c3d4e5f6a1b2c3d4":
        "/paperstage/drawn/drawn-a1b2c3d4e5f6a1b2c3d4.webp",
    });
  });
});

describe("a one-ink paperstage's pictures", () => {
  it("names its pictures in its ink, as the intake plugin serves them, so none is inlined", async () => {
    const harness = await installed();
    const [piecePlugin] = instantiatePluginPackageDefinition(
      paperstagePiecePackage,
      {},
      { name: "@brains/paperstage", version: "0.0.0-test" },
      { pluginId: "paperstage-piece" },
    );
    if (!piecePlugin) throw new Error("No piece plugin");
    await harness.installPlugin(piecePlugin);
    const shell = harness.getMockShell();
    const entityService = shell.getEntityService();
    const red = new PNG({ width: 2, height: 2 });
    red.data.fill(255);
    red.data.set([220, 30, 30, 255], 0);
    const now = new Date().toISOString();
    shell.addEntities([
      storedPaperstage(
        "noir",
        { title: "Noir", slug: "noir", status: "published", stage: "noir" },
        '## One\n\n<!-- .actor: src="drawn-a1b2c3d4e5f6a1b2c3d4" -->\n<!-- .actor: src="red" -->\n',
      ),
      {
        id: "drawn-a1b2c3d4e5f6a1b2c3d4",
        entityType: "paperstage-piece",
        content: (await entityService.stageAsset(Buffer.from("webp"))).ref,
        visibility: "public",
        metadata: {
          mediaType: "image/webp",
          format: "webp",
          width: 10,
          height: 10,
        },
        created: now,
        updated: now,
        contentHash: "drawn-hash",
      },
      {
        id: "red",
        entityType: "image",
        content: (await entityService.stageAsset(PNG.sync.write(red))).ref,
        visibility: "public",
        metadata: { title: "red", format: "png", mediaType: "image/png" },
        created: now,
        updated: now,
        contentHash: "red-hash",
      },
    ]);
    const source = harness.getDataSources().get("paperstage:entities");
    if (!source?.fetch) throw new Error("No paperstage data source");
    const page = await source.fetch(
      { entityType: "paperstage", query: { id: "noir" } },
      z.object({
        images: z.record(z.string(), z.string()),
        inked: z.boolean(),
      }),
      { entityService },
    );
    expect(page.inked).toBe(true);
    expect(page.images["drawn-a1b2c3d4e5f6a1b2c3d4"]).toBe(
      "/paperstage/inked/noir/drawn-a1b2c3d4e5f6a1b2c3d4.webp",
    );
    expect(page.images["red"]).toBe("/paperstage/inked/noir/red.webp");
  });
});

describe("the paperstage document", () => {
  it("takes a missing title and slug from the first heading", () => {
    const decoded = paperstageMarkdown.decode({
      content: "# The Fourth, _in layers_\n\n## One\n",
      frontmatter: {},
    });
    expect(decoded.metadata).toEqual({
      title: "The Fourth, in layers",
      slug: "the-fourth-in-layers",
    });
  });

  it("falls back to the first screen, then to Untitled", () => {
    expect(
      paperstageMarkdown.decode({
        content: "## Only a screen\n",
        frontmatter: {},
      }).metadata,
    ).toMatchObject({ title: "Only a screen", slug: "only-a-screen" });
    expect(
      paperstageMarkdown.decode({ content: "text", frontmatter: {} }).metadata,
    ).toMatchObject({ title: "Untitled", slug: "untitled" });
  });

  it("keeps stated fields, drops unknown status, and writes them back", () => {
    const decoded = paperstageMarkdown.decode({
      content: "body",
      frontmatter: {
        title: "Pitch",
        slug: "pitch",
        status: "someday",
        event: "Antler Tokyo",
        publishedAt: new Date("2026-09-01T00:00:00.000Z"),
      },
    });
    expect(decoded.metadata).toEqual({
      title: "Pitch",
      slug: "pitch",
      event: "Antler Tokyo",
      publishedAt: "2026-09-01T00:00:00.000Z",
    });
    expect(
      paperstageMarkdown.encode?.({
        content: "body",
        metadata: {
          title: "Pitch",
          slug: "pitch",
          status: "draft",
          event: "Antler Tokyo",
        },
      }),
    ).toEqual({
      content: "body",
      frontmatter: {
        title: "Pitch",
        slug: "pitch",
        status: "draft",
        event: "Antler Tokyo",
      },
    });
  });

  it("has an end only while it is a draft: published, it stays", () => {
    const expiresAt = "2026-12-31T00:00:00.000Z";
    const stated = { title: "Pitch", slug: "pitch", expiresAt };
    const decoded = (status: string): string | undefined =>
      paperstageMarkdown.decode({
        content: "body",
        frontmatter: { ...stated, status },
      }).metadata.expiresAt;
    expect(decoded("draft")).toBe(expiresAt);
    expect(decoded("published")).toBeUndefined();
    const written = (status: "draft" | "published"): unknown =>
      paperstageMarkdown.encode?.({
        content: "body",
        metadata: { ...stated, status },
      }).frontmatter["expiresAt"];
    expect(written("draft")).toBe(expiresAt);
    expect(written("published")).toBeUndefined();
  });

  it("reads any well-formed stage and paper, and drops malformed ones", () => {
    expect(
      paperstageMarkdown.decode({
        content: "# T",
        frontmatter: { stage: "night", paper: "kraft" },
      }).metadata,
    ).toMatchObject({ stage: "night", paper: "kraft" });
    expect(
      paperstageMarkdown.decode({
        content: "# T",
        frontmatter: { stage: "neon" },
      }).metadata,
    ).toMatchObject({ stage: "neon" });
    expect(
      paperstageMarkdown.decode({
        content: "# T",
        frontmatter: { stage: "Neon Lights", paper: "Brown Bag" },
      }).metadata,
    ).not.toHaveProperty("stage");
    expect(
      paperstageMarkdown.decode({
        content: "# T",
        frontmatter: { paper: "Brown Bag", backdrop: "ridges" },
      }).metadata,
    ).toEqual(
      expect.not.objectContaining({
        paper: expect.anything(),
        backdrop: expect.anything(),
      }),
    );
  });
});

describe("a paperstage's name on its page", () => {
  it("is its slug, never its record's id: a visitor's talk has the key of its private link there", async () => {
    const harness = await installed();
    const shell = harness.getMockShell();
    const key = "a".repeat(64);
    shell.addEntities([
      storedPaperstage(
        `paperstage-paste-${key}`,
        { title: "A visitor's", slug: "a-visitors", status: "published" },
        "# A visitor's\n\n## Files\n\nPlain text.\n",
      ),
    ]);
    const source = harness.getDataSources().get("paperstage:entities");
    if (!source?.fetch) throw new Error("No paperstage data source");
    const page = await source.fetch(
      { entityType: "paperstage", query: { id: "a-visitors" } },
      z.looseObject({ id: z.string() }),
      { entityService: shell.getEntityService() },
    );
    expect(page.id).toBe("a-visitors");
    const html = renderToStaticMarkup(PaperstageDetail(page));
    expect(html).toContain('data-paperstage-id="a-visitors"');
    expect(html).not.toContain(key);
  });
});

describe("embedding a paperstage's page", () => {
  it("offers no embed for a draft, which no other site may play", async () => {
    const harness = await installed();
    const shell = harness.getMockShell();
    shell.addEntities([
      storedPaperstage(
        "not-yet",
        { title: "Not yet", slug: "not-yet", status: "draft" },
        "# Not yet\n\n## Files\n\nPlain text.\n",
      ),
    ]);
    const source = harness.getDataSources().get("paperstage:entities");
    if (!source?.fetch) throw new Error("No paperstage data source");
    const page = await source.fetch(
      { entityType: "paperstage", query: { id: "not-yet" } },
      z.object({ embed: z.unknown() }),
      { entityService: shell.getEntityService() },
    );
    expect(page.embed).toBeNull();
  });
});

describe("the home page's paperstage", () => {
  const pageSchema = z.object({
    title: z.string(),
    id: z.string().nullable(),
    action: z.object({ label: z.string(), href: z.string() }).nullable(),
  });

  async function homeOf(
    entities: BaseEntity[],
  ): Promise<z.output<typeof pageSchema>> {
    const harness = await installed();
    const shell = harness.getMockShell();
    shell.addEntities(entities);
    const source = harness.getDataSources().get("paperstage:home");
    if (!source?.fetch) throw new Error("No home data source");
    return source.fetch({}, pageSchema, {
      entityService: shell.getEntityService(),
    });
  }

  const talk = (id: string, frontmatter: Record<string, string>): BaseEntity =>
    storedPaperstage(
      id,
      { title: id, slug: id, status: "published", ...frontmatter },
      `# ${id}\n\n## One\n\nWords.\n`,
    );

  it("is offered as its own full-screen template", async () => {
    const harness = await installed();
    const home = harness.getTemplates().get("paperstage:paperstage-home");
    expect(home?.dataSourceId).toBe("paperstage:home");
    expect(home?.layout?.fullscreen).toBe(true);
    expect(home?.runtimeScripts).toEqual(
      harness.getTemplates().get("paperstage:paperstage-detail")
        ?.runtimeScripts,
    );
  });

  it("plays the published paperstage marked as home, with its action", async () => {
    const page = await homeOf(
      [
        talk("tutorial", { publishedAt: "2026-12-02" }),
        storedPaperstage(
          "intro",
          { title: "Paperstage", slug: "intro", status: "published" },
          "# Paperstage\n\n## One\n\nWords.\n",
        ),
      ].map((entity) =>
        entity.id === "intro"
          ? {
              ...entity,
              metadata: {
                ...entity.metadata,
                home: true,
                actionLabel: "Make one",
                actionHref: "/write",
              },
            }
          : entity,
      ),
    );
    expect(page).toEqual({
      title: "Paperstage",
      id: "intro",
      action: { label: "Make one", href: "/write" },
    });
  });

  it("offers the ways out its site names under the player's ⋯", async () => {
    const harness = await installed();
    const shell = harness.getMockShell();
    const intro = talk("intro", {});
    shell.addEntities([
      { ...intro, metadata: { ...intro.metadata, home: true } },
    ]);
    const source = harness.getDataSources().get("paperstage:home");
    if (!source?.fetch) throw new Error("No home data source");
    const links = [
      { label: "All paperstages", href: "/paperstages" },
      { label: "GitHub", href: "https://github.com/yeehaa123/paperstage" },
    ];
    const withLinks = z.object({
      links: z.array(z.object({ label: z.string(), href: z.string() })),
    });
    const named = await source.fetch({ query: { links } }, withLinks, {
      entityService: shell.getEntityService(),
    });
    expect(named.links).toEqual(links);
    const unnamed = await source.fetch(
      {},
      z.object({ links: z.unknown().optional() }),
      { entityService: shell.getEntityService() },
    );
    expect(unnamed.links).toBeUndefined();
  });

  it("passes over a draft marked as home", async () => {
    const draft = talk("draft", { status: "draft" });
    const live = talk("live", {});
    const page = await homeOf([
      { ...draft, metadata: { ...draft.metadata, home: true } },
      { ...live, metadata: { ...live.metadata, home: true } },
    ]);
    expect(page.id).toBe("live");
  });

  it("says so when no published paperstage is marked as home", async () => {
    await expect(homeOf([talk("tutorial", {})])).rejects.toThrow(
      "No published paperstage is marked home: true",
    );
  });
});

describe("featured examples", () => {
  it("round-trips a true marker and ignores other values", () => {
    const decoded = paperstageMarkdown.decode({
      content: "# A lesson",
      frontmatter: { featured: true },
    });
    expect(decoded.metadata.featured).toBe(true);
    expect(
      paperstageMarkdown.encode?.({
        content: decoded.content,
        metadata: {
          title: "A lesson",
          slug: "lesson",
          status: "published",
          featured: true,
        },
      }).frontmatter["featured"],
    ).toBe(true);
    for (const featured of [false, "true", 1]) {
      expect(
        paperstageMarkdown.decode({
          content: "# A lesson",
          frontmatter: { featured },
        }).metadata,
      ).not.toHaveProperty("featured");
    }
  });
});

describe("the home and action fields", () => {
  it("reads home, tutorial and a well-formed action, and writes them back", () => {
    const decoded = paperstageMarkdown.decode({
      content: "# Paperstage",
      frontmatter: {
        title: "Paperstage",
        slug: "intro",
        home: true,
        tutorial: true,
        actionLabel: "Make one",
        actionHref: "/write",
      },
    });
    expect(decoded.metadata).toMatchObject({
      home: true,
      tutorial: true,
      actionLabel: "Make one",
      actionHref: "/write",
    });
    expect(
      paperstageMarkdown.encode?.({
        content: "# Paperstage",
        metadata: {
          title: "Paperstage",
          slug: "intro",
          status: "published",
          home: true,
          tutorial: true,
          actionLabel: "Make one",
          actionHref: "/write",
        },
      }).frontmatter,
    ).toMatchObject({
      home: true,
      tutorial: true,
      actionLabel: "Make one",
      actionHref: "/write",
    });
  });

  it("drops a home that is not true and an action without a label or address", () => {
    const decoded = paperstageMarkdown.decode({
      content: "# T",
      frontmatter: { home: "yes", tutorial: 1, actionLabel: "Make one" },
    });
    expect(decoded.metadata).not.toHaveProperty("home");
    expect(decoded.metadata).not.toHaveProperty("tutorial");
    expect(decoded.metadata).not.toHaveProperty("actionLabel");
  });
});

describe("what a deleted paperstage leaves behind", () => {
  it("purges a deleted talk's and a deleted drawing's file from the content repo's history", async () => {
    const harness = createPluginHarness({
      logger: createSilentLogger("paperstage"),
    });
    await harness.installPlugin(paperstagePlugin());
    const [piece] = instantiatePluginPackageDefinition(
      paperstagePiecePackage,
      {},
      { name: "@brains/paperstage", version: "0.0.0-test" },
      { pluginId: "paperstage-piece" },
    );
    if (!piece) throw new Error("No piece plugin");
    await harness.installPlugin(piece);
    const registry = harness.getEntityRegistry();

    expect(registry.getEntityTypeConfig("paperstage").deletedHistory).toBe(
      "purged",
    );
    expect(
      registry.getEntityTypeConfig("paperstage-piece").deletedHistory,
    ).toBe("purged");
  });
});

// The model is asked for a title, a description and the outline, never for
// frontmatter: whatever the outline opens with is the paperstage's text.
describe("a written outline that opens with ---", () => {
  it.each(BODY_OPENING_BLOCK_CASES)(
    "keeps an outline that opens with %s as the paperstage's text",
    async (_name, opening) => {
      const outline = `${opening}\n\n## A screen\n\nSaid on stage.`;
      const harness = await installed();
      harness.getMockShell().generateContent = async (): Promise<unknown> => ({
        title: "Tides",
        description: "A talk about tides.",
        content: outline,
      });
      const handler = harness
        .getMockShell()
        .getJobQueueService()
        .getHandler("paperstage:generation");
      if (!handler) throw new Error("No paperstage generation");

      const result = await handler.process(
        handler.validateAndParse({
          authority: {
            actor: { kind: "service", serviceId: "paperstage" },
            permissionCeiling: "public",
          },
          input: { prompt: "A talk about tides" },
          byPackage: true,
        }),
        "job-paperstage",
        createMockProgressReporter(),
        new AbortController().signal,
      );

      expect(result).toMatchObject({ success: true, entityId: "tides" });
      const paperstage = await harness.getEntityService().getEntity({
        entityType: "paperstage",
        id: "tides",
        visibilityScope: "restricted",
      });
      expect(paperstage?.content.trim()).toBe(outline.trim());
      expect(paperstage?.metadata).toMatchObject({
        title: "Tides",
        status: "draft",
        description: "A talk about tides.",
      });
      expect(paperstage?.metadata).not.toHaveProperty("key");
    },
  );
});
