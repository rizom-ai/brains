import { describe, it, expect, mock, beforeEach } from "bun:test";
import {
  ContentResolver,
  hasImageReferences,
  shouldResolveContent,
} from "../src/lib/content-resolver";
import { createSilentLogger } from "@brains/test-utils";
import type { BaseEntity, ICoreEntityService } from "../src/types";
import { createMockEntityService } from "../src/test/mock-entity-service";
import { createMockAssetStore } from "../src/test/mock-asset-store";

/**
 * A whole image entity, not `{ content }` asserted into one.
 *
 * The resolver reads only `content` today; a partial stub asserted into place
 * would keep compiling if it started reading `metadata` or `visibility`, and
 * the test would fail on an undefined field instead of saying the stub is
 * incomplete.
 */
function imageEntity(content: string): BaseEntity {
  return {
    id: "test-id",
    entityType: "image",
    content,
    contentHash: "image-hash",
    visibility: "public",
    metadata: {},
    created: "2026-01-01T00:00:00.000Z",
    updated: "2026-01-01T00:00:00.000Z",
  };
}

describe("ContentResolver", () => {
  describe("hasImageReferences", () => {
    it("should return true when content contains entity://image/ reference", () => {
      const content = "Some text ![alt](entity://image/test-id) more text";
      expect(hasImageReferences(content)).toBe(true);
    });

    it("should return false when content has no entity://image/ reference", () => {
      const content =
        "Some text ![alt](https://example.com/image.png) more text";
      expect(hasImageReferences(content)).toBe(false);
    });

    it("should return false for empty content", () => {
      expect(hasImageReferences("")).toBe(false);
    });
  });

  describe("shouldResolveContent", () => {
    it("should return true for post entity type", () => {
      expect(shouldResolveContent("post")).toBe(true);
    });

    it("should return true for note entity type", () => {
      expect(shouldResolveContent("note")).toBe(true);
    });

    it("should return false for image entity type", () => {
      expect(shouldResolveContent("image")).toBe(false);
    });
  });

  describe("ContentResolver.detectReferences", () => {
    let resolver: ContentResolver;

    beforeEach(() => {
      resolver = new ContentResolver(createSilentLogger());
    });

    it("should detect single image reference", () => {
      const content = "![Alt text](entity://image/my-image-id)";
      const refs = resolver.detectReferences(content);

      expect(refs).toHaveLength(1);
      expect(refs[0]?.imageId).toBe("my-image-id");
      expect(refs[0]?.alt).toBe("Alt text");
      expect(refs[0]?.originalMarkdown).toBe(
        "![Alt text](entity://image/my-image-id)",
      );
    });

    it("should detect multiple image references", () => {
      const content = `
![First](entity://image/first-id)
Some text
![Second](entity://image/second-id)
      `;
      const refs = resolver.detectReferences(content);

      expect(refs).toHaveLength(2);
      expect(refs[0]?.imageId).toBe("first-id");
      expect(refs[1]?.imageId).toBe("second-id");
    });

    it("should handle empty alt text", () => {
      const content = "![](entity://image/no-alt-id)";
      const refs = resolver.detectReferences(content);

      expect(refs).toHaveLength(1);
      expect(refs[0]?.alt).toBe("");
      expect(refs[0]?.imageId).toBe("no-alt-id");
    });

    it("should handle image IDs with spaces", () => {
      const content = "![Alt](entity://image/My Image Name)";
      const refs = resolver.detectReferences(content);

      expect(refs).toHaveLength(1);
      expect(refs[0]?.imageId).toBe("My Image Name");
    });

    it("should not detect HTTP URLs", () => {
      const content = "![Alt](https://example.com/image.png)";
      const refs = resolver.detectReferences(content);

      expect(refs).toHaveLength(0);
    });

    it("should return empty array for content without references", () => {
      const content = "Just plain text without any images";
      const refs = resolver.detectReferences(content);

      expect(refs).toHaveLength(0);
    });
  });

  describe("ContentResolver.resolve", () => {
    let resolver: ContentResolver;
    let mockEntityService: ICoreEntityService;

    beforeEach(() => {
      resolver = new ContentResolver(createSilentLogger());
      mockEntityService = {
        getEntity: mock(() => Promise.resolve(null)),
        getEntityRaw: mock(() => Promise.resolve(null)),
        listEntities: mock(() => Promise.resolve([])),
        queryEntityHierarchy: createMockEntityService().queryEntityHierarchy,
        openAsset: createMockEntityService().openAsset,
        readAsset: createMockEntityService().readAsset,
        fileTextOf: createMockEntityService().fileTextOf,
        statAsset: createMockEntityService().statAsset,
        queryGroupingCatalog: createMockEntityService().queryGroupingCatalog,
        queryGroupingMembers: createMockEntityService().queryGroupingMembers,
        queryGroupingUsage: createMockEntityService().queryGroupingUsage,
        search: mock(() => Promise.resolve([])),
        embedSearchQuery: mock(() => Promise.resolve(undefined)),
        searchWithDistances: mock(() => Promise.resolve([])),
        nearestToEntity: mock(() => Promise.resolve([])),
        projectSemanticSpace: mock(() =>
          Promise.resolve({
            origin: { kind: "centroid" as const },
            points: [],
            neighbors: [],
            distanceRange: { min: 0, max: 0 },
          }),
        ),
        getEntityTypes: mock(() => []),
        hasEntityType: mock(() => false),
        countEntities: mock(() => Promise.resolve(0)),
        getEntityCounts: mock(() => Promise.resolve([])),
        getEntityTypeConfig: mock(() => ({})),
        getEntityReadForm: mock((): "body" => "body"),
        fileExtension: mock((): ".md" | ".yaml" => ".md"),
        getWeightMap: mock(() => ({})),
      };
    });

    it("should return unchanged content when no references found", async () => {
      const content = "Plain text without images";
      const result = await resolver.resolve(content, mockEntityService);

      expect(result.content).toBe(content);
      expect(result.resolvedCount).toBe(0);
      expect(result.failedCount).toBe(0);
    });

    it("keeps alt text with dollar signs as it is written", async () => {
      const dataUrl = "data:image/png;base64,AAAA";
      mockEntityService.getEntityRaw = mock(() =>
        Promise.resolve(imageEntity(dataUrl)),
      );

      const { content } = await resolver.resolve(
        "Before ![From $$5, $& and $' up](entity://image/test-id) after",
        mockEntityService,
      );

      expect(content).toBe(
        `Before ![From $$5, $& and $' up](${dataUrl}) after`,
      );
    });

    it("should resolve single image reference to data URL", async () => {
      const dataUrl =
        "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==";
      mockEntityService.getEntityRaw = mock(() =>
        Promise.resolve(imageEntity(dataUrl)),
      );

      const content = "![Alt](entity://image/test-id)";
      const result = await resolver.resolve(content, mockEntityService);

      expect(result.content).toBe(`![Alt](${dataUrl})`);
      expect(result.resolvedCount).toBe(1);
      expect(result.failedCount).toBe(0);
    });

    it("should handle multiple references to same image", async () => {
      const dataUrl = "data:image/png;base64,abc123";
      mockEntityService.getEntityRaw = mock(() =>
        Promise.resolve(imageEntity(dataUrl)),
      );

      const content =
        "![First](entity://image/same-id) and ![Second](entity://image/same-id)";
      const result = await resolver.resolve(content, mockEntityService);

      expect(result.content).toBe(
        `![First](${dataUrl}) and ![Second](${dataUrl})`,
      );
      expect(result.resolvedCount).toBe(2);
      expect(result.failedCount).toBe(0);
      // Should only fetch once (batch deduplication)
      expect(mockEntityService.getEntityRaw).toHaveBeenCalledTimes(1);
    });

    it("should count failed resolutions when image not found", async () => {
      mockEntityService.getEntityRaw = mock(() => Promise.resolve(null));

      const content = "![Alt](entity://image/missing-id)";
      const result = await resolver.resolve(content, mockEntityService);

      // Content unchanged when resolution fails
      expect(result.content).toBe(content);
      expect(result.resolvedCount).toBe(0);
      expect(result.failedCount).toBe(1);
    });

    it("should handle mixed success and failure", async () => {
      const dataUrl = "data:image/png;base64,success";
      mockEntityService.getEntityRaw = mock((request: { id: string }) => {
        if (request.id === "found-id") {
          return Promise.resolve(imageEntity(dataUrl));
        }
        return Promise.resolve(null);
      });

      const content =
        "![Found](entity://image/found-id) and ![Missing](entity://image/missing-id)";
      const result = await resolver.resolve(content, mockEntityService);

      expect(result.content).toContain(`![Found](${dataUrl})`);
      expect(result.content).toContain("![Missing](entity://image/missing-id)");
      expect(result.resolvedCount).toBe(1);
      expect(result.failedCount).toBe(1);
    });

    it("should handle entity service errors gracefully", async () => {
      mockEntityService.getEntityRaw = mock(() =>
        Promise.reject(new Error("Database error")),
      );

      const content = "![Alt](entity://image/error-id)";
      const result = await resolver.resolve(content, mockEntityService);

      expect(result.content).toBe(content);
      expect(result.resolvedCount).toBe(0);
      expect(result.failedCount).toBe(1);
    });

    it("renders an asset-backed image reference as a data URL from its bytes", async () => {
      const store = createMockAssetStore();
      const bytes = Buffer.from("staged image bytes");
      const asset = await store.stageAsset(bytes);
      mockEntityService.openAsset = store.openAsset;
      mockEntityService.getEntityRaw = mock(() =>
        Promise.resolve({
          ...imageEntity(asset.ref),
          metadata: { mediaType: "image/png" },
        }),
      );

      const result = await resolver.resolve(
        "![Alt](entity://image/test-id)",
        mockEntityService,
      );

      expect(result.content).toBe(
        `![Alt](data:image/png;base64,${bytes.toString("base64")})`,
      );
      expect(result.resolvedCount).toBe(1);
    });

    it("should use getEntityRaw to avoid recursion", async () => {
      const dataUrl = "data:image/png;base64,test";
      mockEntityService.getEntityRaw = mock(() =>
        Promise.resolve(imageEntity(dataUrl)),
      );

      const content = "![Alt](entity://image/test-id)";
      await resolver.resolve(content, mockEntityService);

      // Should call getEntityRaw, not getEntity
      expect(mockEntityService.getEntityRaw).toHaveBeenCalledWith({
        entityType: "image",
        id: "test-id",
      });
      expect(mockEntityService.getEntity).not.toHaveBeenCalled();
    });
  });
});
