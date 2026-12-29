import { createMockEntityService } from "@brains/entity-service/test";
import { describe, it, expect, beforeEach } from "bun:test";
import { EntityDataSource } from "../src/datasources/entity-datasource";
import type {
  BaseDataSourceContext,
  IEntityService,
  BaseEntity,
} from "@brains/plugins";
import { z } from "@brains/utils/zod";

const markdownSchema = z.object({ markdown: z.string() });

function createMockEntity(overrides: {
  id: string;
  entityType: string;
  content: string;
}): BaseEntity {
  return {
    id: overrides.id,
    entityType: overrides.entityType,
    content: overrides.content,
    metadata: {},
    visibility: "public",
    contentHash: "abc123",
    created: new Date().toISOString(),
    updated: new Date().toISOString(),
  };
}

describe("EntityDataSource", () => {
  let entityDataSource: EntityDataSource;
  let mockEntityService: IEntityService;

  beforeEach(() => {
    mockEntityService = createMockEntityService();
    entityDataSource = new EntityDataSource(mockEntityService);
  });

  function createWithEntity(
    entity: ReturnType<typeof createMockEntity> | null,
  ): EntityDataSource {
    const service = createMockEntityService({
      returns: { getEntity: entity },
    });
    mockEntityService = service;
    return new EntityDataSource(service);
  }

  describe("metadata", () => {
    it("should have correct id", () => {
      expect(entityDataSource.id).toBe("shell:entities");
    });

    it("should have correct name", () => {
      expect(entityDataSource.name).toBe("Entity DataSource");
    });

    it("should have correct description", () => {
      expect(entityDataSource.description).toBe(
        "Fetches entity content from the entity service",
      );
    });
  });

  describe("fetch", () => {
    it("should fetch entity content by entityType and id", async () => {
      const ds = createWithEntity(
        createMockEntity({
          id: "README",
          entityType: "note",
          content: "# Welcome\n\nThis is the README content.",
        }),
      );

      const result = await ds.fetch(
        { entityType: "note", query: { id: "README" } },
        markdownSchema,
      );

      expect(result).toEqual({
        markdown: "# Welcome\n\nThis is the README content.",
      });
      expect(mockEntityService.getEntity).toHaveBeenCalledWith({
        entityType: "note",
        id: "README",
      });
    });

    it("should throw error if entityType is missing", async () => {
      const fetchPromise = entityDataSource.fetch(
        { query: { id: "test" } },
        markdownSchema,
      );

      await expect(fetchPromise).rejects.toThrow(
        "EntityDataSource: Invalid query - entityType: Invalid input: expected string, received undefined",
      );
    });

    it("should throw error if query.id is missing", async () => {
      const fetchPromise = entityDataSource.fetch(
        { entityType: "note", query: {} },
        markdownSchema,
      );

      await expect(fetchPromise).rejects.toThrow(
        "EntityDataSource: Invalid query - query.id: Invalid input: expected string, received undefined",
      );
    });

    it("should throw error if entity not found", async () => {
      const ds = createWithEntity(null);

      const fetchPromise = ds.fetch(
        { entityType: "note", query: { id: "nonexistent" } },
        markdownSchema,
      );

      await expect(fetchPromise).rejects.toThrow(
        "EntityDataSource: Entity not found (note:nonexistent)",
      );
    });

    it("should validate output against schema", async () => {
      const ds = createWithEntity(
        createMockEntity({
          id: "test",
          entityType: "note",
          content: "Test content",
        }),
      );

      const strictSchema = z.object({
        markdown: z.string(),
        title: z.string(),
      });

      const fetchPromise = ds.fetch(
        { entityType: "note", query: { id: "test" } },
        strictSchema,
      );

      await expect(fetchPromise).rejects.toThrow();
    });

    it("should handle entities with different types", async () => {
      const ds = createWithEntity(
        createMockEntity({
          id: "my-link",
          entityType: "link",
          content: "# Link Content\n\nThis is a link entity.",
        }),
      );

      const result = await ds.fetch(
        { entityType: "link", query: { id: "my-link" } },
        markdownSchema,
      );

      expect(result).toEqual({
        markdown: "# Link Content\n\nThis is a link entity.",
      });
      expect(mockEntityService.getEntity).toHaveBeenCalledWith({
        entityType: "link",
        id: "my-link",
      });
    });

    it("should handle entities with empty content", async () => {
      const ds = createWithEntity(
        createMockEntity({
          id: "empty",
          entityType: "note",
          content: "",
        }),
      );

      const result = await ds.fetch(
        { entityType: "note", query: { id: "empty" } },
        markdownSchema,
      );

      expect(result).toEqual({ markdown: "" });
    });

    it("should use the scoped context entity service when provided", async () => {
      const constructorService = createMockEntityService({
        returns: { getEntity: null },
      });
      const scopedEntity = createMockEntity({
        id: "shared-note",
        entityType: "note",
        content: "Scoped content",
      });
      const scopedService = createMockEntityService({
        returns: { getEntity: scopedEntity },
      });
      const ds = new EntityDataSource(constructorService);
      const context: BaseDataSourceContext = { entityService: scopedService };

      const result = await ds.fetch(
        { entityType: "note", query: { id: "shared-note" } },
        markdownSchema,
        context,
      );

      expect(result).toEqual({ markdown: "Scoped content" });
      expect(scopedService.getEntity).toHaveBeenCalledWith({
        entityType: "note",
        id: "shared-note",
      });
      expect(constructorService.getEntity).not.toHaveBeenCalled();
    });
  });
});
