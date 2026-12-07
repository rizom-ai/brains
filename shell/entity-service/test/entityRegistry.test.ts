import { createTestEntity } from "../src/test/index";
import { describe, expect, test, beforeEach } from "bun:test";
import type {
  CreateCheck,
  CreateExecutionContext,
  CreateInput,
  CreateInterceptionResult,
  UploadSaveHandler,
} from "../src/types";
import { z } from "@brains/utils/zod";
import { EntityRegistry } from "../src/entityRegistry";
import { baseEntitySchema, type EntityAdapter } from "../src/types";
import { BaseEntityAdapter } from "../src/adapters/base-entity-adapter";
import { createSilentLogger } from "@brains/test-utils";
import { createId } from "@brains/utils/id";
import { type Logger } from "@brains/utils/logger";
import {
  generateMarkdown,
  readMarkdownFrontmatter,
} from "@brains/utils/markdown-frontmatter";

const noteSchema = baseEntitySchema.extend({
  entityType: z.literal("note"),
  title: z.string(),
  tags: z.array(z.string()),
  category: z.string(),
});

type Note = z.infer<typeof noteSchema>;

type CreateNoteInput = Omit<
  z.input<typeof noteSchema>,
  "id" | "created" | "updated" | "entityType" | "metadata" | "contentHash"
> & {
  id?: string;
  created?: string;
  updated?: string;
  metadata?: Record<string, unknown>;
};

function createNote(input: CreateNoteInput): Note {
  const { visibility, ...rest } = input;
  return createTestEntity<Note>("note", {
    ...rest,
    ...(visibility !== undefined ? { visibility } : {}),
    metadata: input.metadata ?? {},
  });
}

const markdownParseSchema = z
  .object({
    id: z.string().optional(),
    title: z.string().optional(),
    category: z.string().default("general"),
    tags: z.array(z.string()).default([]),
    created: z.string().datetime().optional(),
    updated: z.string().datetime().optional(),
    entityType: z.literal("note").optional(),
  })
  .default({
    category: "",
    tags: [],
  });

class NoteAdapter extends BaseEntityAdapter<Note> {
  constructor(entityType = "note") {
    super({
      entityType,
      purpose: "Test note entity for unit tests.",
      schema: noteSchema,
      frontmatterSchema: z.object({
        category: z.string().default("general"),
        tags: z.array(z.string()).default([]),
      }),
    });
  }

  public fromMarkdown(markdown: string): Partial<Note> {
    const { data, content } = readMarkdownFrontmatter(markdown);
    const frontmatter = markdownParseSchema.parse(data);

    let title = frontmatter.title;
    let noteContent = content.trim();

    if (!title && content.trim().startsWith("# ")) {
      const lines = content.trim().split("\n");
      const titleLine = lines[0];
      if (titleLine) {
        const titleMatch = titleLine.match(/^#\s+(.+?)(?:\s+\[.*\])?\s*$/);
        title = titleMatch?.[1] ?? titleLine.substring(2).trim();
      }

      const contentStartIndex = lines.findIndex(
        (line, i) => i > 0 && line.trim() !== "",
      );
      noteContent =
        contentStartIndex > 0
          ? lines.slice(contentStartIndex).join("\n").trim()
          : "";
    }

    if (frontmatter.title && content.trim().startsWith("# ")) {
      const lines = content.trim().split("\n");
      const contentStartIndex = lines.findIndex(
        (line, i) => i > 0 && line.trim() !== "",
      );
      noteContent =
        contentStartIndex > 0
          ? lines.slice(contentStartIndex).join("\n").trim()
          : "";
    }

    let category: string = frontmatter.category;
    if (category === "general" && title) {
      const categoryMatch = title.match(/\[([^\]]+)\]$/);
      if (categoryMatch) {
        category = categoryMatch[1] ?? "general";
      }
    }

    const result: Partial<Note> = { content: noteContent };

    if (category && category !== "general") {
      result.category = category;
    }

    return result;
  }

  public override extractMetadata(entity: Note): Record<string, unknown> {
    return {
      id: entity.id,
      title: entity.title,
      tags: entity.tags,
      category: entity.category,
      created: entity.created,
      updated: entity.updated,
      entityType: entity.entityType,
    };
  }

  public override parseFrontMatter<TFrontmatter>(
    markdown: string,
    schema: { parse(data: unknown): TFrontmatter },
  ): TFrontmatter {
    const { data } = readMarkdownFrontmatter(markdown);
    return schema.parse(data);
  }

  public override generateFrontMatter(entity: Note): string {
    const metadata = this.extractMetadata(entity);
    const yamlOutput = generateMarkdown(metadata, "");
    return yamlOutput.split("\n\n")[0] ?? "---\n---";
  }

  public override toMarkdown(entity: Note): string {
    const frontmatter = {
      title: entity.title,
      tags: entity.tags,
      category: entity.category,
    };
    return generateMarkdown(frontmatter, entity.content);
  }
}

describe("EntityRegistry", (): void => {
  let logger: Logger;
  let registry: EntityRegistry;
  let adapter: NoteAdapter;

  beforeEach((): void => {
    logger = createSilentLogger();
    registry = EntityRegistry.createFresh(logger);
    adapter = new NoteAdapter();

    registry.registerEntityType("note", noteSchema, adapter);
  });

  test("entity lifecycle - register, validate, and retrieve entities", (): void => {
    expect(registry.hasEntityType("note")).toBe(true);
    expect(registry.getAllEntityTypes()).toContain("note");

    const entityData = createTestEntity<Note>("note", {
      title: "Test Note",
      content: "This is a test note content.",
      tags: ["test", "registry"],
      category: "testing",
    });

    const validatedEntity = registry.validateEntity("note", entityData);
    expect(validatedEntity).toMatchObject({
      id: entityData.id,
      title: "Test Note",
      entityType: "note",
      category: "testing",
    });

    const completeNote = createNote({
      id: entityData.id,
      title: entityData.title,
      content: entityData.content,
      created: entityData.created,
      updated: entityData.updated,
      tags: entityData.tags,
      category: entityData.category,
    });

    const retrievedAdapter = registry.getAdapter("note");
    const markdown = retrievedAdapter.toMarkdown(completeNote);
    expect(markdown).toContain("title: Test Note");
    expect(markdown).toContain("category: testing");
    expect(markdown).toContain("This is a test note content.");

    const parsedContent = retrievedAdapter.fromMarkdown(markdown);
    expect(parsedContent.content).toBe("This is a test note content.");
  });

  test("validation with missing required fields should throw", (): void => {
    const invalidEntity = {
      id: createId(),
      entityType: "note",
    };

    expect(() => {
      registry.validateEntity("note", invalidEntity);
    }).toThrow();
  });

  test("unregistered entity type should throw", (): void => {
    expect(() => {
      registry.validateEntity("unknown", {});
    }).toThrow();
  });

  test("a type name a link could take for a brain is refused", (): void => {
    for (const name of ["yeehaa.io", "@note", "Note", "2note", "post/draft"]) {
      expect(() => {
        registry.registerEntityType(name, noteSchema, adapter);
      }).toThrow("lowercase");
    }
  });

  test("duplicate entity type registration should throw", (): void => {
    expect(() => {
      registry.registerEntityType("note", noteSchema, adapter);
    }).toThrow();
  });

  test("unregister entity type removes its registration state", (): void => {
    registry.registerCreateInterceptor("note", async (input) => ({
      kind: "continue",
      input,
    }));
    registry.registerCreateCheck("note", async () => ({ kind: "ready" }));
    registry.registerGenerationEnqueuer("note", async () => "job-1");

    registry.unregisterEntityType("note");

    expect(registry.hasEntityType("note")).toBe(false);
    expect(registry.getCreateInterceptor("note")).toBeUndefined();
    expect(registry.getCreateCheck("note")).toBeUndefined();
    expect(registry.getGenerationEnqueuer("note")).toBeUndefined();
    expect(() => registry.getAdapter("note")).toThrow();
  });

  test("get schema and adapter for registered type", (): void => {
    const schema = registry.getSchema("note");
    expect(schema).toBeDefined();

    const retrievedAdapter = registry.getAdapter("note");
    expect(retrievedAdapter).toBe(adapter);
  });

  test("adapter fromMarkdown should parse frontmatter correctly", (): void => {
    const markdownWithFrontmatter = `---
category: "testing"
---

This note has frontmatter metadata.`;

    const retrievedAdapter = registry.getAdapter("note");
    const parsedContent = noteSchema
      .partial()
      .parse(retrievedAdapter.fromMarkdown(markdownWithFrontmatter));

    expect(parsedContent.content).toBe("This note has frontmatter metadata.");
    expect(parsedContent.category).toBe("testing");
  });

  test("registerCreateInterceptor stores and retrieves interceptor by entity type", async (): Promise<void> => {
    const interceptor = async (
      input: CreateInput,
      _executionContext: CreateExecutionContext,
    ): Promise<CreateInterceptionResult> => ({
      kind: "continue",
      input: { ...input, title: "rewritten" },
    });

    registry.registerCreateInterceptor("note", interceptor);

    const retrieved = registry.getCreateInterceptor("note");
    expect(retrieved).toBe(interceptor);

    const result = await retrieved?.(
      { entityType: "note", title: "original" },
      {
        interfaceType: "test",
        actor: { kind: "user", userId: "test-user" },
      },
    );
    expect(result).toEqual({
      kind: "continue",
      input: { entityType: "note", title: "rewritten" },
    });
  });

  test("getCreateInterceptor returns undefined when none is registered", (): void => {
    expect(registry.getCreateInterceptor("unknown")).toBeUndefined();
  });

  test("registerCreateCheck stores and retrieves the check by entity type", (): void => {
    const check: CreateCheck = async () => ({
      kind: "question",
      asks: "fields",
      question: "Which year did this project begin?",
      answerWith: "Pass the answer as fields { year }.",
    });

    registry.registerCreateCheck("note", check);

    expect(registry.getCreateCheck("note")).toBe(check);
    expect(registry.getCreateCheck("unknown")).toBeUndefined();
  });

  test("registerGenerationEnqueuer stores and retrieves the type's enqueuer", (): void => {
    const enqueue = async (): Promise<string> => "job-1";

    registry.registerGenerationEnqueuer("note", enqueue);

    expect(registry.getGenerationEnqueuer("note")).toBe(enqueue);
    expect(registry.getGenerationEnqueuer("unknown")).toBeUndefined();
  });

  test("registerUploadSaveHandler stores exact and wildcard media handlers", (): void => {
    const documentHandler: UploadSaveHandler = async () => ({
      success: true,
      data: { entityId: "doc", status: "created" },
    });
    const imageHandler: UploadSaveHandler = async () => ({
      success: true,
      data: { entityId: "img", status: "created" },
    });

    registry.registerUploadSaveHandler({
      entityType: "document",
      mediaTypes: ["application/pdf"],
      handler: documentHandler,
    });
    registry.registerUploadSaveHandler({
      entityType: "image",
      mediaTypes: ["image/*"],
      handler: imageHandler,
    });

    expect(registry.getUploadSaveHandler("application/pdf")?.handler).toBe(
      documentHandler,
    );
    expect(registry.getUploadSaveHandler("image/png")?.handler).toBe(
      imageHandler,
    );
    expect(registry.getUploadSaveHandler("application/zip")).toBeUndefined();
  });

  test("registerUploadSaveHandler replaces prior handler for the same entity type", (): void => {
    const oldHandler: UploadSaveHandler = async () => ({
      success: true,
      data: { entityId: "old", status: "created" },
    });
    const newHandler: UploadSaveHandler = async () => ({
      success: true,
      data: { entityId: "new", status: "created" },
    });

    registry.registerUploadSaveHandler({
      entityType: "document",
      mediaTypes: ["application/pdf"],
      handler: oldHandler,
    });
    registry.registerUploadSaveHandler({
      entityType: "document",
      mediaTypes: ["application/x-pdf"],
      handler: newHandler,
    });

    expect(registry.getUploadSaveHandler("application/pdf")).toBeUndefined();
    expect(registry.getUploadSaveHandler("application/x-pdf")?.handler).toBe(
      newHandler,
    );
  });

  test("registerPersistValidator stores and retrieves validator by entity type", (): void => {
    const validator = async (): Promise<void> => {};
    registry.registerPersistValidator("note", validator);
    expect(registry.getPersistValidator("note")).toBe(validator);
  });

  test("getPersistValidator returns undefined when none is registered", (): void => {
    expect(registry.getPersistValidator("unknown")).toBeUndefined();
  });

  describe("entity type config", () => {
    test("registerEntityType with config stores weight", (): void => {
      const freshRegistry = EntityRegistry.createFresh(logger);
      freshRegistry.registerEntityType("note", noteSchema, adapter, {
        weight: 2.0,
      });

      const config = freshRegistry.getEntityTypeConfig("note");
      expect(config.weight).toBe(2.0);
    });

    test("registerEntityType without config uses default", (): void => {
      const config = registry.getEntityTypeConfig("note");
      expect(config.weight).toBeUndefined();
    });

    test("getEntityTypeConfig for unregistered type returns empty config", (): void => {
      const config = registry.getEntityTypeConfig("unknown");
      expect(config).toEqual({});
    });

    test("getWeightMap returns weights for all types with non-default weights", (): void => {
      const freshRegistry = EntityRegistry.createFresh(logger);
      freshRegistry.registerEntityType("note", noteSchema, adapter, {
        weight: 2.0,
      });

      const postAdapter = new NoteAdapter("post");
      const postSchema = noteSchema.extend({
        entityType: z.literal("post"),
      });

      freshRegistry.registerEntityType("post", postSchema, postAdapter, {
        weight: 1.5,
      });

      const weightMap = freshRegistry.getWeightMap();
      expect(weightMap).toEqual({ note: 2.0, post: 1.5 });
    });

    test("getWeightMap excludes types without weight config", (): void => {
      const freshRegistry = EntityRegistry.createFresh(logger);
      freshRegistry.registerEntityType("note", noteSchema, adapter);

      const postAdapter = new NoteAdapter("post");
      const postSchema = noteSchema.extend({
        entityType: z.literal("post"),
      });

      freshRegistry.registerEntityType("post", postSchema, postAdapter, {
        weight: 1.5,
      });

      const weightMap = freshRegistry.getWeightMap();
      expect(weightMap).toEqual({ post: 1.5 });
      expect(weightMap["note"]).toBeUndefined();
    });

    test("getWeightMap returns empty object when no weights configured", (): void => {
      const weightMap = registry.getWeightMap();
      expect(weightMap).toEqual({});
    });
  });

  describe("containment", () => {
    const sectionAdapter = new NoteAdapter("section");
    const sectionSchema = noteSchema.extend({
      entityType: z.literal("section"),
    });

    test("records the type a contained type lives in", (): void => {
      const freshRegistry = EntityRegistry.createFresh(logger);
      freshRegistry.registerEntityType("note", noteSchema, adapter);
      freshRegistry.registerEntityType(
        "section",
        sectionSchema,
        sectionAdapter,
        {
          containedIn: "note",
        },
      );

      expect(freshRegistry.getEntityTypeConfig("section").containedIn).toBe(
        "note",
      );
      expect(freshRegistry.getContainment()).toEqual(
        new Map([["section", "note"]]),
      );
    });

    test("refuses a container that is not registered", (): void => {
      const freshRegistry = EntityRegistry.createFresh(logger);

      expect(() =>
        freshRegistry.registerEntityType(
          "section",
          sectionSchema,
          sectionAdapter,
          { containedIn: "note" },
        ),
      ).toThrow("not registered");
      expect(freshRegistry.hasEntityType("section")).toBe(false);
    });

    test("refuses a second type contained in the same container", (): void => {
      const freshRegistry = EntityRegistry.createFresh(logger);
      freshRegistry.registerEntityType("note", noteSchema, adapter);
      freshRegistry.registerEntityType(
        "section",
        sectionSchema,
        sectionAdapter,
        {
          containedIn: "note",
        },
      );
      const lineSchema = noteSchema.extend({ entityType: z.literal("line") });

      // A path inside the container must name one type.
      expect(() =>
        freshRegistry.registerEntityType(
          "line",
          lineSchema,
          new NoteAdapter("line"),
          { containedIn: "note" },
        ),
      ).toThrow("already contains");
    });

    test("refuses a container that is itself contained", (): void => {
      const freshRegistry = EntityRegistry.createFresh(logger);
      freshRegistry.registerEntityType("note", noteSchema, adapter);
      freshRegistry.registerEntityType(
        "section",
        sectionSchema,
        sectionAdapter,
        {
          containedIn: "note",
        },
      );
      const lineSchema = noteSchema.extend({ entityType: z.literal("line") });

      expect(() =>
        freshRegistry.registerEntityType(
          "line",
          lineSchema,
          new NoteAdapter("line"),
          { containedIn: "section" },
        ),
      ).toThrow("one level");
    });
  });

  describe("editable fields", () => {
    const frontmatterSchema = z.object({
      title: z.string(),
      status: z.enum(["draft", "published"]),
      cardCid: z.string().optional().meta({ studioWidget: "provenance" }),
      syncHash: z.string().optional().meta({ studioWidget: "hidden" }),
    });

    class ProfileAdapter extends BaseEntityAdapter<Note> {
      constructor() {
        super({
          entityType: "profile",
          purpose: "Test profile entity for unit tests.",
          schema: noteSchema,
          frontmatterSchema,
        });
      }

      public override toMarkdown(entity: Note): string {
        return entity.content;
      }

      public fromMarkdown(markdown: string): Partial<Note> {
        return { content: markdown };
      }
    }

    function profileRegistry(): EntityRegistry {
      const fresh = EntityRegistry.createFresh(logger);
      fresh.registerEntityType("profile", noteSchema, new ProfileAdapter());
      return fresh;
    }

    test("are its frontmatter fields but the brain's own, typed as declared", () => {
      const editable = profileRegistry().getEditableFieldsSchema("profile");

      expect(Object.keys(editable?.shape ?? {})).toEqual(["title", "status"]);
      expect(editable?.shape["status"]).toBe(frontmatterSchema.shape.status);
    });

    test("include the fields an extension adds", () => {
      const registry = profileRegistry();
      registry.extendFrontmatterSchema(
        "profile",
        z.object({ tagline: z.string().optional() }),
      );

      expect(
        Object.keys(registry.getEditableFieldsSchema("profile")?.shape ?? {}),
      ).toEqual(["title", "status", "tagline"]);
    });

    test("are, for a type without frontmatter, its metadata fields but the brain's own", () => {
      const fresh = EntityRegistry.createFresh(logger);
      const fileSchema = noteSchema.extend({
        metadata: z.object({
          title: z.string().optional(),
          dedupKey: z.string().optional().meta({ studioWidget: "hidden" }),
        }),
      });
      // A stored file's adapter: its record is its content, no frontmatter.
      const fileAdapter: EntityAdapter<Note> = {
        entityType: "file",
        purpose: "Test file entity for unit tests.",
        schema: fileSchema,
        toMarkdown: (entity) => entity.content,
        fromMarkdown: (content) => ({ content }),
        extractMetadata: (entity) => entity.metadata,
        parseFrontMatter: (_content, schema) => schema.parse({}),
        generateFrontMatter: () => "",
        getBodyTemplate: () => "",
      };
      fresh.registerEntityType("file", fileSchema, fileAdapter);

      expect(
        Object.keys(fresh.getEditableFieldsSchema("file")?.shape ?? {}),
      ).toEqual(["title"]);
    });

    test("are none for a type it does not know", () => {
      expect(registry.getEditableFieldsSchema("unregistered")).toBeUndefined();
    });
  });

  describe("create fields", () => {
    const frontmatterSchema = z.object({
      title: z.string(),
      cardCid: z.string().optional().meta({ studioWidget: "provenance" }),
    });
    /** Where a deck's slides break: stated on create, never stored. */
    const createFieldsSchema = z.object({
      slides: z.enum(["headings", "paragraphs"]).optional(),
    });

    class DeckAdapter extends BaseEntityAdapter<Note> {
      constructor() {
        super({
          entityType: "deck",
          purpose: "Test deck entity for unit tests.",
          schema: noteSchema,
          frontmatterSchema,
          createFieldsSchema,
        });
      }

      public override toMarkdown(entity: Note): string {
        return entity.content;
      }

      public fromMarkdown(markdown: string): Partial<Note> {
        return { content: markdown };
      }
    }

    function deckRegistry(): EntityRegistry {
      const fresh = EntityRegistry.createFresh(logger);
      fresh.registerEntityType("deck", noteSchema, new DeckAdapter());
      return fresh;
    }

    test("are its editable fields and those it takes only on create", () => {
      const create = deckRegistry().getCreateFieldsSchema("deck");

      expect(Object.keys(create?.shape ?? {})).toEqual(["title", "slides"]);
      expect(create?.shape["slides"]).toBe(createFieldsSchema.shape.slides);
    });

    test("taken only on create are not editable", () => {
      expect(
        Object.keys(
          deckRegistry().getEditableFieldsSchema("deck")?.shape ?? {},
        ),
      ).toEqual(["title"]);
    });

    test("are none for a type it does not know", () => {
      expect(registry.getCreateFieldsSchema("unregistered")).toBeUndefined();
    });
  });

  describe("extendFrontmatterSchema", () => {
    const baseFrontmatterSchema = z.object({
      name: z.string(),
      description: z.string().optional(),
    });

    class AdapterWithFrontmatter extends BaseEntityAdapter<Note> {
      constructor() {
        super({
          entityType: "profile",
          purpose: "Test profile entity for unit tests.",
          schema: noteSchema,
          frontmatterSchema: baseFrontmatterSchema,
          isSingleton: true,
          hasBody: false,
        });
      }

      public override toMarkdown(entity: Note): string {
        return entity.content;
      }

      public fromMarkdown(markdown: string): Partial<Note> {
        return { content: markdown };
      }
    }

    function createProfileRegistry(): {
      registry: EntityRegistry;
      adapter: AdapterWithFrontmatter;
    } {
      const freshRegistry = EntityRegistry.createFresh(logger);
      const adapterWithSchema = new AdapterWithFrontmatter();
      freshRegistry.registerEntityType(
        "profile",
        noteSchema,
        adapterWithSchema,
      );
      return { registry: freshRegistry, adapter: adapterWithSchema };
    }

    test("should merge extension fields into effective schema", () => {
      const { registry: profileRegistry } = createProfileRegistry();

      profileRegistry.extendFrontmatterSchema(
        "profile",
        z.object({
          tagline: z.string().optional(),
          expertise: z.array(z.string()).optional(),
        }),
      );

      const effective =
        profileRegistry.getEffectiveFrontmatterSchema("profile");
      expect(effective).toBeDefined();
      if (!effective) return;

      const shape = effective.shape;
      expect(shape).toHaveProperty("name");
      expect(shape).toHaveProperty("description");
      expect(shape).toHaveProperty("tagline");
      expect(shape).toHaveProperty("expertise");
    });

    test("should handle multiple extensions", () => {
      const { registry: profileRegistry } = createProfileRegistry();

      profileRegistry.extendFrontmatterSchema(
        "profile",
        z.object({ tagline: z.string().optional() }),
      );
      profileRegistry.extendFrontmatterSchema(
        "profile",
        z.object({ expertise: z.array(z.string()).optional() }),
      );

      const effective =
        profileRegistry.getEffectiveFrontmatterSchema("profile");
      expect(effective).toBeDefined();
      if (!effective) return;
      const shape = effective.shape;
      expect(shape).toHaveProperty("name");
      expect(shape).toHaveProperty("tagline");
      expect(shape).toHaveProperty("expertise");
    });

    test("should throw when extending non-existent entity type", () => {
      const freshRegistry = EntityRegistry.createFresh(logger);
      expect(() => {
        freshRegistry.extendFrontmatterSchema(
          "nonexistent",
          z.object({ extra: z.string() }),
        );
      }).toThrow();
    });

    test("should allow extending any adapter that has frontmatterSchema", () => {
      registry.extendFrontmatterSchema(
        "note",
        z.object({ extra: z.string().optional() }),
      );

      const effective = registry.getEffectiveFrontmatterSchema("note");
      expect(effective).toBeDefined();
      expect(effective?.shape).toHaveProperty("extra");
    });

    test("should not mutate original adapter's frontmatterSchema", () => {
      const { registry: profileRegistry, adapter: adapterWithSchema } =
        createProfileRegistry();

      profileRegistry.extendFrontmatterSchema(
        "profile",
        z.object({ tagline: z.string().optional() }),
      );

      expect(adapterWithSchema.frontmatterSchema.shape).not.toHaveProperty(
        "tagline",
      );

      const effective =
        profileRegistry.getEffectiveFrontmatterSchema("profile");
      expect(effective).toBeDefined();
      expect(effective?.shape).toHaveProperty("tagline");
    });

    test("effective schema should validate data with extension fields", () => {
      const { registry: profileRegistry } = createProfileRegistry();

      profileRegistry.extendFrontmatterSchema(
        "profile",
        z.object({ tagline: z.string().optional() }),
      );

      const effective =
        profileRegistry.getEffectiveFrontmatterSchema("profile");
      expect(effective).toBeDefined();
      if (!effective) return;
      const result = effective.safeParse({
        name: "Test",
        tagline: "Building what comes next",
      });
      expect(result.success).toBe(true);
    });

    test("should preserve extension-level refinements", () => {
      const { registry: profileRegistry } = createProfileRegistry();

      profileRegistry.extendFrontmatterSchema(
        "profile",
        z
          .object({ tagline: z.string().optional() })
          .strict()
          .superRefine(({ tagline }, context) => {
            if (tagline === "forbidden") {
              context.addIssue({
                code: "custom",
                path: ["tagline"],
                message: "Forbidden tagline",
              });
            }
          }),
      );

      const effective =
        profileRegistry.getEffectiveFrontmatterSchema("profile");
      expect(effective).toBeDefined();
      if (!effective) return;
      expect(
        effective.safeParse({ name: "Test", tagline: "allowed" }).success,
      ).toBe(true);
      expect(
        effective.safeParse({ name: "Test", tagline: "forbidden" }).success,
      ).toBe(false);
    });

    test("should return base schema when no extensions registered", () => {
      const { registry: profileRegistry, adapter: adapterWithSchema } =
        createProfileRegistry();

      const effective =
        profileRegistry.getEffectiveFrontmatterSchema("profile");
      expect(effective).toBe(adapterWithSchema.frontmatterSchema);
    });

    test("should return base schema for type with no extensions", () => {
      const effective = registry.getEffectiveFrontmatterSchema("note");
      expect(effective).toBeDefined();
      expect(effective?.shape).toHaveProperty("category");
      expect(effective?.shape).toHaveProperty("tags");
    });
  });
});
