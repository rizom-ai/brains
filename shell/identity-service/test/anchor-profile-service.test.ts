import {
  createMockEntityService,
  createTestEntity,
  spyOnEntityCreate,
  spyOnEntityGet,
  spyOnEntityGetRaw,
} from "@brains/entity-service/test";
import { describe, it, expect, beforeEach, spyOn } from "bun:test";
import { AnchorProfileService } from "../src/anchor-profile-service";
import type {
  IEntityService,
  EntityMutationResult,
} from "@brains/entity-service";
import { createSilentLogger } from "@brains/test-utils";
import type { AnchorProfileEntity } from "../src/anchor-profile-schema";

describe("AnchorProfileService", () => {
  // Shared mock state that can be controlled per test
  let mockGetEntityImpl: () => Promise<AnchorProfileEntity | null>;
  let mockCreateEntityImpl: () => Promise<EntityMutationResult>;

  let mockEntityService: IEntityService;
  let profileService: AnchorProfileService;
  let getEntitySpy: ReturnType<typeof spyOnEntityGetRaw>;
  let createEntitySpy: ReturnType<typeof spyOnEntityCreate>;

  beforeEach(() => {
    // Default implementations
    mockGetEntityImpl = async (): Promise<AnchorProfileEntity | null> => null;
    mockCreateEntityImpl = async (): Promise<EntityMutationResult> => ({
      entityId: "anchor-profile",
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
    profileService = AnchorProfileService.createFresh(
      mockEntityService,
      createSilentLogger(),
    );
  });

  describe("getDefaultProfile", () => {
    it("should return default profile with name", () => {
      const defaultProfile = AnchorProfileService.getDefaultProfile();

      expect(defaultProfile).toEqual({ name: "Unknown" });
    });
  });

  describe("getProfile", () => {
    it("should return default profile when no entity exists", () => {
      const profile = profileService.getProfile();

      expect(profile).toEqual(AnchorProfileService.getDefaultProfile());
    });

    it("hands out the photo as the image reference it is stored as", async () => {
      spyOnEntityGet(mockEntityService).mockResolvedValue(
        createTestEntity<AnchorProfileEntity>("anchor-profile", {
          id: "anchor-profile",
          content:
            "---\nname: The Fourth\nphoto: '![Sam and Becca](data:image/webp;base64,AAAA)'\n---\n",
        }),
      );
      mockGetEntityImpl = async (): Promise<AnchorProfileEntity> =>
        createTestEntity<AnchorProfileEntity>("anchor-profile", {
          id: "anchor-profile",
          content:
            "---\nname: The Fourth\nphoto: '![Sam and Becca](entity://image/sam-x-becca)'\n---\n",
        });

      await profileService.initialize();

      expect(profileService.getProfile().photo).toBe(
        "![Sam and Becca](entity://image/sam-x-becca)",
      );
    });

    it("should parse and return profile from cache when entity exists", async () => {
      // Create a mock entity with content
      const mockContent = `---
name: Rizom
kind: organization
description: Open-source collective building privacy-first tools
website: 'https://rizom.ai'
email: contact@rizom.ai
socialLinks:
  - platform: github
    url: 'https://github.com/rizom-ai'
---
`;
      const mockEntity = createTestEntity<AnchorProfileEntity>(
        "anchor-profile",
        {
          id: "anchor-profile",
          content: mockContent,
        },
      );

      // Control mock behavior to return the entity
      mockGetEntityImpl = async (): Promise<AnchorProfileEntity> => mockEntity;

      // Initialize to load the entity into cache
      await profileService.initialize();

      // Get profile should now return parsed content
      const profile = profileService.getProfile();

      expect(profile.name).toBe("Rizom");
      expect(profile.description).toBe(
        "Open-source collective building privacy-first tools",
      );
      expect(profile.website).toBe("https://rizom.ai");
      expect(profile.email).toBe("contact@rizom.ai");
      expect(profile.socialLinks).toHaveLength(1);
      expect(profile.socialLinks?.[0]).toMatchObject({
        platform: "github",
        url: "https://github.com/rizom-ai",
      });
    });
  });

  describe("initialize", () => {
    it("should create default profile entity when none exists", async () => {
      // Mock behavior: no existing profile
      mockGetEntityImpl = async (): Promise<AnchorProfileEntity | null> => null;

      await profileService.initialize();

      // Should have called createEntity
      expect(mockEntityService.createEntity).toHaveBeenCalledTimes(1);

      // Check that it created with default values
      const createCall = createEntitySpy.mock.calls[0]?.[0];
      expect(createCall).toEqual({
        entity: expect.objectContaining({
          id: "anchor-profile",
          entityType: "anchor-profile",
          content: expect.stringContaining("Unknown"),
        }),
        options: { carriesNoReadContent: true, bodyWrittenBy: "brain" },
      });
    });

    it("should not create entity when one already exists", async () => {
      // Mock behavior: existing entity with valid content
      const existingContent = `---
name: Existing Profile
kind: person
---
`;
      const mockEntity = createTestEntity<AnchorProfileEntity>(
        "anchor-profile",
        {
          id: "anchor-profile",
          content: existingContent,
        },
      );

      mockGetEntityImpl = async (): Promise<AnchorProfileEntity> => mockEntity;

      await profileService.initialize();

      // Should NOT have called createEntity
      expect(mockEntityService.createEntity).not.toHaveBeenCalled();
    });

    it("should not create default when profile appears after initial cache miss", async () => {
      const importedContent = `---
name: Imported Profile
kind: person
---
`;
      const importedEntity = createTestEntity<AnchorProfileEntity>(
        "anchor-profile",
        {
          id: "anchor-profile",
          content: importedContent,
        },
      );
      let getCalls = 0;
      mockGetEntityImpl = async (): Promise<AnchorProfileEntity | null> => {
        getCalls++;
        return getCalls === 1 ? null : importedEntity;
      };

      await profileService.initialize();

      expect(mockEntityService.createEntity).not.toHaveBeenCalled();
      expect(profileService.getProfile().name).toBe("Imported Profile");
    });

    it("should handle errors during entity creation gracefully", async () => {
      // Mock behavior: no existing entity
      mockGetEntityImpl = async (): Promise<AnchorProfileEntity | null> => null;

      // Mock behavior: createEntity throws error
      mockCreateEntityImpl = async (): Promise<never> => {
        throw new Error("Database error");
      };

      // "gracefully" is not just "did not throw": the service must still
      // answer with a usable profile after the write failed.
      await profileService.initialize();

      expect(profileService.getProfile().name.length).toBeGreaterThan(0);
    });
  });

  describe("refreshCache", () => {
    it("should reload profile from database after entity import", async () => {
      // Step 1: Initialize service with NO entity in database
      mockGetEntityImpl = async (): Promise<AnchorProfileEntity | null> => null;
      await profileService.initialize();

      // Verify service is using defaults since no entity exists yet
      let profile = profileService.getProfile();
      expect(profile.name).toBe("Unknown"); // Default name

      // Step 2: Simulate git-sync importing the entity AFTER initialization
      const importedContent = `---
name: Yeehaa
kind: person
description: 'Professional developer, writer, and knowledge worker'
email: yeehaa@rizom.ai
socialLinks:
  - platform: github
    url: 'https://github.com/yourusername'
    label: View my code on GitHub
---
`;
      const importedEntity = createTestEntity<AnchorProfileEntity>(
        "anchor-profile",
        {
          id: "anchor-profile",
          content: importedContent,
        },
      );

      // Change mock to return imported entity
      mockGetEntityImpl = async (): Promise<AnchorProfileEntity> =>
        importedEntity;

      // Step 3: refreshCache() reloads from database
      // (In production, message bus triggers this on entity:created/updated)
      await profileService.refreshCache();
      profile = profileService.getProfile();

      // Should now have imported data
      expect(profile.name).toBe("Yeehaa");
      expect(profile.email).toBe("yeehaa@rizom.ai");
      expect(profile.socialLinks).toHaveLength(1);
      expect(profile.socialLinks?.[0]?.platform).toBe("github");
    });
  });

  describe("custom default profile", () => {
    it("should use provided custom default profile instead of hardcoded default", async () => {
      const customProfile = {
        name: "Custom Organization",
        description: "Custom description",
        website: "https://example.com",
      };

      // Create fresh mock for this test
      const freshMockEntityService = createMockEntityService();
      spyOn(freshMockEntityService, "getEntityRaw").mockResolvedValue(null);
      spyOn(freshMockEntityService, "createEntity").mockResolvedValue({
        entityId: "anchor-profile",
        jobId: "job-123",
        skipped: false,
      });

      // Create a completely fresh service with custom profile
      const customService = AnchorProfileService.createFresh(
        freshMockEntityService,
        createSilentLogger(),
        customProfile,
      );

      // Without any entity in database, should return custom default
      const profile = customService.getProfile();

      expect(profile).toEqual(customProfile);
    });

    it("should create entity with custom default when none exists", async () => {
      const customProfile = {
        name: "Rizom",
        description: "Open-source collective",
        socialLinks: [
          { platform: "github" as const, url: "https://github.com/rizom-ai" },
        ],
      };

      const customService = AnchorProfileService.createFresh(
        mockEntityService,
        createSilentLogger(),
        customProfile,
      );

      // Mock behavior: no existing profile
      mockGetEntityImpl = async (): Promise<AnchorProfileEntity | null> => null;

      await customService.initialize();

      // Should have created entity with custom values
      expect(mockEntityService.createEntity).toHaveBeenCalledTimes(1);

      const createCall = createEntitySpy.mock.calls[0]?.[0];

      expect(createCall).toEqual({
        entity: expect.objectContaining({
          content: expect.stringContaining("Rizom"),
        }),
        options: { carriesNoReadContent: true, bodyWrittenBy: "brain" },
      });
      expect(createCall).toEqual({
        entity: expect.objectContaining({
          content: expect.stringContaining("Open-source collective"),
        }),
        options: { carriesNoReadContent: true, bodyWrittenBy: "brain" },
      });
      expect(createCall).not.toEqual({
        entity: expect.objectContaining({
          content: expect.stringContaining("Unknown"),
        }),
        options: { carriesNoReadContent: true, bodyWrittenBy: "brain" },
      });
    });

    it("should fall back to hardcoded default when custom profile is not provided", () => {
      const serviceWithoutCustom = AnchorProfileService.createFresh(
        mockEntityService,
        createSilentLogger(),
        undefined,
      );

      const profile = serviceWithoutCustom.getProfile();

      expect(profile).toEqual(AnchorProfileService.getDefaultProfile());
    });
  });
});
