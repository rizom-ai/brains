import { createMockTemplateRegistry } from "@brains/templates/test";
import { createMockAIService } from "@brains/ai-service/test";
import {
  createMockEntityService,
  createTestEntity,
} from "@brains/entity-service/test";
import { describe, it, expect, beforeEach, mock, spyOn } from "bun:test";
import { getVisibleContentVisibilities } from "@brains/entity-service";
import type {
  BaseEntity,
  DataSourceGenerationContext,
  GetEntityRequest,
} from "@brains/entity-service";
import { AIContentDataSource } from "../src/datasources/ai-content-datasource";
import type { IAIService } from "@brains/ai-service";
import type { IEntityService, SearchResult } from "@brains/plugins";
import { EntityUrlGenerator } from "@brains/site-composition";
import type { Template } from "@brains/templates";
import { z } from "@brains/utils/zod";

const messageSchema = z.object({ message: z.string() });
type Message = z.output<typeof messageSchema>;

const defaultIdentityContent = `# Identity

**Name:** Test Brain
**Role:** Personal knowledge assistant
**Purpose:** Help organize and retrieve information
**Values:** clarity, accuracy`;

const defaultProfileContent = `# Profile

**Name:** Jan Hein
**Description:** Educator and technologist
**Email:** test@example.com
**Website:** https://example.com`;

const testTemplate: Template = {
  name: "test-template",
  description: "Test template",
  basePrompt: "You are a helpful assistant.",
  schema: z.object({ message: z.string() }),
  requiredPermission: "public",
  useKnowledgeContext: true,
};

function createSearchEntity(overrides: {
  id: string;
  entityType: string;
  content: string;
  metadata?: Record<string, unknown>;
  excerpt: string;
}): SearchResult {
  return {
    entity: {
      id: overrides.id,
      entityType: overrides.entityType,
      content: overrides.content,
      metadata: overrides.metadata ?? {},
      visibility: "public",
      contentHash: "abc",
      created: "2024-01-01",
      updated: "2024-01-01",
    },
    score: 0.9,
    excerpt: overrides.excerpt,
  };
}

function createDataSourceWithSearch(
  searchResults: ReturnType<typeof createSearchEntity>[],
  aiService: IAIService,
  templateRegistry: ReturnType<typeof createMockTemplateRegistry>,
  getIdentityContent: () => string,
  getProfileContent: () => string,
  siteBaseUrl?: string,
): AIContentDataSource {
  const entityService = createMockEntityService({
    returns: { search: searchResults },
  });

  return new AIContentDataSource(
    aiService,
    entityService,
    templateRegistry,
    getIdentityContent,
    getProfileContent,
    entityUrls,
    siteBaseUrl,
  );
}

const entityUrls = new EntityUrlGenerator({
  post: { label: "Post" },
  deck: { label: "Deck" },
  note: { label: "Note" },
});

describe("AIContentDataSource", () => {
  let aiContentDataSource: AIContentDataSource;
  let mockAIService: IAIService;
  let mockGenerateObject: ReturnType<typeof mock>;
  let mockEntityService: IEntityService;
  let mockTemplateRegistry: ReturnType<typeof createMockTemplateRegistry>;
  let mockTemplateGet: ReturnType<typeof mock>;
  let mockGetIdentityContent: ReturnType<typeof mock>;
  let mockGetProfileContent: ReturnType<typeof mock>;

  it("forwards the worker signal to the AI provider", async () => {
    const controller = new AbortController();
    await aiContentDataSource.generate(
      { templateName: "test-template" },
      messageSchema,
      controller.signal,
    );
    expect(mockGenerateObject.mock.calls[0]?.[3]).toBe(controller.signal);
    expect(mockEntityService.search).toHaveBeenCalledWith(
      expect.objectContaining({
        options: expect.objectContaining({ signal: controller.signal }),
      }),
    );
  });

  it("stops before prompt/knowledge lookup when already aborted", async () => {
    const reason = new Error("cancelled worker");
    await expect(
      aiContentDataSource.generate(
        { templateName: "test-template" },
        messageSchema,
        AbortSignal.abort(reason),
      ),
    ).rejects.toBe(reason);
    expect(mockEntityService.search).not.toHaveBeenCalled();
    expect(mockGenerateObject).not.toHaveBeenCalled();
  });

  it("does not call AI after cancellation during knowledge retrieval", async () => {
    const controller = new AbortController();
    const reason = new Error("cancelled retrieval");
    spyOn(mockEntityService, "search").mockImplementation(async () => {
      controller.abort(reason);
      return [];
    });
    await expect(
      aiContentDataSource.generate(
        { templateName: "test-template" },
        messageSchema,
        controller.signal,
      ),
    ).rejects.toBe(reason);
    expect(mockGenerateObject).not.toHaveBeenCalled();
  });

  it("rejects provider output returned after cancellation", async () => {
    const controller = new AbortController();
    const reason = new Error("cancelled provider");
    mockGenerateObject.mockImplementationOnce(async () => {
      controller.abort(reason);
      return {
        object: { message: "late" },
        usage: { promptTokens: 0, completionTokens: 0, totalTokens: 0 },
      };
    });
    await expect(
      aiContentDataSource.generate(
        { templateName: "test-template" },
        messageSchema,
        controller.signal,
      ),
    ).rejects.toBe(reason);
  });

  function getSystemPrompt(): string {
    return mockGenerateObject.mock.calls[0]?.[0];
  }

  function getUserPrompt(): string {
    return mockGenerateObject.mock.calls[0]?.[1];
  }

  async function generate(
    prompt: string,
    templateName = "test-template",
    conversationHistory?: string,
    context: {
      representedIdentity?: "brain" | "anchor" | "none";
      styleGuide?: { voice?: string; visual?: string };
    } = {},
  ): Promise<Message> {
    return aiContentDataSource.generate(
      { templateName, prompt, conversationHistory, ...context },
      messageSchema,
    );
  }

  beforeEach(() => {
    mockAIService = createMockAIService({
      returns: { generateObject: { message: "Test response" } },
    });
    // Spied rather than asserted into a mock: spyOn types the recorded calls
    // by the member it wraps.
    mockGenerateObject = spyOn(mockAIService, "generateObject");

    mockEntityService = createMockEntityService();

    mockTemplateRegistry = createMockTemplateRegistry({
      returns: { get: testTemplate },
    });
    mockTemplateGet = spyOn(mockTemplateRegistry, "get");

    mockGetIdentityContent = mock(() => defaultIdentityContent);
    mockGetProfileContent = mock(() => defaultProfileContent);

    aiContentDataSource = new AIContentDataSource(
      mockAIService,
      mockEntityService,
      mockTemplateRegistry,
      mockGetIdentityContent,
      mockGetProfileContent,
      entityUrls,
    );
  });

  describe("metadata", () => {
    it("should have correct id", () => {
      expect(aiContentDataSource.id).toBe("ai-content");
    });

    it("should have correct name", () => {
      expect(aiContentDataSource.name).toBe("AI Content Generator");
    });

    it("should have correct description", () => {
      expect(aiContentDataSource.description).toBe(
        "Generates content using AI based on templates and prompts",
      );
    });
  });

  describe("buildSystemPrompt with identity content", () => {
    it("should include identity content in system prompt", async () => {
      await generate("Hello");

      expect(mockGenerateObject.mock.calls.length).toBeGreaterThan(0);
      const systemPrompt = getSystemPrompt();
      expect(systemPrompt).toContain("# Brain Identity");
      expect(systemPrompt).toContain("Personal knowledge assistant");
      expect(systemPrompt).toContain("Help organize and retrieve information");
      expect(systemPrompt).toContain("clarity");
    });
  });

  describe("buildSystemPrompt with profile content", () => {
    it("should include profile content in system prompt", async () => {
      await generate("Hello");

      expect(mockGenerateObject.mock.calls.length).toBeGreaterThan(0);
      const systemPrompt = getSystemPrompt();
      expect(systemPrompt).toContain("# Represented Anchor");
      expect(systemPrompt).toContain("Jan Hein");
      expect(systemPrompt).toContain("Educator and technologist");
    });

    it("should include template instructions in system prompt", async () => {
      await generate("Hello");

      expect(mockGenerateObject.mock.calls.length).toBeGreaterThan(0);
      const systemPrompt = getSystemPrompt();
      expect(systemPrompt).toContain("# Instructions");
      expect(systemPrompt).toContain("You are a helpful assistant.");
    });

    it("includes only brain identity when the workflow represents the brain", async () => {
      await generate("Hello", "test-template", undefined, {
        representedIdentity: "brain",
      });

      expect(getSystemPrompt()).toContain("# Brain Identity");
      expect(getSystemPrompt()).not.toContain("# Represented Anchor");
    });

    it("omits identity context for neutral workflows", async () => {
      await generate("Hello", "test-template", undefined, {
        representedIdentity: "none",
      });

      expect(getSystemPrompt()).not.toContain("# Brain Identity");
      expect(getSystemPrompt()).not.toContain("# Represented Anchor");
    });

    it("injects the facets present in the style-guide payload, independently of represented identity", async () => {
      await generate("Hello", "test-template", undefined, {
        representedIdentity: "none",
        styleGuide: { voice: "Voice: concise and grounded" },
      });

      expect(getSystemPrompt()).toContain("# Style Guide");
      expect(getSystemPrompt()).toContain("Voice: concise and grounded");
      expect(getSystemPrompt()).not.toContain("## Visual");
      expect(getSystemPrompt()).not.toContain("# Brain Identity");
    });

    it("injects both facets when the payload carries voice and visual", async () => {
      await generate("Hello", "test-template", undefined, {
        representedIdentity: "none",
        styleGuide: {
          voice: "Voice: concise and grounded",
          visual: "Visual: bold geometric collage",
        },
      });

      expect(getSystemPrompt()).toContain("## Voice");
      expect(getSystemPrompt()).toContain("Voice: concise and grounded");
      expect(getSystemPrompt()).toContain("## Visual");
      expect(getSystemPrompt()).toContain("bold geometric collage");
    });

    it("omits style guidance when no style-guide payload is supplied", async () => {
      await generate("Hello", "test-template", undefined, {
        representedIdentity: "none",
      });

      expect(getSystemPrompt()).not.toContain("# Style Guide");
    });

    it("states that the style guide governs voice and form over the instructions", async () => {
      await generate("Hello", "test-template", undefined, {
        styleGuide: { voice: "Voice: full paragraphs" },
      });

      const systemPrompt = getSystemPrompt();
      expect(systemPrompt).toContain("# Precedence");
      expect(systemPrompt).toContain(
        "When either conflicts with the style guide on voice or form, follow the style guide.",
      );
      expect(systemPrompt.indexOf("# Style Guide")).toBeLessThan(
        systemPrompt.indexOf("# Precedence"),
      );
      expect(systemPrompt.indexOf("# Precedence")).toBeLessThan(
        systemPrompt.indexOf("# Instructions"),
      );
    });

    it("puts the request's additional instructions under the style guide on voice and form", async () => {
      await generate(
        "Make it engaging with a compelling hook",
        "test-template",
        undefined,
        {
          styleGuide: { voice: "Voice: full paragraphs" },
        },
      );

      expect(getSystemPrompt()).toContain(
        "The instructions below and any additional instructions in the request govern the task",
      );
      expect(getUserPrompt()).toContain(
        "Additional instructions: Make it engaging with a compelling hook",
      );
    });

    it("states no precedence when no style-guide payload is supplied", async () => {
      await generate("Hello");

      expect(getSystemPrompt()).not.toContain("# Precedence");
    });

    it("states no precedence when the style-guide payload has no facets", async () => {
      await generate("Hello", "test-template", undefined, { styleGuide: {} });

      expect(getSystemPrompt()).not.toContain("# Precedence");
    });
  });

  describe("entity context with URLs", () => {
    it("should include URLs in entity context when siteBaseUrl is provided", async () => {
      const ds = createDataSourceWithSearch(
        [
          createSearchEntity({
            id: "my-blog-post",
            entityType: "post",
            content: "Test content",
            metadata: { slug: "my-blog-post" },
            excerpt: "This is a test blog post about AI",
          }),
        ],
        mockAIService,
        mockTemplateRegistry,
        mockGetIdentityContent,
        mockGetProfileContent,
        "yeehaa.io",
      );

      await ds.generate(
        { templateName: "test-template", prompt: "Tell me about AI" },
        messageSchema,
      );

      expect(getUserPrompt()).toContain("https://yeehaa.io/posts/my-blog-post");
    });

    it("should normalize siteBaseUrl with protocol", async () => {
      const ds = createDataSourceWithSearch(
        [
          createSearchEntity({
            id: "my-blog-post",
            entityType: "post",
            content: "Test content",
            metadata: { slug: "my-blog-post" },
            excerpt: "This is a test blog post about AI",
          }),
        ],
        mockAIService,
        mockTemplateRegistry,
        mockGetIdentityContent,
        mockGetProfileContent,
        "https://yeehaa.io/",
      );

      await ds.generate(
        { templateName: "test-template", prompt: "Tell me about AI" },
        messageSchema,
      );

      expect(getUserPrompt()).toContain("https://yeehaa.io/posts/my-blog-post");
      expect(getUserPrompt()).not.toContain("https://https://");
    });

    it("should use entity slug for URL when available", async () => {
      const ds = createDataSourceWithSearch(
        [
          createSearchEntity({
            id: "deck-123",
            entityType: "deck",
            content: "Test deck",
            metadata: { slug: "my-presentation-slug" },
            excerpt: "A presentation about testing",
          }),
        ],
        mockAIService,
        mockTemplateRegistry,
        mockGetIdentityContent,
        mockGetProfileContent,
        "example.com",
      );

      await ds.generate(
        {
          templateName: "test-template",
          prompt: "Tell me about presentations",
        },
        messageSchema,
      );

      expect(getUserPrompt()).toContain(
        "https://example.com/decks/my-presentation-slug",
      );
    });

    it("should fall back to entity id when slug not available", async () => {
      const ds = createDataSourceWithSearch(
        [
          createSearchEntity({
            id: "note-456",
            entityType: "note",
            content: "Test note",
            excerpt: "A personal note",
          }),
        ],
        mockAIService,
        mockTemplateRegistry,
        mockGetIdentityContent,
        mockGetProfileContent,
        "example.com",
      );

      await ds.generate(
        { templateName: "test-template", prompt: "Find notes" },
        messageSchema,
      );

      expect(getUserPrompt()).toContain("https://example.com/notes/note-456");
    });

    it("should not include URLs when siteBaseUrl is not provided", async () => {
      const ds = createDataSourceWithSearch(
        [
          createSearchEntity({
            id: "my-blog-post",
            entityType: "post",
            content: "Test content",
            metadata: { slug: "my-blog-post" },
            excerpt: "This is a test blog post",
          }),
        ],
        mockAIService,
        mockTemplateRegistry,
        mockGetIdentityContent,
        mockGetProfileContent,
      );

      await ds.generate(
        { templateName: "test-template", prompt: "Tell me about blogs" },
        messageSchema,
      );

      const userPrompt = getUserPrompt();
      expect(userPrompt).not.toContain("https://");
      expect(userPrompt).toContain("[post] my-blog-post:");
    });
  });

  describe("generate", () => {
    it("should throw error if template not found", async () => {
      mockTemplateGet.mockReturnValue(undefined);

      await expect(generate("Hello", "nonexistent")).rejects.toThrow(
        "Template not found: nonexistent",
      );
    });

    it("should throw error if template has no basePrompt", async () => {
      mockTemplateGet.mockReturnValue({
        name: "no-prompt-template",
        description: "Template without basePrompt",
        schema: z.object({ message: z.string() }),
        requiredPermission: "public",
      });

      await expect(generate("Hello", "no-prompt-template")).rejects.toThrow(
        "must have basePrompt",
      );
    });

    it("should search for relevant entities", async () => {
      await generate("Find information about AI");

      expect(mockEntityService.search).toHaveBeenCalled();
    });

    it("should skip knowledge base search when knowledge context is disabled", async () => {
      mockTemplateGet.mockReturnValue({
        ...testTemplate,
        name: "topics:extraction",
        useKnowledgeContext: false,
      });

      await generate("Huge batch prompt", "topics:extraction");

      expect(mockEntityService.search).not.toHaveBeenCalled();
    });

    it("should skip knowledge base search when knowledge context is unset", async () => {
      mockTemplateGet.mockReturnValue({
        ...testTemplate,
        useKnowledgeContext: undefined,
      });

      await generate("Find information about AI");

      expect(mockEntityService.search).not.toHaveBeenCalled();
    });

    it("should include conversation history in prompt when provided", async () => {
      await generate(
        "What was I asking about?",
        "test-template",
        "User: Tell me about AI\nAssistant: AI is...",
      );

      expect(mockGenerateObject.mock.calls.length).toBeGreaterThan(0);
      const userPrompt = getUserPrompt();
      expect(userPrompt).toContain("Recent conversation context");
      expect(userPrompt).toContain("Tell me about AI");
    });

    it("sends the template instructions only in the system prompt", async () => {
      await generate("Hello");

      expect(getSystemPrompt()).toContain("You are a helpful assistant.");
      expect(getUserPrompt()).not.toContain("You are a helpful assistant.");
      expect(getUserPrompt()).toStartWith("Additional instructions: Hello");
    });

    it("sends a non-empty user prompt when the request carries no context", async () => {
      await aiContentDataSource.generate(
        { templateName: "test-template" },
        messageSchema,
      );

      expect(getUserPrompt()).toBe(
        "Generate the content described in your instructions.",
      );
    });

    it("should validate output against schema", async () => {
      mockGenerateObject.mockResolvedValue({
        object: { wrongField: "value" },
      });

      await expect(generate("Hello")).rejects.toThrow();
    });
  });

  describe("prompt entity override", () => {
    it("should use prompt entity content instead of template basePrompt when entity exists", async () => {
      // Mock: prompt entity exists for this template
      const mockGetEntity = spyOn(mockEntityService, "getEntity");
      mockGetEntity.mockResolvedValue(
        createTestEntity("prompt", {
          id: "test-template",
          content:
            "---\ntitle: Test Template\ntarget: test-template\n---\nCustom prompt from entity.",
          metadata: { title: "Test Template", target: "test-template" },
        }),
      );

      await generate("Hello");

      const systemPrompt = getSystemPrompt();
      expect(systemPrompt).toContain("Custom prompt from entity.");
      expect(systemPrompt).not.toContain("You are a helpful assistant.");
    });

    it("should fall back to template basePrompt when no prompt entity exists", async () => {
      const mockGetEntity = spyOn(mockEntityService, "getEntity");
      mockGetEntity.mockResolvedValue(null);

      await generate("Hello");

      const systemPrompt = getSystemPrompt();
      expect(systemPrompt).toContain("You are a helpful assistant.");
    });
  });

  describe("prompt visibility", () => {
    // A store that reads as the entity service does: an unscoped read fails
    // closed to public, and a read sees what its scope allows.
    function storeWithSharedPrompt(): {
      service: IEntityService;
      createEntity: ReturnType<typeof spyOn>;
    } {
      const prompt = createTestEntity("prompt", {
        id: "test-template",
        visibility: "shared",
        content:
          "---\ntitle: Test Template\ntarget: test-template\n---\nShared prompt from entity.",
        metadata: { title: "Test Template", target: "test-template" },
      });
      const service = createMockEntityService();
      spyOn(service, "getEntity").mockImplementation(
        async ({
          entityType,
          id,
          visibilityScope,
        }: GetEntityRequest): Promise<BaseEntity | null> =>
          entityType === "prompt" &&
          id === prompt.id &&
          getVisibleContentVisibilities(visibilityScope ?? "public").includes(
            prompt.visibility,
          )
            ? prompt
            : null,
      );
      return { service, createEntity: spyOn(service, "createEntity") };
    }

    function dataSourceOver(service: IEntityService): AIContentDataSource {
      return new AIContentDataSource(
        mockAIService,
        service,
        mockTemplateRegistry,
        mockGetIdentityContent,
        mockGetProfileContent,
        entityUrls,
      );
    }

    it("uses a Shared prompt for unscoped generation without rewriting its default", async () => {
      const { service, createEntity } = storeWithSharedPrompt();

      await dataSourceOver(service).generate(
        { templateName: "test-template", prompt: "Hello" },
        messageSchema,
      );

      const systemPrompt = getSystemPrompt();
      expect(systemPrompt).toContain("Shared prompt from entity.");
      expect(systemPrompt).not.toContain("You are a helpful assistant.");
      expect(createEntity).not.toHaveBeenCalled();
    });

    it("uses a Shared prompt when a public caller's generation is scoped", async () => {
      const { service, createEntity } = storeWithSharedPrompt();
      const reads: DataSourceGenerationContext = {
        visibilityScope: "public",
        getEntity: (entityType, id) =>
          service.getEntity({ entityType, id, visibilityScope: "public" }),
        search: async () => [],
      };

      await dataSourceOver(service).generateScoped(
        { templateName: "test-template", prompt: "Hello" },
        messageSchema,
        reads,
      );

      const systemPrompt = getSystemPrompt();
      expect(systemPrompt).toContain("Shared prompt from entity.");
      expect(systemPrompt).not.toContain("You are a helpful assistant.");
      expect(createEntity).not.toHaveBeenCalled();
    });
  });
});
