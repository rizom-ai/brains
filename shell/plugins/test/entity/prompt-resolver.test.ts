import { describe, it, expect, beforeEach, mock } from "bun:test";
import { resolvePrompt } from "../../src/entity/prompt-resolver";
import type {
  BaseEntity,
  ContentVisibility,
  IEntityService,
} from "@brains/entity-service";
import { getVisibleContentVisibilities } from "@brains/entity-service";
import { createTestEntity } from "@brains/entity-service/test";

describe("resolvePrompt", () => {
  let mockGetEntity: ReturnType<typeof mock>;
  let mockCreateEntity: ReturnType<typeof mock>;
  let mockEntityService: Pick<
    IEntityService,
    "getEntity" | "createEntity" | "getEntityReadForm"
  >;

  beforeEach(() => {
    mockGetEntity = mock();
    mockCreateEntity = mock(() =>
      Promise.resolve({ entityId: "test", jobId: "" }),
    );
    // The copies here are whole documents, as a read of a document type is.
    mockEntityService = {
      getEntity: mockGetEntity,
      createEntity: mockCreateEntity,
      getEntityReadForm: (): "document" => "document",
    };
  });

  it("materializes a missing default in each brain's own store", async () => {
    const store = (): Pick<
      IEntityService,
      "getEntity" | "createEntity" | "getEntityReadForm"
    > => ({
      getEntity: mock(() => Promise.resolve(null)),
      getEntityReadForm: () => "document",
      createEntity: mock(() =>
        Promise.resolve({ entityId: "x", jobId: "", skipped: false }),
      ),
    });
    const first = store();
    const second = store();

    await resolvePrompt(first, "blog:generation", "Default");
    await resolvePrompt(second, "blog:generation", "Default");

    expect(first.createEntity).toHaveBeenCalledTimes(1);
    expect(second.createEntity).toHaveBeenCalledTimes(1);
  });

  it("should return entity body when prompt entity exists", async () => {
    mockGetEntity.mockResolvedValue({
      id: "blog-generation",
      entityType: "prompt",
      content:
        "---\ntitle: Blog Generation\ntarget: blog:generation\n---\nCustom prompt text.",
      metadata: { title: "Blog Generation", target: "blog:generation" },
    });

    const result = await resolvePrompt(
      mockEntityService,
      "blog:generation",
      "Default fallback prompt",
    );

    expect(result).toBe("Custom prompt text.");
    expect(mockGetEntity).toHaveBeenCalledWith({
      entityType: "prompt",
      id: "blog-generation",
      visibilityScope: "restricted",
    });
  });

  it("reads an edited prompt on the next call", async () => {
    const prompt = (body: string): Record<string, unknown> => ({
      id: "blog-generation",
      entityType: "prompt",
      content: `---\ntitle: Blog Generation\ntarget: blog:generation\n---\n${body}`,
      metadata: {},
    });
    mockGetEntity.mockResolvedValue(prompt("First."));
    expect(
      await resolvePrompt(mockEntityService, "blog:generation", "fallback"),
    ).toBe("First.");

    mockGetEntity.mockResolvedValue(prompt("Edited."));
    expect(
      await resolvePrompt(mockEntityService, "blog:generation", "fallback"),
    ).toBe("Edited.");
  });

  it("should return fallback when no prompt entity exists", async () => {
    mockGetEntity.mockResolvedValue(null);

    const result = await resolvePrompt(
      mockEntityService,
      "blog:generation",
      "Default fallback prompt",
    );

    expect(result).toBe("Default fallback prompt");
  });

  it("should return fallback when entity lookup throws", async () => {
    mockGetEntity.mockRejectedValue(new Error("DB error"));

    const result = await resolvePrompt(
      mockEntityService,
      "blog:generation",
      "Default fallback prompt",
    );

    expect(result).toBe("Default fallback prompt");
  });

  it("should extract body from markdown (strip frontmatter)", async () => {
    mockGetEntity.mockResolvedValue({
      id: "blog-generation",
      entityType: "prompt",
      content:
        "---\ntitle: Blog\ntarget: blog:generation\n---\n\nThe actual prompt body.",
      metadata: {},
    });

    const result = await resolvePrompt(
      mockEntityService,
      "blog:generation",
      "fallback",
    );

    expect(result).toBe("The actual prompt body.");
    expect(result).not.toContain("---");
    expect(result).not.toContain("title:");
  });

  it("should convert target to entity ID (colon to dash)", async () => {
    mockGetEntity.mockResolvedValue(null);

    await resolvePrompt(mockEntityService, "social-media:linkedin", "fallback");

    expect(mockGetEntity).toHaveBeenCalledWith({
      entityType: "prompt",
      id: "social-media-linkedin",
      visibilityScope: "restricted",
    });
  });

  it("uses a Shared prompt and leaves its default unwritten", async () => {
    // Reads as the entity service does: an unscoped read fails closed to public.
    mockGetEntity.mockImplementation(
      async ({
        visibilityScope,
      }: {
        visibilityScope?: ContentVisibility;
      }): Promise<BaseEntity | null> =>
        getVisibleContentVisibilities(visibilityScope ?? "public").includes(
          "shared",
        )
          ? createTestEntity("prompt", {
              id: "blog-generation",
              visibility: "shared",
              content:
                "---\ntitle: Blog\ntarget: blog:generation\n---\nShared prompt.",
            })
          : null,
    );

    const result = await resolvePrompt(
      mockEntityService,
      "blog:generation",
      "fallback",
    );

    expect(result).toBe("Shared prompt.");
    expect(mockCreateEntity).not.toHaveBeenCalled();
  });

  describe("auto-materialization", () => {
    it("should create prompt entity from fallback when none exists", async () => {
      mockGetEntity.mockResolvedValue(null);

      await resolvePrompt(
        mockEntityService,
        "blog:generation",
        "You write blog posts in a distinctive voice.",
      );

      expect(mockCreateEntity).toHaveBeenCalledTimes(1);
      expect(mockCreateEntity).toHaveBeenCalledWith({
        entity: expect.objectContaining({
          id: "blog-generation",
          entityType: "prompt",
          metadata: expect.objectContaining({
            title: "Blog generation",
            target: "blog:generation",
          }),
        }),
        options: { contentForm: "document", carriesNoReadContent: true },
      });
    });

    it("records the hash of the default a created copy was written from", async () => {
      mockGetEntity.mockResolvedValue(null);

      await resolvePrompt(mockEntityService, "blog:generation", "Write.");

      expect(mockCreateEntity).toHaveBeenCalledWith({
        entity: expect.objectContaining({
          content: expect.stringContaining("defaultHash: "),
          metadata: expect.objectContaining({
            defaultHash: expect.any(String),
          }),
        }),
        options: { contentForm: "document", carriesNoReadContent: true },
      });
    });

    it("should not create entity when one already exists", async () => {
      mockGetEntity.mockResolvedValue({
        id: "blog-generation",
        entityType: "prompt",
        content: "---\ntitle: Blog\ntarget: blog:generation\n---\nCustom.",
        metadata: {},
      });

      await resolvePrompt(mockEntityService, "blog:generation", "fallback");

      expect(mockCreateEntity).not.toHaveBeenCalled();
    });

    it("should only attempt creation once per target", async () => {
      mockGetEntity.mockResolvedValue(null);

      await resolvePrompt(mockEntityService, "blog:generation", "fallback");
      await resolvePrompt(mockEntityService, "blog:generation", "fallback");

      expect(mockCreateEntity).toHaveBeenCalledTimes(1);
    });

    it("should handle creation failure silently", async () => {
      mockGetEntity.mockResolvedValue(null);
      mockCreateEntity.mockRejectedValue(
        new Error("entity type not registered"),
      );

      const result = await resolvePrompt(
        mockEntityService,
        "blog:generation",
        "fallback prompt",
      );

      expect(result).toBe("fallback prompt");
    });

    it("keeps acronyms in titles derived from a target", async () => {
      mockGetEntity.mockResolvedValue(null);

      await resolvePrompt(
        mockEntityService,
        "conversation-memory:ai-response",
        "fallback",
      );

      expect(mockCreateEntity).toHaveBeenCalledWith({
        entity: expect.objectContaining({
          metadata: expect.objectContaining({
            title: "Conversation memory AI response",
          }),
        }),
        options: { contentForm: "document", carriesNoReadContent: true },
      });
    });

    it("should generate correct title from target", async () => {
      mockGetEntity.mockResolvedValue(null);

      await resolvePrompt(
        mockEntityService,
        "social-media:linkedin",
        "fallback",
      );

      expect(mockCreateEntity).toHaveBeenCalledWith({
        entity: expect.objectContaining({
          metadata: expect.objectContaining({
            title: "Social media LinkedIn",
          }),
        }),
        options: { contentForm: "document", carriesNoReadContent: true },
      });
    });
  });
});
