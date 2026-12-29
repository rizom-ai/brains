import { createTestEntity } from "@brains/entity-service/test";
import { createMockServicePluginContext } from "@brains/plugins/test";
import { describe, it, expect, beforeEach, spyOn } from "bun:test";
import {
  collectAllImageIds,
  collectFallbackImageIds,
  enrichWithUrls,
} from "../../src/lib/content-enrichment";
import { createSiteBuilderServices } from "../test-helpers";
import type { EntityDisplayMap } from "../../src/config";
import {
  BODY_OPENING_BLOCK_CASES,
  createSilentLogger,
} from "@brains/test-utils";
import type {
  ListEntitiesRequest,
  ServicePluginContext,
} from "@brains/plugins";
import {
  createSiteImageRenderer,
  type SiteImageLookup,
} from "@brains/site-engine";
import { markdownToHtml } from "@rizom/brain-ui/internal";
import { z } from "@brains/utils/zod";

describe("SiteBuilder - URL Enrichment", () => {
  let mockContext: ServicePluginContext;
  const logger = createSilentLogger();

  const entityDisplay: EntityDisplayMap = {
    post: {
      label: "Blog Post",
      pluralName: "posts",
    },
    deck: {
      label: "Presentation",
    },
  };

  const urlLabelSchema = z.object({
    url: z.string(),
    typeLabel: z.string(),
  });

  const enrich = (
    data: unknown,
    display: EntityDisplayMap | undefined = entityDisplay,
  ): Promise<unknown> =>
    enrichWithUrls(data, {
      pipelineContext: {
        services: createSiteBuilderServices(mockContext),
        entityDisplay: display,
      },
    });

  beforeEach(() => {
    mockContext = createMockServicePluginContext({ logger });
  });

  it("prepares markdown image references as well as cover/OG references, excluding code examples", async () => {
    spyOn(mockContext.entityService, "getEntityTypes").mockReturnValue([
      "post",
      "image",
    ]);
    spyOn(mockContext.entityService, "listEntities").mockResolvedValue([
      createTestEntity("post", {
        content:
          "---\ncoverImageId: cover\nogImageId: og\n---\n![Inline](entity://image/inline)\n![Duplicate](entity://image/cover)\n\n```md\n![Example](entity://image/not-rendered)\n```",
      }),
    ]);
    expect(
      (
        await collectAllImageIds(mockContext.entityService, logger, true)
      ).sort(),
    ).toEqual(["cover", "inline", "og"]);
    expect(mockContext.entityService.listEntities).toHaveBeenCalledTimes(1);
    expect(mockContext.entityService.getEntity).not.toHaveBeenCalled();
  });

  it("prepares the cover a declared type names in its stored frontmatter", async () => {
    // A declared type reads back its body alone; its stored record keeps
    // the frontmatter that names its cover.
    spyOn(mockContext.entityService, "getEntityTypes").mockReturnValue([
      "series",
    ]);
    spyOn(mockContext.entityService, "listEntities").mockImplementation(
      async (request: ListEntitiesRequest) => [
        createTestEntity("series", {
          id: "systems",
          content:
            request.options?.source === true
              ? "---\ntitle: Systems\nslug: systems\ncoverImageId: systems-cover\n---\n# Systems\n"
              : "# Systems\n",
        }),
      ],
    );

    expect(
      await collectAllImageIds(mockContext.entityService, logger, true),
    ).toEqual(["systems-cover"]);
  });

  it("prepares the image an anchor profile's photo names", async () => {
    spyOn(mockContext.entityService, "getEntityTypes").mockReturnValue([
      "anchor-profile",
    ]);
    spyOn(mockContext.entityService, "listEntities").mockResolvedValue([
      createTestEntity("anchor-profile", {
        id: "anchor-profile",
        content:
          "---\nname: The Fourth\nphoto: '![Sam and Becca among books](entity://image/sam-x-becca)'\n---\n",
      }),
    ]);
    expect(
      await collectAllImageIds(mockContext.entityService, logger, true),
    ).toEqual(["sam-x-becca"]);
  });

  it("prepares the images a section's fallback copy names, before the brain saves its own", () => {
    expect(
      collectFallbackImageIds([
        {
          sections: [
            {
              content: {
                guides: [
                  { photo: "![Sam](entity://image/samantha-shao)" },
                  { photo: "" },
                ],
                text: "No photo here.",
              },
            },
            {
              content:
                "![Wall](entity://image/offstage-team) and ![x](https://example.com/x.png)",
            },
            {},
          ],
        },
        {
          sections: [
            { content: { photo: "![Sam](entity://image/samantha-shao)" } },
          ],
        },
      ]).sort(),
    ).toEqual(["offstage-team", "samantha-shao"]);
  });

  it("scans a large type a page at a time", async () => {
    const posts = Array.from({ length: 2500 }, (_, index) =>
      createTestEntity("post", {
        id: `post-${index}`,
        content: `---\ncoverImageId: cover-${index}\n---\nText`,
      }),
    );
    spyOn(mockContext.entityService, "getEntityTypes").mockReturnValue([
      "post",
    ]);
    const listEntities = spyOn(
      mockContext.entityService,
      "listEntities",
    ).mockImplementation(async (request: ListEntitiesRequest) => {
      const offset = request.options?.offset ?? 0;
      const limit = request.options?.limit ?? posts.length;
      return posts.slice(offset, offset + limit);
    });

    const ids = await collectAllImageIds(
      mockContext.entityService,
      logger,
      true,
    );
    for (const [request] of listEntities.mock.calls) {
      expect(request.options).toMatchObject({
        publishedOnly: true,
        filter: { visibilityScope: "public" },
      });
    }
    expect(ids).toHaveLength(2500);
    expect(ids).toContain("cover-2499");
    const limits = listEntities.mock.calls.map(
      ([request]) => request.options?.limit,
    );
    expect(limits).toEqual([1000, 1000, 1000]);
  });

  it("discovers full, collapsed and shortcut image references, not unused definitions or ordinary links", async () => {
    const content = [
      "![Full][PICTURE] ![Collapsed][] ![Shortcut]",
      "![Duplicate][picture]",
      "[Ordinary][link]",
      "`![Code][code]`",
      "```md\n![Example][fenced]\n```",
      '<img src="entity://image/raw-html">',
      '[picture]: <entity://image/full> "Title"',
      "[picture]: entity://image/ignored-duplicate",
      "[collapsed]: entity://image/collapsed",
      "[shortcut]: entity://image/shortcut",
      "[link]: entity://image/link-only",
      "[unused]: entity://image/unused",
      "[code]: entity://image/code-only",
      "[fenced]: entity://image/fenced-only",
    ].join("\n\n");
    spyOn(mockContext.entityService, "getEntityTypes").mockReturnValue([
      "post",
    ]);
    spyOn(mockContext.entityService, "listEntities").mockResolvedValue([
      createTestEntity("post", { content }),
    ]);
    expect(
      (
        await collectAllImageIds(mockContext.entityService, logger, false)
      ).sort(),
    ).toEqual(["collapsed", "full", "shortcut"]);
    expect(mockContext.entityService.getEntity).not.toHaveBeenCalled();
  });

  it("passes discovered reference images to the existing prepared-image renderer without changing durable markdown", async () => {
    const content =
      '![Diagram][picture]\n\n[picture]: entity://image/diagram "Caption"\n';
    const entity = createTestEntity("post", { content });
    spyOn(mockContext.entityService, "getEntityTypes").mockReturnValue([
      "post",
    ]);
    spyOn(mockContext.entityService, "listEntities").mockResolvedValue([
      entity,
    ]);
    const ids = await collectAllImageIds(
      mockContext.entityService,
      logger,
      true,
    );
    // Substitute prepared metadata, not a controller-side image loader.
    const prepared: Parameters<typeof createSiteImageRenderer>[0] = {};
    for (const id of ids)
      prepared[id] = { src: `/images/${id}.png`, width: 640, height: 480 };
    const html = markdownToHtml(content, {
      imageRenderer: createSiteImageRenderer(prepared),
    });
    expect(html).toContain('src="/images/diagram.png"');
    expect(html).toContain('alt="Diagram"');
    expect(html).toContain('title="Caption"');
    expect(entity.content).toBe(content);
    expect(mockContext.entityService.getEntity).not.toHaveBeenCalled();
  });

  describe("enrichWithUrls", () => {
    it("should add url and typeLabel to entity with slug metadata", async () => {
      const content = "Test content";
      const entity = {
        ...createTestEntity("post", {
          id: "post-1",
          content,
          created: "2025-01-01T00:00:00.000Z",
          updated: "2025-01-01T00:00:00.000Z",
          metadata: { slug: "test-post", title: "Test Post" },
        }),
        url: "",
        typeLabel: "",
      };

      const result = urlLabelSchema.parse(await enrich(entity));

      expect(result.url).toBe("/posts/test-post");
      expect(result.typeLabel).toBe("Blog Post");
    });

    it("should handle array of entities", async () => {
      const entities = [
        {
          ...createTestEntity("post", {
            id: "post-1",
            content: "Content 1",
            created: "2025-01-01T00:00:00.000Z",
            updated: "2025-01-01T00:00:00.000Z",
            metadata: { slug: "post-1" },
          }),
          url: "",
          typeLabel: "",
        },
        {
          ...createTestEntity("post", {
            id: "post-2",
            content: "Content 2",
            created: "2025-01-02T00:00:00.000Z",
            updated: "2025-01-02T00:00:00.000Z",
            metadata: { slug: "post-2" },
          }),
          url: "",
          typeLabel: "",
        },
      ];

      const result = z.array(urlLabelSchema).parse(await enrich(entities));

      expect(result).toHaveLength(2);
      expect(result[0]?.url).toBe("/posts/post-1");
      expect(result[0]?.typeLabel).toBe("Blog Post");
      expect(result[1]?.url).toBe("/posts/post-2");
      expect(result[1]?.typeLabel).toBe("Blog Post");
    });

    it("should recursively enrich nested entities", async () => {
      const data = {
        post: {
          ...createTestEntity("post", {
            id: "post-1",
            content: "Content",
            created: "2025-01-01T00:00:00.000Z",
            updated: "2025-01-01T00:00:00.000Z",
            metadata: { slug: "test-post" },
          }),
          url: "",
          typeLabel: "",
        },
        relatedDecks: [
          {
            ...createTestEntity("deck", {
              id: "deck-1",
              content: "Deck content",
              created: "2025-01-01T00:00:00.000Z",
              updated: "2025-01-01T00:00:00.000Z",
              metadata: { slug: "test-deck" },
            }),
            url: "",
            typeLabel: "",
          },
        ],
      };

      const result = z
        .object({
          post: urlLabelSchema,
          relatedDecks: z.array(urlLabelSchema),
        })
        .parse(await enrich(data));

      expect(result.post.url).toBe("/posts/test-post");
      expect(result.post.typeLabel).toBe("Blog Post");
      expect(result.relatedDecks[0]?.url).toBe("/presentations/test-deck");
      expect(result.relatedDecks[0]?.typeLabel).toBe("Presentation");
    });

    it("should use capitalized entityType as fallback label", async () => {
      const entity = {
        ...createTestEntity("note", {
          id: "note-1",
          content: "Content",
          created: "2025-01-01T00:00:00.000Z",
          updated: "2025-01-01T00:00:00.000Z",
          metadata: { slug: "test-note" },
        }),
        url: "",
        typeLabel: "",
      };

      const result = urlLabelSchema.parse(await enrich(entity));

      expect(result.typeLabel).toBe("Note");
    });

    it("should not modify non-entity objects", async () => {
      const data = {
        title: "Test",
        count: 42,
        metadata: { foo: "bar" },
      };

      const result = await enrich(data);

      expect(result).toEqual(data);
    });

    it("should handle null and undefined", async () => {
      expect(await enrich(null)).toBeNull();
      expect(await enrich(undefined)).toBeUndefined();
    });

    it("should handle primitive values", async () => {
      expect(await enrich("string")).toBe("string");
      expect(await enrich(42)).toBe(42);
      expect(await enrich(true)).toBe(true);
    });

    it("serves an image a section's data names by reference as its largest prepared file", async () => {
      const asked: string[] = [];
      const images: SiteImageLookup = {
        get: () => undefined,
        resolve: async (id) => {
          asked.push(id);
          return id === "sky"
            ? {
                src: "/images/abc-960w.webp",
                largest: "/images/abc-1920w.webp",
                width: 960,
                height: 480,
              }
            : id === "icon"
              ? { src: "/images/icon.svg", width: 0, height: 0 }
              : undefined;
        },
      };
      const result = await enrichWithUrls(
        {
          images: {
            sky: "entity://image/sky",
            icon: "entity://image/icon",
            gone: "entity://image/gone",
          },
          note: "see entity://image/sky",
        },
        {
          pipelineContext: {
            services: createSiteBuilderServices(mockContext),
            entityDisplay,
          },
          imageBuildService: images,
        },
      );
      expect(result).toEqual({
        images: {
          sky: "/images/abc-1920w.webp",
          icon: "/images/icon.svg",
          gone: "entity://image/gone",
        },
        // Only a whole value names an image; text that mentions one is text.
        note: "see entity://image/sky",
      });
      expect(asked.sort()).toEqual(["gone", "icon", "sky"]);
    });

    it("should preserve other entity fields", async () => {
      const entity = {
        ...createTestEntity("post", {
          id: "post-1",
          content: "Content",
          created: "2025-01-01T00:00:00.000Z",
          updated: "2025-01-01T00:00:00.000Z",
          metadata: {
            slug: "test",
            title: "Test",
            author: "John",
            customField: "value",
          },
        }),
        frontmatter: { title: "Test" },
        body: "Body content",
        url: "",
        typeLabel: "",
      };

      const result = z
        .object({
          id: z.string(),
          entityType: z.string(),
          content: z.string(),
          metadata: z.record(z.string(), z.unknown()),
          frontmatter: z.object({ title: z.string() }),
          body: z.string(),
          url: z.string(),
          typeLabel: z.string(),
        })
        .parse(await enrich(entity));

      expect(result.id).toBe("post-1");
      expect(result.entityType).toBe("post");
      expect(result.content).toBe("Content");
      expect(result.metadata["customField"]).toBe("value");
      expect(result.frontmatter).toEqual({ title: "Test" });
      expect(result.body).toBe("Body content");
      expect(result.url).toBe("/posts/test");
      expect(result.typeLabel).toBe("Blog Post");
    });

    it("should handle entity without entityDisplay", async () => {
      const entity = {
        ...createTestEntity("post", {
          id: "post-1",
          content: "Content",
          created: "2025-01-01T00:00:00.000Z",
          updated: "2025-01-01T00:00:00.000Z",
          metadata: { slug: "test" },
        }),
        url: "",
        typeLabel: "",
      };

      const result = urlLabelSchema.parse(
        await enrichWithUrls(entity, {
          pipelineContext: {
            services: createSiteBuilderServices(mockContext),
            entityDisplay: undefined,
          },
        }),
      );

      expect(result.url).toBe("/posts/test");
      expect(result.typeLabel).toBe("Post");
    });

    it("should resolve coverImageUrl from entity content frontmatter", async () => {
      // Entity with coverImageId in frontmatter
      const content = `---
title: Test Project
slug: test-project
coverImageId: project-cover-image
---
# Test Project`;
      const entity = createTestEntity("project", {
        id: "project-1",
        content,
        created: "2025-01-01T00:00:00.000Z",
        updated: "2025-01-01T00:00:00.000Z",
        metadata: { slug: "test-project", title: "Test Project" },
      });

      // Mock entityService.getEntity to return the image
      spyOn(mockContext.entityService, "getEntity").mockResolvedValue({
        id: "project-cover-image",
        entityType: "image",
        content: "data:image/png;base64,abc123",
        contentHash: "hash",
        visibility: "public",
        created: "2025-01-01T00:00:00.000Z",
        updated: "2025-01-01T00:00:00.000Z",
        metadata: {
          alt: "Cover image",
          title: "Cover",
          width: 800,
          height: 600,
        },
      });

      const result = z
        .object({
          coverImageUrl: z.string(),
          coverImageWidth: z.number(),
          coverImageHeight: z.number(),
          url: z.string(),
        })
        .parse(await enrich(entity));

      expect(result.coverImageUrl).toBe("data:image/png;base64,abc123");
      expect(result.coverImageWidth).toBe(800);
      expect(result.coverImageHeight).toBe(600);
      expect(result.url).toBe("/projects/test-project");
      // A stand-in alt is not the image's description; the page keeps its own.
      expect(await enrich(entity)).not.toHaveProperty("coverImageAlt");
    });

    it("carries a described cover image's alt text, built or not", async () => {
      const content = `---
title: Harbor Notes
slug: harbor-notes
coverImageId: harbor
---
# Harbor Notes`;
      const entity = createTestEntity("post", {
        id: "post-1",
        content,
        created: "2025-01-01T00:00:00.000Z",
        updated: "2025-01-01T00:00:00.000Z",
        metadata: { slug: "harbor-notes", title: "Harbor Notes" },
      });
      spyOn(mockContext.entityService, "getEntity").mockResolvedValue({
        id: "harbor",
        entityType: "image",
        content: "data:image/png;base64,abc123",
        contentHash: "hash",
        visibility: "public",
        created: "2025-01-01T00:00:00.000Z",
        updated: "2025-01-01T00:00:00.000Z",
        metadata: {
          alt: "Fishing boats moored at dawn",
          altSource: "generated",
          title: "Harbor",
          width: 800,
          height: 600,
        },
      });
      const built: SiteImageLookup = {
        get: (id: string) =>
          id === "harbor"
            ? {
                src: "/images/harbor.png",
                width: 800,
                height: 600,
                alt: "Our harbor, the morning we left",
              }
            : undefined,
      };

      expect(await enrich(entity)).toMatchObject({
        coverImageAlt: "Fishing boats moored at dawn",
      });
      expect(
        await enrichWithUrls(entity, {
          pipelineContext: {
            services: createSiteBuilderServices(mockContext),
            entityDisplay,
          },
          imageBuildService: built,
        }),
      ).toMatchObject({ coverImageAlt: "Our harbor, the morning we left" });
    });

    it("encodes an asset-backed cover image when no built file exists", async () => {
      const bytes = Buffer.from("staged cover bytes");
      const asset = await mockContext.entityService.stageAsset(bytes);
      const entity = createTestEntity("project", {
        id: "project-1",
        content: `---
title: Test Project
slug: test-project
coverImageId: project-cover-image
---
# Test Project`,
        metadata: { slug: "test-project", title: "Test Project" },
      });
      spyOn(mockContext.entityService, "getEntity").mockResolvedValue({
        id: "project-cover-image",
        entityType: "image",
        content: asset.ref,
        contentHash: "hash",
        visibility: "public",
        created: "2025-01-01T00:00:00.000Z",
        updated: "2025-01-01T00:00:00.000Z",
        metadata: { mediaType: "image/png", width: 800, height: 600 },
      });

      const result = z
        .object({ coverImageUrl: z.string() })
        .parse(await enrich(entity));

      expect(result.coverImageUrl).toBe(
        `data:image/png;base64,${bytes.toString("base64")}`,
      );
    });

    it.each(BODY_OPENING_BLOCK_CASES)(
      "takes a body's cover and OG images from its fields, under %s",
      async (_name, body) => {
        // A declared post reads back as its body, its fields its metadata.
        spyOn(mockContext.entityService, "getEntityTypes").mockReturnValue([
          "post",
        ]);
        spyOn(mockContext.entityService, "getEntityReadForm").mockReturnValue(
          "body",
        );
        const entity = createTestEntity("post", {
          id: "post-1",
          content: body,
          metadata: {
            slug: "test-post",
            coverImageId: "cover-image",
            ogImageId: "og-image",
          },
        });
        const imageBuildService: SiteImageLookup = {
          get: (id: string) => ({
            src: `/images/${id}.png`,
            width: 800,
            height: 600,
          }),
        };

        const result = z
          .object({ ogImageUrl: z.string(), coverImageUrl: z.string() })
          .parse(
            await enrichWithUrls(entity, {
              pipelineContext: {
                services: createSiteBuilderServices(mockContext),
                entityDisplay,
              },
              imageBuildService,
              siteUrl: "https://example.com",
            }),
          );

        expect(result.coverImageUrl).toBe("/images/cover-image.png");
        expect(result.ogImageUrl).toBe(
          "https://example.com/images/og-image.png",
        );
      },
    );

    it("should resolve absolute ogImageUrl from ogImageId before coverImageId", async () => {
      const content = `---
title: Test Post
slug: test-post
coverImageId: cover-image
ogImageId: og-image
---
# Test Post`;
      const entity = createTestEntity("post", {
        id: "post-1",
        content,
        created: "2025-01-01T00:00:00.000Z",
        updated: "2025-01-01T00:00:00.000Z",
        metadata: { slug: "test-post", title: "Test Post" },
      });

      const imageBuildService: SiteImageLookup = {
        get: (id: string) =>
          id === "og-image"
            ? {
                src: "/images/og-image-960w.webp",
                original: "/images/og-image.png",
                width: 1200,
                height: 630,
              }
            : id === "cover-image"
              ? {
                  src: "/images/cover-image.png",
                  width: 800,
                  height: 600,
                }
              : undefined,
      };

      const result = z
        .object({
          ogImageUrl: z.string(),
          coverImageUrl: z.string(),
          url: z.string(),
        })
        .parse(
          await enrichWithUrls(entity, {
            pipelineContext: {
              services: createSiteBuilderServices(mockContext),
              entityDisplay,
            },
            imageBuildService,
            siteUrl: "https://example.com",
          }),
        );

      expect(result.ogImageUrl).toBe("https://example.com/images/og-image.png");
      expect(result.coverImageUrl).toBe("/images/cover-image.png");
      expect(result.url).toBe("/posts/test-post");
    });

    it("should fall back to cover image for ogImageUrl", async () => {
      const content = `---
title: Test Post
slug: test-post
coverImageId: cover-image
---
# Test Post`;
      const entity = createTestEntity("post", {
        id: "post-1",
        content,
        created: "2025-01-01T00:00:00.000Z",
        updated: "2025-01-01T00:00:00.000Z",
        metadata: { slug: "test-post", title: "Test Post" },
      });

      const imageBuildService: SiteImageLookup = {
        get: (id: string) =>
          id === "cover-image"
            ? {
                src: "/images/cover-image.png",
                width: 800,
                height: 600,
              }
            : undefined,
      };

      const result = z.object({ ogImageUrl: z.string() }).parse(
        await enrichWithUrls(entity, {
          pipelineContext: {
            services: createSiteBuilderServices(mockContext),
            entityDisplay,
          },
          imageBuildService,
          siteUrl: "https://example.com/",
        }),
      );

      expect(result.ogImageUrl).toBe(
        "https://example.com/images/cover-image.png",
      );
    });

    it("should omit ogImageUrl when it would only resolve to a data URL", async () => {
      // No imageBuildService → the head image falls back to direct resolution,
      // which yields a data: URL. A data URI is unusable as an og:image (social
      // crawlers reject it), so ogImageUrl must be omitted rather than emitted.
      const content = `---
title: Test Post
slug: test-post
ogImageId: og-image
---
# Test Post`;
      const entity = createTestEntity("post", {
        id: "post-1",
        content,
        created: "2025-01-01T00:00:00.000Z",
        updated: "2025-01-01T00:00:00.000Z",
        metadata: { slug: "test-post", title: "Test Post" },
      });

      spyOn(mockContext.entityService, "getEntity").mockResolvedValue({
        id: "og-image",
        entityType: "image",
        content: "data:image/png;base64,abc123",
        contentHash: "hash",
        visibility: "public",
        created: "2025-01-01T00:00:00.000Z",
        updated: "2025-01-01T00:00:00.000Z",
        metadata: {},
      });

      const result = z
        .object({ ogImageUrl: z.never().optional(), url: z.string() })
        .parse(await enrich(entity));

      expect(result.ogImageUrl).toBeUndefined();
      expect(result.url).toBe("/posts/test-post");
    });

    it("should not add coverImageUrl when entity has no coverImageId", async () => {
      // Entity without coverImageId
      const content = `---
title: Test Project
slug: test-project
---
# Test Project`;
      const entity = createTestEntity("project", {
        id: "project-1",
        content,
        created: "2025-01-01T00:00:00.000Z",
        updated: "2025-01-01T00:00:00.000Z",
        metadata: { slug: "test-project", title: "Test Project" },
      });

      const result = z
        .object({
          coverImageUrl: z.never().optional(),
          url: z.string(),
        })
        .parse(await enrich(entity));

      expect(result.coverImageUrl).toBeUndefined();
      expect(result.url).toBe("/projects/test-project");
    });
  });
});
