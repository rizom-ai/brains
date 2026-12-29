import { describe, test, expect, beforeEach } from "bun:test";
import { expectDefined } from "@brains/utils/expect-defined";
import {
  DynamicRouteGenerator,
  type DynamicRouteGeneratorServices,
} from "../src/dynamic-route-generator";
import { RouteRegistry } from "../src/route-registry";
import type { BaseEntity, ListEntitiesRequest } from "@brains/entity-service";
import { createSilentLogger } from "@brains/test-utils";
import { z } from "@brains/utils/zod";
import { headerlessDocument } from "@brains/utils/markdown-frontmatter";

interface TestViewTemplate {
  name: string;
  pluginId?: string;
  schema?: unknown;
  renderers?: Record<string, unknown>;
}

// Factory to create complete mock entities
const createMockEntity = (
  id: string,
  entityType: string,
  slug?: string,
): BaseEntity => ({
  id,
  entityType,
  content: "",
  created: "2024-01-01T00:00:00.000Z",
  updated: "2024-01-01T00:00:00.000Z",
  visibility: "public",
  metadata: slug ? { slug } : {},
  contentHash: `${id}-hash`,
});

describe("DynamicRouteGenerator", () => {
  let routeRegistry: RouteRegistry;
  let generator: DynamicRouteGenerator;
  let services: DynamicRouteGeneratorServices;
  let entityTypes: string[];
  let entities: Map<string, BaseEntity[]>;
  let templates: TestViewTemplate[];

  beforeEach(() => {
    entityTypes = [];
    entities = new Map();
    templates = [];
    const logger = createSilentLogger("test");
    routeRegistry = new RouteRegistry(logger);

    services = {
      logger,
      entityService: {
        getEntityTypes: (): string[] => entityTypes,
        listEntities: async ({ entityType }): Promise<BaseEntity[]> =>
          entities.get(entityType) ?? [],
      },
      listViewTemplateNames: (): string[] =>
        templates.map((template) => template.name),
    };

    generator = new DynamicRouteGenerator(services, routeRegistry);
  });

  describe("generateEntityRoutes", () => {
    test("should not generate routes when no entity types exist", async () => {
      await generator.generateEntityRoutes();
      expect(routeRegistry.size()).toBe(0);
    });

    test("should not generate routes when entity has no matching templates", async () => {
      entityTypes.push("topic");

      await generator.generateEntityRoutes();
      expect(routeRegistry.size()).toBe(0);
    });

    test("should generate routes when entity has matching list and detail templates", async () => {
      // Set up entity type and entities
      entityTypes.push("topic");
      entities.set("topic", [
        createMockEntity("intro-to-ai", "topic", "intro-to-ai"),
        createMockEntity("machine-learning", "topic", "machine-learning"),
      ]);

      // Set up templates
      templates.push(
        {
          name: "topics:topic-list",
          pluginId: "topics",
          schema: z.object({}),
          renderers: {},
        },
        {
          name: "topics:topic-detail",
          pluginId: "topics",
          schema: z.object({}),
          renderers: {},
        },
      );

      await generator.generateEntityRoutes();

      // Should have 1 index route + 2 detail routes
      expect(routeRegistry.size()).toBe(3);

      // Check index route
      const indexRoute = routeRegistry.get("/topics");
      expect(indexRoute).toBeDefined();
      expect(indexRoute?.id).toBe("topic-index");

      // Check detail routes
      expect(routeRegistry.get("/topics/intro-to-ai")).toBeDefined();
      expect(routeRegistry.get("/topics/machine-learning")).toBeDefined();
    });

    test("should generate list route when only list template exists", async () => {
      entityTypes.push("topic");

      // Only list template, no detail
      templates.push({
        name: "topics:topic-list",
        pluginId: "topics",
        schema: z.object({}),
        renderers: {},
      });

      await generator.generateEntityRoutes();
      expect(routeRegistry.size()).toBe(1);

      // Check that list route was created
      const indexRoute = routeRegistry.get("/topics");
      expect(indexRoute).toBeDefined();
      expect(indexRoute?.id).toBe("topic-index");
    });

    test("should not override explicit index routes", async () => {
      entityTypes.push("topic");
      templates.push({
        name: "topics:topic-list",
        pluginId: "topics",
        schema: z.object({}),
        renderers: {},
      });

      routeRegistry.register({
        id: "custom-topics",
        path: "/topics",
        title: "Custom Topics",
        description: "Custom topic index",
        layout: "default",
        sections: [
          {
            id: "custom",
            template: "custom:section",
            content: { ok: true },
          },
        ],
      });

      await generator.generateEntityRoutes();

      expect(routeRegistry.size()).toBe(1);
      expect(routeRegistry.get("/topics")?.id).toBe("custom-topics");
    });

    test("should handle multiple entity types", async () => {
      entityTypes.push("topic", "profile");
      entities.set("topic", [createMockEntity("topic1", "topic")]);
      entities.set("profile", [createMockEntity("user1", "profile")]);

      templates.push(
        {
          name: "topics:topic-list",
          pluginId: "topics",
          schema: z.object({}),
          renderers: {},
        },
        {
          name: "topics:topic-detail",
          pluginId: "topics",
          schema: z.object({}),
          renderers: {},
        },
        {
          name: "profiles:profile-list",
          pluginId: "profiles",
          schema: z.object({}),
          renderers: {},
        },
        {
          name: "profiles:profile-detail",
          pluginId: "profiles",
          schema: z.object({}),
          renderers: {},
        },
      );

      await generator.generateEntityRoutes();

      // Should have 2 index routes + 2 detail routes = 4 total
      expect(routeRegistry.size()).toBe(4);
      expect(routeRegistry.get("/topics")).toBeDefined();
      expect(routeRegistry.get("/profiles")).toBeDefined();
    });

    test("should remove routes for deleted entities on regeneration", async () => {
      // Set up entity type and entities
      entityTypes.push("blog");
      entities.set("blog", [
        createMockEntity("post-1", "blog", "post-1"),
        createMockEntity("post-2", "blog", "post-2"),
      ]);

      // Set up templates
      templates.push(
        {
          name: "blog:blog-list",
          pluginId: "blog",
          schema: z.object({}),
          renderers: {},
        },
        {
          name: "blog:blog-detail",
          pluginId: "blog",
          schema: z.object({}),
          renderers: {},
        },
      );

      // Generate routes
      await generator.generateEntityRoutes();

      // Should have 1 index route + 2 detail routes
      expect(routeRegistry.size()).toBe(3);
      expect(routeRegistry.get("/blogs")).toBeDefined();
      expect(routeRegistry.get("/blogs/post-1")).toBeDefined();
      expect(routeRegistry.get("/blogs/post-2")).toBeDefined();

      // Delete one entity
      entities.set("blog", [createMockEntity("post-2", "blog", "post-2")]);

      // Regenerate routes
      await generator.generateEntityRoutes();

      // Should now have 1 index route + 1 detail route
      expect(routeRegistry.size()).toBe(2);
      expect(routeRegistry.get("/blogs")).toBeDefined();
      expect(routeRegistry.get("/blogs/post-1")).toBeUndefined(); // Deleted
      expect(routeRegistry.get("/blogs/post-2")).toBeDefined(); // Still exists
    });
  });

  describe("visibilityScope", () => {
    test("generates a detail route for every entity beyond one listing page", async () => {
      entityTypes.push("book");
      const books = Array.from({ length: 2500 }, (_, index) =>
        createMockEntity(`b${index}`, "book", `b${index}`),
      );
      templates.push(
        { name: "book:book-list", pluginId: "book" },
        { name: "book:book-detail", pluginId: "book" },
      );

      const pagedGenerator = new DynamicRouteGenerator(
        {
          ...services,
          entityService: {
            getEntityTypes: (): string[] => entityTypes,
            listEntities: async (
              req: ListEntitiesRequest,
            ): Promise<BaseEntity[]> => {
              const offset = req.options?.offset ?? 0;
              return books.slice(offset, offset + (req.options?.limit ?? 0));
            },
          },
        },
        routeRegistry,
      );

      await pagedGenerator.generateEntityRoutes();

      const detailRoutes = routeRegistry
        .list()
        .filter((route) => route.id.startsWith("book-b"));
      expect(detailRoutes).toHaveLength(2500);
      expect(routeRegistry.get("/books/b2499")).toBeDefined();
      expect(routeRegistry.get("/books/page/250")).toBeDefined();
    });

    test("titles a detail page by its pageTitle, then its title", async () => {
      entityTypes.push("book");
      entities.set("book", [
        {
          ...createMockEntity("b1", "book", "b/1"),
          metadata: { slug: "b/1", title: "1", pageTitle: "B-1" },
        },
        {
          ...createMockEntity("b0", "book", "b"),
          metadata: { slug: "b", title: "Ein Buch" },
        },
        createMockEntity("b2", "book", "b/2"),
        {
          ...createMockEntity("b3", "book", "b/3"),
          content: "---\ntitle: Aus der Vorrede\n---\n\nText.",
        },
      ]);
      templates.push({ name: "book:book-detail", pluginId: "book" });

      await generator.generateEntityRoutes();

      expect(routeRegistry.get("/books/b/1")?.title).toBe("B-1");
      expect(routeRegistry.get("/books/b")?.title).toBe("Ein Buch");
      expect(routeRegistry.get("/books/b/3")?.title).toBe("Aus der Vorrede");
      expect(routeRegistry.get("/books/b/2")?.title).toBe("Book: b/2");
    });

    // A type read as its body: an ordinary read hands back the body, a
    // source read the stored document, which frames it under an empty header.
    test.each([
      ["a block of key: value lines", "---\nkey: value\n---\nAfter the block."],
      [
        "a block naming a title and a status",
        "---\ntitle: Smuggled\nstatus: published\n---\nAfter the block.",
      ],
      [
        "a horizontal rule and a later rule",
        "---\n\nPart one.\n\n---\n\nPart two.",
      ],
      ["a ---js line", "---js\nconsole.log(1)\n---\nAfter."],
      ["an empty block", "---\n---\nAfter the empty block."],
    ])(
      "titles the page of a body that opens with %s from its fields alone",
      async (_case, body) => {
        entityTypes.push("note");
        services.entityService.listEntities = async ({
          entityType,
          options,
        }): Promise<BaseEntity[]> =>
          entityType === "note"
            ? [
                {
                  ...createMockEntity("n1", "note", "n1"),
                  content: options?.source ? headerlessDocument(body) : body,
                },
              ]
            : [];
        templates.push({ name: "note:note-detail", pluginId: "note" });

        await generator.generateEntityRoutes();

        expect(routeRegistry.get("/notes/n1")?.title).toBe("Note: n1");
      },
    );

    test("renders an entity type's pages with the template its site names", async () => {
      entityTypes.push("topic");
      entities.set("topic", [createMockEntity("mitleid", "topic")]);
      templates.push(
        { name: "topics:topic-list", pluginId: "topics" },
        { name: "topics:topic-detail", pluginId: "topics" },
        { name: "book:theme", pluginId: "book" },
      );
      const sited = new DynamicRouteGenerator(services, routeRegistry, {
        topic: {
          label: "Theme",
          pluralName: "topics",
          detailTemplate: "book:theme",
        },
      });

      await sited.generateEntityRoutes();

      expect(routeRegistry.get("/topics/mitleid")?.sections[0]?.template).toBe(
        "book:theme",
      );
      expect(routeRegistry.get("/topics")?.sections[0]?.template).toBe(
        "topics:topic-list",
      );
    });

    test("titles and describes a type's index as its site says", async () => {
      entityTypes.push("topic", "note");
      entities.set("topic", [createMockEntity("mitleid", "topic")]);
      templates.push(
        { name: "topics:topic-list", pluginId: "topics" },
        { name: "note:note-list", pluginId: "note" },
      );
      const sited = new DynamicRouteGenerator(services, routeRegistry, {
        topic: {
          label: "Topic",
          paginate: false,
          index: { title: "Themes — Site", description: "Every theme." },
        },
        note: { label: "Note", index: { title: "Notes — Site" } },
      });

      await sited.generateEntityRoutes();

      expect(routeRegistry.get("/topics")?.title).toBe("Themes — Site");
      expect(routeRegistry.get("/topics")?.description).toBe("Every theme.");
      expect(routeRegistry.get("/topics")?.pageLabel).toBe("Topics");
      expect(routeRegistry.get("/notes")?.title).toBe("Notes — Site");
      expect(routeRegistry.get("/notes")?.description).toBe("Browse all notes");
    });

    test("publishes no pages for a type its site says has none", async () => {
      entityTypes.push("topic", "note");
      entities.set("topic", [createMockEntity("mitleid", "topic")]);
      entities.set("note", [createMockEntity("n1", "note")]);
      templates.push(
        { name: "topics:topic-list", pluginId: "topics" },
        { name: "topics:topic-detail", pluginId: "topics" },
        { name: "note:note-list", pluginId: "note" },
      );
      const sited = new DynamicRouteGenerator(services, routeRegistry, {
        topic: { label: "Topic", pages: false },
      });

      await sited.generateEntityRoutes();

      expect(routeRegistry.get("/topics")).toBeUndefined();
      expect(routeRegistry.get("/topics/mitleid")).toBeUndefined();
      expect(routeRegistry.get("/notes")).toBeDefined();
    });

    test("describes a detail page by its entry's own description", async () => {
      entityTypes.push("book");
      entities.set("book", [
        {
          ...createMockEntity("b1", "book", "b1"),
          metadata: { slug: "b1", description: "A book about pity." },
        },
        createMockEntity("b2", "book", "b2"),
      ]);
      templates.push({ name: "book:book-detail", pluginId: "book" });

      await generator.generateEntityRoutes();

      expect(routeRegistry.get("/books/b1")?.description).toBe(
        "A book about pity.",
      );
      expect(routeRegistry.get("/books/b2")?.description).toBe(
        "View book details",
      );
    });

    test("keeps the plugin's own detail template when the site names none", async () => {
      entityTypes.push("topic");
      entities.set("topic", [createMockEntity("mitleid", "topic")]);
      templates.push(
        { name: "topics:topic-detail", pluginId: "topics" },
        { name: "book:theme", pluginId: "book" },
      );

      await generator.generateEntityRoutes();

      expect(routeRegistry.get("/topics/mitleid")?.sections[0]?.template).toBe(
        "topics:topic-detail",
      );
    });

    test("passes configured visibilityScope to listEntities for detail routes", async () => {
      entityTypes.push("post");
      entities.set("post", [createMockEntity("p1", "post", "p1")]);
      templates.push(
        {
          name: "blog:post-list",
          pluginId: "blog",
          schema: z.object({}),
          renderers: {},
        },
        {
          name: "blog:post-detail",
          pluginId: "blog",
          schema: z.object({}),
          renderers: {},
        },
      );

      const seenRequests: ListEntitiesRequest[] = [];
      const scopedServices: DynamicRouteGeneratorServices = {
        logger: createSilentLogger("vis-detail"),
        entityService: {
          getEntityTypes: (): string[] => entityTypes,
          listEntities: async (
            req: ListEntitiesRequest,
          ): Promise<BaseEntity[]> => {
            seenRequests.push(req);
            return entities.get(req.entityType) ?? [];
          },
        },
        listViewTemplateNames: (): string[] =>
          templates.map((template) => template.name),
      };

      const scopedGenerator = new DynamicRouteGenerator(
        scopedServices,
        routeRegistry,
        undefined,
        { visibilityScope: "public" },
      );

      await scopedGenerator.generateEntityRoutes();

      expect(seenRequests.length).toBeGreaterThan(0);
      for (const req of seenRequests) {
        expect(req.options?.filter?.visibilityScope).toBe("public");
      }
    });

    test("passes configured visibilityScope to listEntities for paginated routes", async () => {
      entityTypes.push("post");
      const manyPosts = Array.from({ length: 15 }, (_, i) =>
        createMockEntity(`p${i + 1}`, "post", `p${i + 1}`),
      );
      entities.set("post", manyPosts);
      templates.push({
        name: "blog:post-list",
        pluginId: "blog",
        schema: z.object({}),
        renderers: {},
      });

      const seenRequests: ListEntitiesRequest[] = [];
      const scopedServices: DynamicRouteGeneratorServices = {
        logger: createSilentLogger("vis-paginated"),
        entityService: {
          getEntityTypes: (): string[] => entityTypes,
          listEntities: async (
            req: ListEntitiesRequest,
          ): Promise<BaseEntity[]> => {
            seenRequests.push(req);
            return entities.get(req.entityType) ?? [];
          },
        },
        listViewTemplateNames: (): string[] =>
          templates.map((template) => template.name),
      };

      const scopedGenerator = new DynamicRouteGenerator(
        scopedServices,
        routeRegistry,
        undefined,
        { visibilityScope: "public" },
      );

      await scopedGenerator.generateEntityRoutes();

      expect(seenRequests.length).toBeGreaterThan(0);
      for (const req of seenRequests) {
        expect(req.options?.filter?.visibilityScope).toBe("public");
      }
    });

    test("passes publishedOnly with visibilityScope when configured", async () => {
      entityTypes.push("post");
      entities.set("post", [createMockEntity("p1", "post", "p1")]);
      templates.push(
        {
          name: "blog:post-list",
          pluginId: "blog",
          schema: z.object({}),
          renderers: {},
        },
        {
          name: "blog:post-detail",
          pluginId: "blog",
          schema: z.object({}),
          renderers: {},
        },
      );

      const seenRequests: ListEntitiesRequest[] = [];
      const scopedServices: DynamicRouteGeneratorServices = {
        logger: createSilentLogger("vis-published"),
        entityService: {
          getEntityTypes: (): string[] => entityTypes,
          listEntities: async (
            req: ListEntitiesRequest,
          ): Promise<BaseEntity[]> => {
            seenRequests.push(req);
            return entities.get(req.entityType) ?? [];
          },
        },
        listViewTemplateNames: (): string[] =>
          templates.map((template) => template.name),
      };

      const scopedGenerator = new DynamicRouteGenerator(
        scopedServices,
        routeRegistry,
        undefined,
        { visibilityScope: "public", publishedOnly: true },
      );

      await scopedGenerator.generateEntityRoutes();

      expect(seenRequests.length).toBeGreaterThan(0);
      for (const req of seenRequests) {
        expect(req.options?.filter?.visibilityScope).toBe("public");
        expect(req.options?.publishedOnly).toBe(true);
      }
    });

    test("drops entities the service leaks above the configured scope", async () => {
      entityTypes.push("post");
      // Simulate a service that fails to filter: it returns a restricted
      // entity even though the build requested public-only content.
      entities.set("post", [
        createMockEntity("public-post", "post", "public-post"),
        {
          ...createMockEntity("secret-post", "post", "secret-post"),
          visibility: "restricted",
        },
      ]);
      templates.push(
        {
          name: "blog:post-list",
          pluginId: "blog",
          schema: z.object({}),
          renderers: {},
        },
        {
          name: "blog:post-detail",
          pluginId: "blog",
          schema: z.object({}),
          renderers: {},
        },
      );

      const scopedGenerator = new DynamicRouteGenerator(
        services,
        routeRegistry,
        undefined,
        { visibilityScope: "public" },
      );

      await scopedGenerator.generateEntityRoutes();

      expect(routeRegistry.get("/posts/public-post")).toBeDefined();
      expect(routeRegistry.get("/posts/secret-post")).toBeUndefined();
    });

    test("does not add visibilityScope when none configured", async () => {
      entityTypes.push("post");
      entities.set("post", [createMockEntity("p1", "post", "p1")]);
      templates.push(
        {
          name: "blog:post-list",
          pluginId: "blog",
          schema: z.object({}),
          renderers: {},
        },
        {
          name: "blog:post-detail",
          pluginId: "blog",
          schema: z.object({}),
          renderers: {},
        },
      );

      const seenRequests: ListEntitiesRequest[] = [];
      const unscopedServices: DynamicRouteGeneratorServices = {
        logger: createSilentLogger("vis-unscoped"),
        entityService: {
          getEntityTypes: (): string[] => entityTypes,
          listEntities: async (
            req: ListEntitiesRequest,
          ): Promise<BaseEntity[]> => {
            seenRequests.push(req);
            return entities.get(req.entityType) ?? [];
          },
        },
        listViewTemplateNames: (): string[] =>
          templates.map((template) => template.name),
      };

      const unscopedGenerator = new DynamicRouteGenerator(
        unscopedServices,
        routeRegistry,
      );

      await unscopedGenerator.generateEntityRoutes();

      expect(seenRequests.length).toBeGreaterThan(0);
      for (const req of seenRequests) {
        expect(req.options?.filter?.visibilityScope).toBeUndefined();
      }
    });
  });

  describe("pluralization", () => {
    test("should correctly pluralize entity types in paths", async () => {
      const testCases = [
        { entity: "topic", expected: "/topics" },
        { entity: "category", expected: "/categories" },
        { entity: "class", expected: "/classes" },
        { entity: "box", expected: "/boxes" },
        { entity: "match", expected: "/matches" },
      ];

      for (const { entity, expected } of testCases) {
        const testLogger = createSilentLogger("test");
        const testRegistry = new RouteRegistry(testLogger);

        const testTemplates: TestViewTemplate[] = [
          {
            name: `test:${entity}-list`,
            pluginId: "test",
            schema: z.object({}),
            renderers: {},
          },
          {
            name: `test:${entity}-detail`,
            pluginId: "test",
            schema: z.object({}),
            renderers: {},
          },
        ];
        const testServices: DynamicRouteGeneratorServices = {
          logger: testLogger,
          entityService: {
            getEntityTypes: () => [entity],
            listEntities: async (): Promise<BaseEntity[]> => [],
          },
          listViewTemplateNames: () =>
            testTemplates.map((template) => template.name),
        };

        const testGenerator = new DynamicRouteGenerator(
          testServices,
          testRegistry,
        );

        await testGenerator.generateEntityRoutes();

        expect(testRegistry.get(expected)).toMatchObject({
          id: `${entity}-index`,
          path: expected,
          sourceEntityType: entity,
        });
      }
    });
  });

  describe("template matching", () => {
    test("should match templates without plugin prefix", async () => {
      entityTypes.push("topic");
      templates.push(
        {
          name: "topic-list",
          pluginId: "topics",
          schema: z.object({}),
          renderers: {},
        },
        {
          name: "topic-detail",
          pluginId: "topics",
          schema: z.object({}),
          renderers: {},
        },
      );

      await generator.generateEntityRoutes();
      expect(routeRegistry.size()).toBe(1); // Just index route since no entities
    });

    test("should prefer templates with plugin prefix", async () => {
      entityTypes.push("topic");
      templates.push(
        {
          name: "topic-list",
          pluginId: "old-plugin",
          schema: z.object({}),
          renderers: {},
        },
        {
          name: "new-plugin:topic-list",
          pluginId: "new-plugin",
          schema: z.object({}),
          renderers: {},
        },
        {
          name: "new-plugin:topic-detail",
          pluginId: "new-plugin",
          schema: z.object({}),
          renderers: {},
        },
      );

      await generator.generateEntityRoutes();

      const route = routeRegistry.get("/topics");
      expect(route).toBeDefined();
      expect(route?.sections[0]?.template).toBe("new-plugin:topic-list");
    });
  });

  describe("entity route config", () => {
    test("should use custom label with default pluralName", async () => {
      // Set up entity type
      entityTypes.push("post");
      entities.set("post", [createMockEntity("essay-1", "post", "essay-1")]);

      // Set up templates
      templates.push(
        {
          name: "blog:post-list",
          pluginId: "blog",
          schema: z.object({}),
          renderers: {},
        },
        {
          name: "blog:post-detail",
          pluginId: "blog",
          schema: z.object({}),
          renderers: {},
        },
      );

      // Create generator with entity route config
      const configuredGenerator = new DynamicRouteGenerator(
        services,
        routeRegistry,
        {
          post: { label: "Essay" }, // pluralName defaults to 'essays'
        },
      );

      await configuredGenerator.generateEntityRoutes();

      // Should create routes at /essays (not /posts)
      const indexRoute = routeRegistry.get("/essays");
      expect(indexRoute).toBeDefined();
      expect(indexRoute?.title).toBe("Essays");
      expect(indexRoute?.navigation?.label).toBe("Essays");

      // Detail route should also use /essays
      const detailRoute = routeRegistry.get("/essays/essay-1");
      expect(detailRoute).toBeDefined();
    });

    test("should use custom label with explicit pluralName", async () => {
      entityTypes.push("deck");
      entities.set("deck", [createMockEntity("deck-1", "deck", "deck-1")]);

      templates.push(
        {
          name: "decks:deck-list",
          pluginId: "decks",
          schema: z.object({}),
          renderers: {},
        },
        {
          name: "decks:deck-detail",
          pluginId: "decks",
          schema: z.object({}),
          renderers: {},
        },
      );

      // Explicit pluralName override
      const configuredGenerator = new DynamicRouteGenerator(
        services,
        routeRegistry,
        {
          deck: { label: "Presentation", pluralName: "talks" },
        },
      );

      await configuredGenerator.generateEntityRoutes();

      // Should use explicit pluralName
      const indexRoute = routeRegistry.get("/talks");
      expect(indexRoute).toBeDefined();
      expect(indexRoute?.title).toBe("Presentations");
      expect(indexRoute?.navigation?.label).toBe("Presentations");

      const detailRoute = routeRegistry.get("/talks/deck-1");
      expect(detailRoute).toBeDefined();
    });

    test("names a type's index in the menu as its site says, keeping its title", async () => {
      entityTypes.push("deck");
      entities.set("deck", [createMockEntity("deck-1", "deck", "deck-1")]);
      templates.push({
        name: "decks:deck-list",
        pluginId: "decks",
        schema: z.object({}),
        renderers: {},
      });

      for (const paginate of [true, false]) {
        const configuredGenerator = new DynamicRouteGenerator(
          services,
          routeRegistry,
          {
            deck: {
              label: "Presentation",
              paginate,
              navigation: { label: "Gallery", priority: 20 },
            },
          },
        );
        await configuredGenerator.generateEntityRoutes();

        const indexRoute = routeRegistry.get("/presentations");
        expect(indexRoute?.navigation?.label).toBe("Gallery");
        expect(indexRoute?.navigation?.priority).toBe(20);
        expect(indexRoute?.title).toBe("Presentations");
        expect(indexRoute?.pageLabel).toBe("Presentations");
      }
    });

    test("should handle mixed configured and non-configured entity types", async () => {
      entityTypes.push("post", "topic");
      entities.set("post", [createMockEntity("post-1", "post", "post-1")]);
      entities.set("topic", [createMockEntity("topic-1", "topic", "topic-1")]);

      templates.push(
        {
          name: "blog:post-list",
          pluginId: "blog",
          schema: z.object({}),
          renderers: {},
        },
        {
          name: "blog:post-detail",
          pluginId: "blog",
          schema: z.object({}),
          renderers: {},
        },
        {
          name: "topics:topic-list",
          pluginId: "topics",
          schema: z.object({}),
          renderers: {},
        },
        {
          name: "topics:topic-detail",
          pluginId: "topics",
          schema: z.object({}),
          renderers: {},
        },
      );

      // Only configure post, leave topic as default
      const configuredGenerator = new DynamicRouteGenerator(
        services,
        routeRegistry,
        {
          post: { label: "Essay" },
        },
      );

      await configuredGenerator.generateEntityRoutes();

      // Configured entity (post -> essays)
      const essaysRoute = routeRegistry.get("/essays");
      expect(essaysRoute).toBeDefined();
      expect(essaysRoute?.navigation?.label).toBe("Essays");

      // Non-configured entity (topic -> topics, auto-generated)
      const topicsRoute = routeRegistry.get("/topics");
      expect(topicsRoute).toBeDefined();
      expect(topicsRoute?.navigation?.label).toBe("Topics");

      // Detail routes
      expect(routeRegistry.get("/essays/post-1")).toBeDefined();
      expect(routeRegistry.get("/topics/topic-1")).toBeDefined();
    });

    test("should maintain backward compatibility without config", async () => {
      entityTypes.push("post");
      entities.set("post", [createMockEntity("post-1", "post", "post-1")]);

      templates.push(
        {
          name: "blog:post-list",
          pluginId: "blog",
          schema: z.object({}),
          renderers: {},
        },
        {
          name: "blog:post-detail",
          pluginId: "blog",
          schema: z.object({}),
          renderers: {},
        },
      );

      // No entity route config (undefined)
      const defaultGenerator = new DynamicRouteGenerator(
        services,
        routeRegistry,
        undefined,
      );

      await defaultGenerator.generateEntityRoutes();

      // Should use auto-generated values
      const indexRoute = routeRegistry.get("/posts");
      expect(indexRoute).toBeDefined();
      expect(indexRoute?.navigation?.label).toBe("Posts");
      expect(indexRoute?.pageLabel).toBe("Posts");

      const detailRoute = routeRegistry.get("/posts/post-1");
      expect(detailRoute).toBeDefined();
    });
  });

  describe("pagination", () => {
    test("should generate paginated routes by default", async () => {
      entityTypes.push("post");
      // Create 15 entities to trigger multiple pages with default pageSize of 10
      const posts = Array.from({ length: 15 }, (_, i) =>
        createMockEntity(`post-${i + 1}`, "post", `post-${i + 1}`),
      );
      entities.set("post", posts);

      templates.push({
        name: "blog:post-list",
        pluginId: "blog",
        schema: z.object({}),
        renderers: {},
      });

      await generator.generateEntityRoutes();

      // Should have 2 paginated list routes (15 items / 10 per page = 2 pages)
      const page1Route = routeRegistry.get("/posts");
      expect(page1Route).toBeDefined();
      expect(page1Route?.id).toBe("post-index");
      expect(page1Route?.title).toBe("Posts");
      expect(page1Route?.pageLabel).toBe("Posts");
      expect(page1Route?.sections[0]?.dataQuery?.query?.["page"]).toBe(1);
      expect(page1Route?.sections[0]?.dataQuery?.query?.["pageSize"]).toBe(10);

      const page2Route = routeRegistry.get("/posts/page/2");
      expect(page2Route).toBeDefined();
      expect(page2Route?.id).toBe("post-index-page-2");
      expect(page2Route?.title).toBe("Posts - Page 2");
      expect(page2Route?.pageLabel).toBe("Posts");
      expect(page2Route?.sections[0]?.dataQuery?.query?.["page"]).toBe(2);
    });

    test("should only show navigation on first page", async () => {
      entityTypes.push("post");
      const posts = Array.from({ length: 15 }, (_, i) =>
        createMockEntity(`post-${i + 1}`, "post", `post-${i + 1}`),
      );
      entities.set("post", posts);

      templates.push({
        name: "blog:post-list",
        pluginId: "blog",
        schema: z.object({}),
        renderers: {},
      });

      await generator.generateEntityRoutes();

      const page1Route = routeRegistry.get("/posts");
      expect(page1Route?.navigation?.show).toBe(true);

      const page2Route = expectDefined(
        routeRegistry.get("/posts/page/2"),
        "/posts/page/2 route",
      );
      expect(page2Route.navigation).toBeUndefined();
    });

    test("should include baseUrl in paginated route data query", async () => {
      entityTypes.push("post");
      const posts = Array.from({ length: 15 }, (_, i) =>
        createMockEntity(`post-${i + 1}`, "post", `post-${i + 1}`),
      );
      entities.set("post", posts);

      templates.push({
        name: "blog:post-list",
        pluginId: "blog",
        schema: z.object({}),
        renderers: {},
      });

      await generator.generateEntityRoutes();

      const page1Route = routeRegistry.get("/posts");
      expect(page1Route?.sections[0]?.dataQuery?.query?.["baseUrl"]).toBe(
        "/posts",
      );

      const page2Route = routeRegistry.get("/posts/page/2");
      expect(page2Route?.sections[0]?.dataQuery?.query?.["baseUrl"]).toBe(
        "/posts",
      );
    });

    test("should respect custom pageSize in config", async () => {
      entityTypes.push("post");
      // Create 10 entities, with pageSize of 3 = 4 pages
      const posts = Array.from({ length: 10 }, (_, i) =>
        createMockEntity(`post-${i + 1}`, "post", `post-${i + 1}`),
      );
      entities.set("post", posts);

      templates.push({
        name: "blog:post-list",
        pluginId: "blog",
        schema: z.object({}),
        renderers: {},
      });

      const configuredGenerator = new DynamicRouteGenerator(
        services,
        routeRegistry,
        {
          post: { label: "Essay", pageSize: 3 },
        },
      );

      await configuredGenerator.generateEntityRoutes();

      // Should have 4 pages (10 items / 3 per page)
      expect(routeRegistry.get("/essays")).toBeDefined();
      expect(routeRegistry.get("/essays/page/2")).toBeDefined();
      expect(routeRegistry.get("/essays/page/3")).toBeDefined();
      expect(routeRegistry.get("/essays/page/4")).toBeDefined();
      expect(routeRegistry.get("/essays/page/5")).toBeUndefined();

      // Verify pageSize in data query
      const page1Route = routeRegistry.get("/essays");
      expect(page1Route?.sections[0]?.dataQuery?.query?.["pageSize"]).toBe(3);
    });

    test("should disable pagination when paginate is false", async () => {
      entityTypes.push("post");
      const posts = Array.from({ length: 15 }, (_, i) =>
        createMockEntity(`post-${i + 1}`, "post", `post-${i + 1}`),
      );
      entities.set("post", posts);

      templates.push({
        name: "blog:post-list",
        pluginId: "blog",
        schema: z.object({}),
        renderers: {},
      });

      const configuredGenerator = new DynamicRouteGenerator(
        services,
        routeRegistry,
        {
          post: { label: "Essay", paginate: false },
        },
      );

      await configuredGenerator.generateEntityRoutes();

      // A single index route that lists every entity instead of pages
      expect(routeRegistry.get("/essays")).toBeDefined();
      expect(routeRegistry.get("/essays/page/2")).toBeUndefined();

      const indexRoute = routeRegistry.get("/essays");
      expect(indexRoute?.sections[0]?.dataQuery?.query?.["limit"]).toBe(15);
      expect(
        indexRoute?.sections[0]?.dataQuery?.query?.["page"],
      ).toBeUndefined();
    });

    test("an unpaginated index lists more than a hundred entities", async () => {
      entityTypes.push("book");
      entities.set(
        "book",
        Array.from({ length: 117 }, (_, i) =>
          createMockEntity(`book-${i + 1}`, "book"),
        ),
      );
      templates.push({
        name: "book:book-list",
        pluginId: "book",
        schema: z.object({}),
        renderers: {},
      });

      await new DynamicRouteGenerator(services, routeRegistry, {
        book: { label: "Book", paginate: false },
      }).generateEntityRoutes();

      const indexRoute = routeRegistry.get("/books");
      expect(indexRoute?.sections[0]?.dataQuery?.query?.["limit"]).toBe(117);
    });

    test("an unpaginated index of no entities still asks for a page", async () => {
      entityTypes.push("book");
      entities.set("book", []);
      templates.push({
        name: "book:book-list",
        pluginId: "book",
        schema: z.object({}),
        renderers: {},
      });

      await new DynamicRouteGenerator(services, routeRegistry, {
        book: { label: "Book", paginate: false },
      }).generateEntityRoutes();

      const indexRoute = routeRegistry.get("/books");
      expect(indexRoute?.sections[0]?.dataQuery?.query?.["limit"]).toBe(1);
    });

    test("should generate single page when entities fit in one page", async () => {
      entityTypes.push("post");
      // Only 5 entities with default pageSize of 10
      const posts = Array.from({ length: 5 }, (_, i) =>
        createMockEntity(`post-${i + 1}`, "post", `post-${i + 1}`),
      );
      entities.set("post", posts);

      templates.push({
        name: "blog:post-list",
        pluginId: "blog",
        schema: z.object({}),
        renderers: {},
      });

      await generator.generateEntityRoutes();

      // Should only have page 1
      expect(routeRegistry.get("/posts")).toBeDefined();
      expect(routeRegistry.get("/posts/page/2")).toBeUndefined();
    });

    test("should generate at least one page even with zero entities", async () => {
      entityTypes.push("post");
      entities.set("post", []);

      templates.push({
        name: "blog:post-list",
        pluginId: "blog",
        schema: z.object({}),
        renderers: {},
      });

      await generator.generateEntityRoutes();

      // Should still create page 1
      expect(routeRegistry.get("/posts")).toBeDefined();
      expect(routeRegistry.get("/posts/page/2")).toBeUndefined();
    });

    test("should not match 'social-post-list' template when looking for 'post' entity type", async () => {
      // Regression test: template matching should be exact, not suffix-based
      // "social-post-list" ends with "post-list" but should NOT match entity type "post"
      entityTypes.push("post", "social-post");
      entities.set("post", [createMockEntity("my-post", "post", "my-post")]);
      entities.set("social-post", [
        createMockEntity("tweet-1", "social-post", "tweet-1"),
      ]);

      // Register both templates - social-post-list could incorrectly match "post"
      // if using simple endsWith() check
      templates.push(
        {
          name: "blog:post-list",
          pluginId: "blog",
          schema: z.object({}),
          renderers: {},
        },
        {
          name: "blog:post-detail",
          pluginId: "blog",
          schema: z.object({}),
          renderers: {},
        },
        {
          name: "social-media:social-post-list",
          pluginId: "social-media",
          schema: z.object({}),
          renderers: {},
        },
        {
          name: "social-media:social-post-detail",
          pluginId: "social-media",
          schema: z.object({}),
          renderers: {},
        },
      );

      await generator.generateEntityRoutes();

      // Verify "post" routes use the correct template
      const postIndexRoute = routeRegistry.get("/posts");
      expect(postIndexRoute).toBeDefined();
      expect(postIndexRoute?.sections[0]?.template).toBe("blog:post-list");

      const postDetailRoute = routeRegistry.get("/posts/my-post");
      expect(postDetailRoute).toBeDefined();
      expect(postDetailRoute?.sections[0]?.template).toBe("blog:post-detail");

      // Verify "social-post" routes use the correct template
      const socialPostIndexRoute = routeRegistry.get("/social-posts");
      expect(socialPostIndexRoute).toBeDefined();
      expect(socialPostIndexRoute?.sections[0]?.template).toBe(
        "social-media:social-post-list",
      );

      const socialPostDetailRoute = routeRegistry.get("/social-posts/tweet-1");
      expect(socialPostDetailRoute).toBeDefined();
      expect(socialPostDetailRoute?.sections[0]?.template).toBe(
        "social-media:social-post-detail",
      );
    });
  });

  describe("listing a large type", () => {
    const sections = Array.from({ length: 2500 }, (_, i) =>
      createMockEntity(`section-${i}`, "book-section", `book/${i + 1}`),
    );
    let requests: ListEntitiesRequest[];
    let registeredWhenLastPageAsked: number | undefined;

    beforeEach(() => {
      requests = [];
      registeredWhenLastPageAsked = undefined;
      entityTypes.push("book-section");
      templates.push({
        name: "book:book-section-detail",
        pluginId: "book",
        schema: z.object({}),
        renderers: {},
      });
      services.entityService.listEntities = async (
        request,
      ): Promise<BaseEntity[]> => {
        requests.push(request);
        const offset = request.options?.offset ?? 0;
        const limit = request.options?.limit ?? sections.length;
        if (offset + limit >= sections.length) {
          registeredWhenLastPageAsked ??= routeRegistry.size();
        }
        return sections.slice(offset, offset + limit);
      };
    });

    test("registers every entity's route, a page of entities at a time", async () => {
      await generator.generateEntityRoutes();

      expect(routeRegistry.size()).toBe(2500);
      expect(routeRegistry.get("/book-sections/book/2500")).toBeDefined();
      expect(requests.length).toBe(3);
      expect(
        requests.every((request) => (request.options?.limit ?? 0) <= 1000),
      ).toBe(true);
      // Routes of earlier pages exist before the last page is read: no page
      // is held back until the whole type is listed.
      expect(registeredWhenLastPageAsked).toBe(2000);
    });

    test("counts an unpaginated index a page at a time, before its entries", async () => {
      templates.push({
        name: "book:book-section-list",
        pluginId: "book",
        schema: z.object({}),
        renderers: {},
      });

      await new DynamicRouteGenerator(services, routeRegistry, {
        "book-section": { label: "Section", paginate: false },
      }).generateEntityRoutes();

      const [index] = routeRegistry.list();
      expect(index?.path).toBe("/sections");
      expect(index?.sections[0]?.dataQuery?.query?.["limit"]).toBe(2500);
      expect(routeRegistry.size()).toBe(2501);
      expect(
        requests.every((request) => (request.options?.limit ?? 0) <= 1000),
      ).toBe(true);
    });
  });
});
