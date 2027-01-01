import {
  createMockEntityService,
  createTestEntity,
  spyOnEntityCreate,
  spyOnEntityGet,
  spyOnEntityGetRaw,
} from "../src/test/index";
import { describe, it, expect, beforeEach } from "bun:test";
import { SingletonEntityService } from "../src/singleton-entity-service";
import type { EntityService, BaseEntity } from "../src/types";
import { createSilentLogger } from "@brains/test-utils";

interface TestBody {
  title: string;
  description: string;
}

class TestSingletonService extends SingletonEntityService<TestBody> {
  protected parseBody(content: string): TestBody {
    const lines = content.split("\n");
    return {
      title: lines[0] ?? "untitled",
      description: lines[1] ?? "",
    };
  }

  protected createContent(body: TestBody): string {
    return `${body.title}\n${body.description}`;
  }
}

describe("SingletonEntityService", () => {
  const defaultBody: TestBody = {
    title: "Default Title",
    description: "Default description",
  };
  const entityType = "test-entity";

  let mockEntityService: EntityService;
  let service: TestSingletonService;
  let getEntitySpy: ReturnType<typeof spyOnEntityGet>;
  let createEntitySpy: ReturnType<typeof spyOnEntityCreate>;

  beforeEach(() => {
    mockEntityService = createMockEntityService();
    getEntitySpy = spyOnEntityGetRaw(mockEntityService);
    createEntitySpy = spyOnEntityCreate(mockEntityService);

    service = new TestSingletonService(
      mockEntityService,
      createSilentLogger(),
      entityType,
      defaultBody,
    );
  });

  describe("get", () => {
    it("reads the stored document, keeping its image references as written", async () => {
      spyOnEntityGet(mockEntityService).mockResolvedValue(
        createTestEntity<BaseEntity>(entityType, {
          id: entityType,
          content: "![Team](data:image/webp;base64,AAAA)\nInlined",
        }),
      );
      getEntitySpy.mockResolvedValue(
        createTestEntity<BaseEntity>(entityType, {
          id: entityType,
          content: "![Team](entity://image/team)\nStored",
        }),
      );

      await service.initialize();

      expect(service.get()).toEqual({
        title: "![Team](entity://image/team)",
        description: "Stored",
      });
    });

    it("should return default body when cache is empty", () => {
      const body = service.get();
      expect(body).toEqual(defaultBody);
    });

    it("should return parsed body from cache when entity exists", async () => {
      const mockEntity = createTestEntity<BaseEntity>(entityType, {
        id: entityType,
        content: "Cached Title\nCached description",
      });
      getEntitySpy.mockResolvedValue(mockEntity);

      await service.initialize();

      const body = service.get();
      expect(body).toEqual({
        title: "Cached Title",
        description: "Cached description",
      });
    });
  });

  describe("getContent", () => {
    it("should return created content from default when cache is empty", () => {
      const content = service.getContent();
      expect(content).toBe("Default Title\nDefault description");
    });

    it("should return raw content from cache when entity exists", async () => {
      const rawContent = "Raw cached content\nSome description";
      const mockEntity = createTestEntity<BaseEntity>(entityType, {
        id: entityType,
        content: rawContent,
      });
      getEntitySpy.mockResolvedValue(mockEntity);

      await service.initialize();

      expect(service.getContent()).toBe(rawContent);
    });
  });

  describe("initialize", () => {
    it("should create default entity when none exists", async () => {
      getEntitySpy.mockResolvedValue(null);

      await service.initialize();

      expect(createEntitySpy).toHaveBeenCalledTimes(1);

      expect(createEntitySpy.mock.calls[0]?.[0]).toEqual({
        entity: expect.objectContaining({
          id: entityType,
          entityType,
          content: "Default Title\nDefault description",
        }),
        options: { carriesNoReadContent: true, bodyWrittenBy: "brain" },
      });
    });

    it("should not create entity when one already exists", async () => {
      const mockEntity = createTestEntity<BaseEntity>(entityType, {
        id: entityType,
        content: "Existing\nEntity",
      });
      getEntitySpy.mockResolvedValue(mockEntity);

      await service.initialize();

      expect(createEntitySpy).not.toHaveBeenCalled();
    });

    it("should handle errors during entity creation gracefully", async () => {
      getEntitySpy.mockResolvedValue(null);
      createEntitySpy.mockRejectedValue(new Error("Database error"));

      await service.initialize();

      // A failed default write must still leave the service readable, which
      // is the whole point of handling it rather than propagating. It falls
      // back to the same default the empty-cache case returns.
      expect(service.get()).toEqual(defaultBody);
    });

    it("should reload cache after creating default entity", async () => {
      const createdEntity = createTestEntity<BaseEntity>(entityType, {
        id: entityType,
        content: "Default Title\nDefault description",
      });

      let callCount = 0;
      getEntitySpy.mockImplementation(async () => {
        callCount++;
        return callCount === 1 ? null : createdEntity;
      });

      await service.initialize();

      expect(getEntitySpy).toHaveBeenCalledTimes(2);
      expect(service.getContent()).toBe("Default Title\nDefault description");
    });
  });

  describe("refreshCache", () => {
    it("should reload entity from database", async () => {
      const mockEntity = createTestEntity<BaseEntity>(entityType, {
        id: entityType,
        content: "Refreshed Title\nRefreshed description",
      });
      getEntitySpy.mockResolvedValue(mockEntity);

      await service.refreshCache();

      expect(getEntitySpy).toHaveBeenCalledWith({
        entityType,
        id: entityType,
        visibilityScope: "public",
      });
      expect(service.get()).toEqual({
        title: "Refreshed Title",
        description: "Refreshed description",
      });
    });

    it("should clear cache when entity no longer exists", async () => {
      const mockEntity = createTestEntity<BaseEntity>(entityType, {
        id: entityType,
        content: "Cached\nContent",
      });
      getEntitySpy.mockResolvedValue(mockEntity);
      await service.refreshCache();
      expect(service.get().title).toBe("Cached");

      getEntitySpy.mockResolvedValue(null);
      await service.refreshCache();

      expect(service.get()).toEqual(defaultBody);
    });

    it("should handle load errors gracefully", async () => {
      getEntitySpy.mockRejectedValue(new Error("Connection error"));

      await service.refreshCache();

      expect(service.get()).toEqual(defaultBody);
    });
  });

  describe("parse error handling", () => {
    class StrictParseService extends SingletonEntityService<TestBody> {
      protected parseBody(content: string): TestBody {
        if (!content.includes("REQUIRED_MARKER")) {
          throw new Error("Invalid body: missing REQUIRED_MARKER");
        }
        return { title: content, description: "" };
      }
      protected createContent(body: TestBody): string {
        return body.title;
      }
    }

    let strictService: StrictParseService;

    beforeEach(() => {
      strictService = new StrictParseService(
        mockEntityService,
        createSilentLogger(),
        entityType,
        defaultBody,
      );
    });

    it("get() returns default when cached entity fails to parse", async () => {
      const malformedEntity = createTestEntity<BaseEntity>(entityType, {
        id: entityType,
        content: "this content lacks the marker",
      });
      getEntitySpy.mockResolvedValue(malformedEntity);

      await strictService.initialize();

      const body = strictService.get();
      expect(body).toEqual(defaultBody);
    });

    it("get() returns parsed body when cached entity parses cleanly", async () => {
      const validEntity = createTestEntity<BaseEntity>(entityType, {
        id: entityType,
        content: "REQUIRED_MARKER content here",
      });
      getEntitySpy.mockResolvedValue(validEntity);

      await strictService.initialize();

      const body = strictService.get();
      expect(body.title).toBe("REQUIRED_MARKER content here");
    });

    it("get() never throws even when called many times on broken cache", async () => {
      const malformedEntity = createTestEntity<BaseEntity>(entityType, {
        id: entityType,
        content: "bad content",
      });
      getEntitySpy.mockResolvedValue(malformedEntity);

      await strictService.initialize();

      expect(() => strictService.get()).not.toThrow();
      expect(() => strictService.get()).not.toThrow();
      expect(() => strictService.get()).not.toThrow();
      expect(strictService.get()).toEqual(defaultBody);
    });

    it("refreshCache also catches parse errors", async () => {
      const malformedEntity = createTestEntity<BaseEntity>(entityType, {
        id: entityType,
        content: "bad",
      });
      getEntitySpy.mockResolvedValue(malformedEntity);

      await strictService.refreshCache();

      expect(() => strictService.get()).not.toThrow();
      expect(strictService.get()).toEqual(defaultBody);
    });
  });

  describe("custom default body", () => {
    it("should use provided custom default body", () => {
      const customBody: TestBody = {
        title: "Custom Title",
        description: "Custom description",
      };

      const customService = new TestSingletonService(
        mockEntityService,
        createSilentLogger(),
        entityType,
        customBody,
      );

      expect(customService.get()).toEqual(customBody);
    });

    it("should create entity with custom default body when none exists", async () => {
      const customBody: TestBody = {
        title: "Custom",
        description: "Custom desc",
      };
      const customService = new TestSingletonService(
        mockEntityService,
        createSilentLogger(),
        entityType,
        customBody,
      );

      getEntitySpy.mockResolvedValue(null);

      await customService.initialize();

      expect(createEntitySpy.mock.calls[0]?.[0]).toEqual({
        entity: expect.objectContaining({
          content: "Custom\nCustom desc",
        }),
        options: { carriesNoReadContent: true, bodyWrittenBy: "brain" },
      });
    });
  });
});
