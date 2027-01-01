import {
  createMockEntityService,
  createTestEntity,
  spyOnEntityCreate,
  spyOnEntityGetRaw,
} from "@brains/entity-service/test";
import { describe, it, expect, beforeEach, spyOn } from "bun:test";
import { BrainCharacterService } from "../src/brain-character-service";
import type {
  IEntityService,
  EntityMutationResult,
} from "@brains/entity-service";
import { createSilentLogger } from "@brains/test-utils";
import type { BrainCharacterEntity } from "../src/brain-character-schema";

describe("BrainCharacterService", () => {
  // Shared mock state that can be controlled per test
  let mockGetEntityImpl: () => Promise<BrainCharacterEntity | null>;
  let mockCreateEntityImpl: () => Promise<EntityMutationResult>;

  let mockEntityService: IEntityService;
  let characterService: BrainCharacterService;
  let getEntitySpy: ReturnType<typeof spyOnEntityGetRaw>;
  let createEntitySpy: ReturnType<typeof spyOnEntityCreate>;

  beforeEach(() => {
    // Default implementations
    mockGetEntityImpl = async (): Promise<BrainCharacterEntity | null> => null;
    mockCreateEntityImpl = async (): Promise<EntityMutationResult> => ({
      entityId: "brain-character",
      jobId: "job-123",
      skipped: false,
    });

    // Create mock using factory, then override implementations
    mockEntityService = createMockEntityService();
    getEntitySpy = spyOnEntityGetRaw(mockEntityService);
    createEntitySpy = spyOnEntityCreate(mockEntityService);

    getEntitySpy.mockImplementation(async () => mockGetEntityImpl());
    createEntitySpy.mockImplementation(async () => mockCreateEntityImpl());

    // Create fresh instance with silent logger
    characterService = BrainCharacterService.createFresh(
      mockEntityService,
      createSilentLogger(),
    );
  });

  describe("getDefaultCharacter", () => {
    it("should return default character with name, role, purpose, and values", () => {
      const defaultCharacter = BrainCharacterService.getDefaultCharacter();

      expect(defaultCharacter).toEqual({
        name: "Brain",
        role: "Knowledge assistant",
        purpose:
          "Help organize, understand, and retrieve information from your knowledge base",
        values: ["clarity", "accuracy", "helpfulness"],
      });
    });
  });

  describe("getCharacter", () => {
    it("should return default character when cache is null", () => {
      const character = characterService.getCharacter();

      expect(character).toEqual(BrainCharacterService.getDefaultCharacter());
    });

    it("should parse and return character from cache when entity exists", async () => {
      // Create a mock entity with content
      const mockContent = `---
name: Research Brain
role: Research assistant
purpose: Help with academic research
values:
  - rigor
  - accuracy
---
`;
      const mockEntity = createTestEntity<BrainCharacterEntity>(
        "brain-character",
        {
          id: "brain-character",
          content: mockContent,
        },
      );

      // Control mock behavior to return the entity
      mockGetEntityImpl = async (): Promise<BrainCharacterEntity> => mockEntity;

      // Initialize to load the entity into cache
      await characterService.initialize();

      // Get character should now return parsed content
      const character = characterService.getCharacter();

      expect(character.role).toBe("Research assistant");
      expect(character.purpose).toBe("Help with academic research");
      expect(character.values).toEqual(["rigor", "accuracy"]);
    });
  });

  describe("initialize", () => {
    it("should create default character entity when none exists", async () => {
      // Mock behavior: no existing character
      mockGetEntityImpl = async (): Promise<BrainCharacterEntity | null> =>
        null;

      await characterService.initialize();

      // Should have called createEntity
      expect(mockEntityService.createEntity).toHaveBeenCalledTimes(1);

      // Check that it created with default values
      const createCall = createEntitySpy.mock.calls[0]?.[0];
      expect(createCall).toEqual({
        entity: expect.objectContaining({
          id: "brain-character",
          entityType: "brain-character",
          content: expect.stringContaining("Knowledge assistant"),
        }),
        options: { carriesNoReadContent: true, bodyWrittenBy: "brain" },
      });
      expect(createCall).toEqual({
        entity: expect.objectContaining({
          content: expect.stringContaining("clarity"),
        }),
        options: { carriesNoReadContent: true, bodyWrittenBy: "brain" },
      });
    });

    it("should not create entity when one already exists", async () => {
      // Mock behavior: existing entity with valid content
      const existingContent = `---
name: Existing Brain
role: Existing role
purpose: Existing purpose
values:
  - existing value
---
`;
      const mockEntity = createTestEntity<BrainCharacterEntity>(
        "brain-character",
        {
          id: "brain-character",
          content: existingContent,
        },
      );

      mockGetEntityImpl = async (): Promise<BrainCharacterEntity> => mockEntity;

      await characterService.initialize();

      // Should NOT have called createEntity
      expect(mockEntityService.createEntity).not.toHaveBeenCalled();
    });

    it("should not create default when character appears after initial cache miss", async () => {
      const importedContent = `---
name: Imported Brain
role: Imported role
purpose: Imported purpose
values:
  - imported
---
`;
      const importedEntity = createTestEntity<BrainCharacterEntity>(
        "brain-character",
        {
          id: "brain-character",
          content: importedContent,
        },
      );
      let getCalls = 0;
      mockGetEntityImpl = async (): Promise<BrainCharacterEntity | null> => {
        getCalls++;
        return getCalls === 1 ? null : importedEntity;
      };

      await characterService.initialize();

      expect(mockEntityService.createEntity).not.toHaveBeenCalled();
      expect(characterService.getCharacter().name).toBe("Imported Brain");
    });

    it("should handle errors during entity creation gracefully", async () => {
      // Mock behavior: no existing character
      mockGetEntityImpl = async (): Promise<BrainCharacterEntity | null> =>
        null;

      // Mock behavior: createEntity throws error
      mockCreateEntityImpl = async (): Promise<never> => {
        throw new Error("Database error");
      };

      // "gracefully" means the service still answers after the write failed,
      // not merely that initialize returned.
      await characterService.initialize();

      expect(characterService.getCharacter().name.length).toBeGreaterThan(0);
    });
  });

  describe("refreshCache", () => {
    it("should reload character from database", async () => {
      // Mock behavior: return test entity
      const testContent = "test content";
      mockGetEntityImpl = async (): Promise<BrainCharacterEntity> =>
        createTestEntity<BrainCharacterEntity>("brain-character", {
          id: "brain-character",
          content: testContent,
        });

      await characterService.refreshCache();

      expect(mockEntityService.getEntityRaw).toHaveBeenCalledWith({
        entityType: "brain-character",
        id: "brain-character",
        visibilityScope: "restricted",
      });
    });
  });

  describe("custom default character", () => {
    it("should use provided custom default character instead of hardcoded default", () => {
      const customCharacter = {
        name: "Tech Doc Brain",
        role: "Technical documentation assistant",
        purpose: "Help write and maintain technical documentation",
        values: ["precision", "clarity", "consistency"],
      };

      // Create fresh mock for this test
      const freshMockEntityService = createMockEntityService();
      spyOn(freshMockEntityService, "getEntityRaw").mockResolvedValue(null);
      spyOn(freshMockEntityService, "createEntity").mockResolvedValue({
        entityId: "brain-character",
        jobId: "job-123",
        skipped: false,
      });

      // Create a completely fresh service with custom character
      const customService = BrainCharacterService.createFresh(
        freshMockEntityService,
        createSilentLogger(),
        customCharacter,
      );

      // Without any entity in database, should return custom default
      const character = customService.getCharacter();

      expect(character).toEqual(customCharacter);
    });

    it("should create entity with custom default when none exists", async () => {
      const customCharacter = {
        name: "Research Brain",
        role: "Research assistant",
        purpose: "Help with academic research",
        values: ["rigor", "thoroughness"],
      };

      const customService = BrainCharacterService.createFresh(
        mockEntityService,
        createSilentLogger(),
        customCharacter,
      );

      // Mock behavior: no existing character
      mockGetEntityImpl = async (): Promise<BrainCharacterEntity | null> =>
        null;

      await customService.initialize();

      // Should have created entity with custom values
      expect(mockEntityService.createEntity).toHaveBeenCalledTimes(1);

      const createCall = createEntitySpy.mock.calls[0]?.[0];

      expect(createCall).toEqual({
        entity: expect.objectContaining({
          content: expect.stringContaining("Research assistant"),
        }),
        options: { carriesNoReadContent: true, bodyWrittenBy: "brain" },
      });
      expect(createCall).toEqual({
        entity: expect.objectContaining({
          content: expect.stringContaining("rigor"),
        }),
        options: { carriesNoReadContent: true, bodyWrittenBy: "brain" },
      });
      expect(createCall).not.toEqual({
        entity: expect.objectContaining({
          content: expect.stringContaining("Knowledge assistant"),
        }),
        options: { carriesNoReadContent: true, bodyWrittenBy: "brain" },
      });
    });

    it("should fall back to hardcoded default when custom character is not provided", () => {
      const serviceWithoutCustom = BrainCharacterService.createFresh(
        mockEntityService,
        createSilentLogger(),
        undefined,
      );

      const character = serviceWithoutCustom.getCharacter();

      expect(character).toEqual(BrainCharacterService.getDefaultCharacter());
    });
  });
});
