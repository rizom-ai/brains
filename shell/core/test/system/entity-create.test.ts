import {
  expectConfirmationArgs,
  expectToolError,
  expectToolSuccess,
} from "@brains/mcp-service/test";
import { describe, expect, it, beforeEach, spyOn } from "bun:test";
import { authenticatedUserId } from "@brains/contracts";
import { createSystemTools } from "../../src/system/tools";
import { entityActionRefusal } from "../../src/system/entity-action-policy";
import {
  createInputSchema,
  createOutputSchema,
  generateInputSchema,
} from "../../src/system/schemas";
import { createMockSystemServices } from "./mock-services";
import type {
  BaseEntity,
  EntityTypeConfig,
  CreateExecutionContext,
  CreateInput,
  CreateInterceptionResult,
} from "@brains/entity-service";
import type { Tool, ToolContext, ToolResponse } from "@brains/mcp-service";
import type { IConversationService } from "@brains/conversation-service";
import {
  EntityActionPermissionError,
  PermissionService,
  type UserPermissionLevel,
} from "@brains/templates";
import { z } from "@brains/utils/zod";
import { slugify } from "@brains/utils/string-utils";

const createEntityRequestSchema = z
  .object({
    options: z
      .object({
        eventContext: z
          .object({
            conversationId: z.string().optional(),
            channelId: z.string().optional(),
            runId: z.string().optional(),
            toolCallId: z.string().optional(),
            userPermissionLevel: z.string().optional(),
            actor: z.unknown().optional(),
            interfaceType: z.string().optional(),
          })
          .optional(),
      })
      .optional(),
  })
  .passthrough();

const enqueuedCreateJobSchema = z.object({
  targetEntityType: z.string(),
  targetEntityId: z.string(),
});

const enqueuedLinkJobSchema = z.object({
  url: z.string().url(),
  metadata: z.object({
    interfaceId: z.string(),
    userId: z.string(),
    channelId: z.string().optional(),
    channelName: z.string().optional(),
    timestamp: z.string(),
  }),
});

const URL_PATTERN = /https?:\/\/[^\s<>"{}|\\^`[\]]+?(?=[,;:\s]|$)/i;
type MockServices = ReturnType<typeof createMockSystemServices>;

// Entity types these tests treat as registered by an installed plugin. The
// create tool now rejects unregistered types up front, so every mock must
// register the types it exercises (mirrors real plugin registration).
const STANDARD_ENTITY_TYPES = [
  "base",
  "note",
  "post",
  "deck",
  "document",
  "image",
  "link",
  "agent",
  "social-post",
  "newsletter",
  "summary",
];

function createSeededSystemServices(
  overrides?: Partial<Parameters<typeof createMockSystemServices>[0]>,
): MockServices {
  const services = createMockSystemServices(overrides);
  services.registerEntityTypes(STANDARD_ENTITY_TYPES);
  return services;
}

/** Every upload ref reads as the PDF `brief.pdf`. */
const briefPdfUploads: MockServices["runtimeUploads"] = {
  // No retired namespace holds anything here.
  retire: async (): Promise<boolean> => false,
  scoped: () => ({
    readRecord: async (id: string) => ({
      id,
      ref: { kind: "upload", id },
      filename: "brief.pdf",
      mediaType: "application/pdf",
      sizeBytes: 8,
      createdAt: new Date(0).toISOString(),
    }),
    read: async (): Promise<never> => {
      throw new Error("A PDF's bytes are not read for its title");
    },
    save: async (): Promise<never> => {
      throw new Error("save is not reachable here");
    },
    remove: async (): Promise<never> => {
      throw new Error("remove is not reachable here");
    },
    toResponseBody: (): never => {
      throw new Error("toResponseBody is not reachable here");
    },
    prune: async (): Promise<never> => {
      throw new Error("prune is not reachable here");
    },
    getUploadDir: (): never => {
      throw new Error("getUploadDir is not reachable here");
    },
  }),
};

function extractFirstUrl(
  ...values: Array<string | undefined>
): string | undefined {
  for (const value of values) {
    const url = value?.match(URL_PATTERN)?.[0];
    if (url) return url;
  }

  return undefined;
}

async function resolveMockEntityByIdentifier(
  services: MockServices,
  entityType: string,
  identifier: string,
): Promise<BaseEntity | null> {
  const byId = await services.entityService.getEntity({
    entityType: entityType,
    id: identifier,
  });
  if (byId) return byId;

  const bySlug = await services.entityService.listEntities({
    entityType: entityType,
    options: {
      filter: { metadata: { slug: identifier } },
    },
  });
  if (bySlug[0]) return bySlug[0];

  const byTitle = await services.entityService.listEntities({
    entityType: entityType,
    options: {
      filter: { metadata: { title: identifier } },
    },
  });
  return byTitle[0] ?? null;
}

function registerLinkCreateInterceptor(services: MockServices): void {
  services.entityRegistry.registerCreateInterceptor(
    "link",
    async (
      input: CreateInput,
      executionContext: CreateExecutionContext,
    ): Promise<CreateInterceptionResult> => {
      if (input.content) {
        try {
          const adapter = services.entityRegistry.getAdapter("link");
          const parsed = adapter.fromMarkdown(input.content);
          const parsedMetadata = parsed.metadata;
          const parsedTitle =
            typeof parsedMetadata?.["title"] === "string"
              ? parsedMetadata["title"]
              : undefined;
          const parsedStatus =
            typeof parsedMetadata?.["status"] === "string"
              ? parsedMetadata["status"]
              : undefined;
          const parsedUrl = extractFirstUrl(input.content);

          if (parsedTitle && parsedStatus && parsedUrl) {
            const id =
              slugify(parsedUrl) ||
              slugify(parsedTitle) ||
              `${input.entityType}-${Date.now()}`;
            const now = new Date().toISOString();
            const result = await services.entityService.createEntity({
              entity: {
                id,
                entityType: input.entityType,
                content: input.content,
                metadata: {
                  title: parsedTitle,
                  status: parsedStatus,
                },
                created: now,
                updated: now,
              },
            });

            return {
              kind: "handled",
              result: {
                success: true,
                data: { entityId: result.entityId, status: "created" },
              },
            };
          }
        } catch {
          // Fall through: raw URLs should route to capture below.
        }
      }

      const url =
        input.url ?? extractFirstUrl(input.content, input.prompt, input.title);
      if (url) {
        const jobId = await services.jobs.enqueue({
          type: "link:capture",
          data: {
            url,
            metadata: {
              interfaceId: executionContext.interfaceType,
              userId: authenticatedUserId(executionContext) ?? "unknown",
              ...(executionContext.channelId
                ? { channelId: executionContext.channelId }
                : {}),
              ...(executionContext.channelName
                ? { channelName: executionContext.channelName }
                : {}),
              timestamp: new Date().toISOString(),
            },
          },
        });

        return {
          kind: "handled",
          result: {
            success: true,
            data: { status: "generating", jobId },
          },
        };
      }

      if (input.content) {
        return {
          kind: "handled",
          result: {
            success: false,
            error:
              "Direct link creation requires full link markdown/frontmatter, or provide a URL to capture.",
          },
        };
      }

      if (input.prompt) {
        return {
          kind: "handled",
          result: {
            success: false,
            error:
              "Link creation requires a URL in the prompt, content, or title, or full link markdown content for direct creation.",
          },
        };
      }

      return { kind: "continue", input };
    },
  );
}

function registerImageCreateInterceptor(services: MockServices): void {
  services.entityRegistry.registerCreateInterceptor(
    "image",
    async (input: CreateInput): Promise<CreateInterceptionResult> => {
      if (!input.targetEntityType || !input.targetEntityId) {
        return { kind: "continue", input };
      }

      const resolved = await resolveMockEntityByIdentifier(
        services,
        input.targetEntityType,
        input.targetEntityId,
      );
      if (!resolved) {
        return {
          kind: "handled",
          result: {
            success: false,
            error: `Target entity not found: ${input.targetEntityType}/${input.targetEntityId}`,
          },
        };
      }

      return {
        kind: "continue",
        input: {
          ...input,
          targetEntityId: resolved.id,
        },
      };
    },
  );
}

describe("system_create tool", () => {
  it("describes source text as exact user-provided content for direct save requests", () => {
    const textBranch = createInputSchema.shape.source.options.find(
      (option) => option.shape.kind.value === "text",
    );
    const contentField =
      textBranch && "content" in textBranch.shape
        ? textBranch.shape.content
        : undefined;

    expect(contentField?.description).toContain("direct save request");
  });

  it("exposes canonical visibility separately from exact source text", () => {
    const baseInput = {
      entityType: "note",
      source: { kind: "text" as const, content: "Exact note text" },
    };

    for (const visibility of ["public", "shared", "restricted"] as const) {
      expect(
        createInputSchema.safeParse({ ...baseInput, visibility }).success,
      ).toBe(true);
    }
    expect(
      createInputSchema.safeParse({ ...baseInput, visibility: "private" })
        .success,
    ).toBe(false);
    expect(createInputSchema.shape.visibility.description).toContain(
      "team/collaborator",
    );
  });

  it("tells models same-message direct save content is sufficient", () => {
    const services = createMockSystemServices();
    const tool = createSystemTools(services).find(
      (candidate) => candidate.name === "system_create",
    );

    expect(tool?.description).toContain(
      "If the user includes content in the same direct save request, use source.kind user-message",
    );
  });

  it("tells models frontmatter fences are content, not line boundaries", () => {
    const services = createMockSystemServices();
    const tool = createSystemTools(services).find(
      (candidate) => candidate.name === "system_create",
    );

    expect(tool?.description).toContain(
      "the fences are content, never boundaries",
    );
  });

  it("directs edits of known entities to system_update concisely", () => {
    const services = createMockSystemServices();
    const tool = createSystemTools(services).find(
      (candidate) => candidate.name === "system_create",
    );

    expect(tool?.description).toContain(
      "use system_update for entities already created or imported in this conversation",
    );
    expect(tool?.description).toContain(
      "even while an upload import is generating",
    );
  });

  let tools: Tool[];
  let services: ReturnType<typeof createMockSystemServices>;

  beforeEach(() => {
    services = createSeededSystemServices();
    registerLinkCreateInterceptor(services);
    registerImageCreateInterceptor(services);
    tools = createSystemTools(services);
  });

  interface CreateToolTestContext {
    interfaceType?: string;
    userId?: string;
    conversationId?: string;
    channelId?: string;
    channelName?: string;
    runId?: string;
    toolCallId?: string;
    userPermissionLevel?: UserPermissionLevel;
  }

  interface EntityRefInput {
    entityType: string;
    entityId: string;
  }

  interface AttachmentRefInput {
    source: EntityRefInput;
    attachmentType: string;
  }

  function toAttachmentRefInput(
    value: unknown,
  ): AttachmentRefInput | undefined {
    if (!value || typeof value !== "object") return undefined;
    const record = z.record(z.string(), z.unknown()).parse(value);
    const nestedSource = record["source"];
    if (nestedSource && typeof nestedSource === "object") {
      const sourceRecord = z
        .record(z.string(), z.unknown())
        .parse(nestedSource);
      if (
        typeof sourceRecord["entityType"] === "string" &&
        typeof sourceRecord["entityId"] === "string" &&
        typeof record["attachmentType"] === "string"
      ) {
        return {
          source: {
            entityType: sourceRecord["entityType"],
            entityId: sourceRecord["entityId"],
          },
          attachmentType: record["attachmentType"],
        };
      }
    }
    if (
      typeof record["sourceEntityType"] === "string" &&
      typeof record["sourceEntityId"] === "string" &&
      typeof record["attachmentType"] === "string"
    ) {
      return {
        source: {
          entityType: record["sourceEntityType"],
          entityId: record["sourceEntityId"],
        },
        attachmentType: record["attachmentType"],
      };
    }
    return undefined;
  }

  function buildContext(context?: CreateToolTestContext): ToolContext {
    return {
      interfaceType: context?.interfaceType ?? "test",
      actor: {
        kind: "user",
        userId: context?.userId ?? "test",
      },
      ...(context?.conversationId
        ? { conversationId: context.conversationId }
        : {}),
      ...(context?.channelId ? { channelId: context.channelId } : {}),
      ...(context?.channelName ? { channelName: context.channelName } : {}),
      ...(context?.runId ? { runId: context.runId } : {}),
      ...(context?.toolCallId ? { toolCallId: context.toolCallId } : {}),
      ...(context?.userPermissionLevel
        ? { userPermissionLevel: context.userPermissionLevel }
        : {}),
    };
  }

  function withSource(input: Record<string, unknown>): Record<string, unknown> {
    if (input["source"]) return input;
    const {
      content,
      document,
      prompt,
      url,
      upload,
      transform,
      sourceAttachment,
      from,
      ...rest
    } = input;
    if (typeof document === "string")
      return { ...rest, source: { kind: "document", document } };
    if (typeof content === "string" && content.trim().length > 0) {
      return transform === undefined || transform === ""
        ? { ...rest, source: { kind: "text", content } }
        : { ...rest, transform, source: { kind: "text", content } };
    }
    if (typeof prompt === "string" && prompt.trim().length > 0) {
      return { ...rest, source: { kind: "generate", prompt } };
    }
    if (typeof url === "string" && url.trim().length > 0) {
      return { ...rest, source: { kind: "url", url } };
    }
    if (
      typeof upload === "object" &&
      upload !== null &&
      "id" in upload &&
      transform === "extract-markdown"
    ) {
      return { ...rest, source: { kind: "upload", id: upload.id, transform } };
    }
    if (sourceAttachment && typeof sourceAttachment === "object") {
      return { ...rest, source: { kind: "attachment", ...sourceAttachment } };
    }
    if (from && typeof from === "object") {
      const messageId = z
        .looseObject({ messageId: z.unknown() })
        .parse(from).messageId;
      return {
        ...rest,
        source: {
          kind: "prior-response",
          ...(typeof messageId === "string" ? { messageId } : {}),
        },
      };
    }
    return input;
  }

  // ToolConfirmation.args is `unknown` by contract, so replaying a confirmation
  // means validating the shape rather than asserting it.
  const confirmationArgsSchema = z.record(z.string(), z.unknown());
  function confirmationArgs(args: unknown): Record<string, unknown> {
    return confirmationArgsSchema.parse(args);
  }

  function execRaw(
    input: Record<string, unknown>,
    context?: CreateToolTestContext,
  ): Promise<ToolResponse> {
    const tool = tools.find((t) => t.name === "system_create");
    if (!tool) throw new Error("system_create not found");
    return tool.handler(withSource(input), buildContext(context));
  }

  async function exec(
    input: Record<string, unknown>,
    context?: CreateToolTestContext,
  ): Promise<ToolResponse> {
    const result = await execRaw(input, context);
    if (!("needsConfirmation" in result)) return result;
    return execRaw(confirmationArgs(result.args), context);
  }

  function withGenerateSource(
    input: Record<string, unknown>,
  ): Record<string, unknown> {
    if (input["operation"]) return input;
    const {
      entityType,
      title,
      prompt,
      source,
      sourceAttachment,
      replace,
      targetEntityType,
      targetEntityId,
      ...rest
    } = input;

    const promptValue = typeof prompt === "string" ? prompt : undefined;
    let promptSource: EntityRefInput | undefined;
    if (source && typeof source === "object") {
      const sourceRecord = z.record(z.string(), z.unknown()).parse(source);
      if (
        typeof sourceRecord["entityType"] === "string" &&
        typeof sourceRecord["entityId"] === "string"
      ) {
        promptSource = {
          entityType: sourceRecord["entityType"],
          entityId: sourceRecord["entityId"],
        };
      }
      if (sourceRecord["kind"] === "prompt") {
        const sourcePrompt = sourceRecord["prompt"];
        if (typeof sourcePrompt === "string") {
          return withGenerateSource({
            ...rest,
            entityType,
            title,
            prompt: sourcePrompt,
            targetEntityType,
            targetEntityId,
          });
        }
      }
      if (sourceRecord["kind"] === "attachment") {
        const attachmentRef = toAttachmentRefInput(sourceRecord);
        if (attachmentRef) {
          return {
            ...rest,
            operation: {
              kind: "attachment",
              ...attachmentRef,
              ...(typeof title === "string" ? { title } : {}),
              ...(replace === true ? { replace } : {}),
            },
          };
        }
      }
    }

    const attachmentRef = toAttachmentRefInput(sourceAttachment);
    if (attachmentRef) {
      return {
        ...rest,
        operation: {
          kind: "attachment",
          ...attachmentRef,
          ...(typeof title === "string" ? { title } : {}),
          ...(replace === true ? { replace } : {}),
        },
      };
    }
    if (promptValue && promptValue.trim().length > 0) {
      if (
        entityType === "image" &&
        typeof targetEntityType === "string" &&
        typeof targetEntityId === "string"
      ) {
        return {
          ...rest,
          operation: {
            kind: "cover-image",
            target: {
              entityType: targetEntityType,
              entityId: targetEntityId,
            },
            ...(typeof title === "string" ? { title } : {}),
            prompt: promptValue,
          },
        };
      }
      if (entityType === "image") {
        return {
          ...rest,
          operation: {
            kind: "standalone-image",
            ...(typeof title === "string" ? { title } : {}),
            prompt: promptValue,
          },
        };
      }
      return {
        ...rest,
        operation: {
          kind: promptSource ? "prompt-from-source" : "prompt",
          entityType,
          ...(typeof title === "string" ? { title } : {}),
          ...(promptSource ? { source: promptSource } : {}),
          prompt: promptValue,
        },
      };
    }
    return input;
  }

  function execGenerateRaw(
    input: Record<string, unknown>,
    context?: CreateToolTestContext,
  ): Promise<ToolResponse> {
    const tool = tools.find((t) => t.name === "system_generate");
    if (!tool) throw new Error("system_generate not found");
    return tool.handler(withGenerateSource(input), buildContext(context));
  }

  async function execGenerate(
    input: Record<string, unknown>,
    context?: CreateToolTestContext,
  ): Promise<ToolResponse> {
    const result = await execGenerateRaw(input, context);
    if (!("needsConfirmation" in result)) return result;
    return execGenerateRaw(confirmationArgs(result.args), context);
  }

  it("rejects unregistered entity types before confirming or generating", async () => {
    const result = await execGenerateRaw({
      entityType: "post",
      title: "Queens Are Not Invincible",
      prompt: "Write a fuller article from the outline.",
    });

    // Sanity: "post" is registered in this suite, so it must NOT be rejected.
    expect(result).not.toMatchObject({ success: false });

    const unregistered = await execGenerateRaw({
      entityType: "blog-post",
      title: "Queens Are Not Invincible",
      prompt: "Write a fuller article from the outline.",
    });

    expect(unregistered).toMatchObject({ success: false });
    expect(expectToolError(unregistered).error).toContain(
      'Entity type "blog-post" is not available in this brain.',
    );
    // No confirmation card and no generation job for an unregistered type.
    expect(unregistered).not.toHaveProperty("needsConfirmation");
    expect(services.getLastEnqueuedJob()).toBeUndefined();
  });

  it("rejects creating an entity that already exists and routes to update", async () => {
    const now = new Date().toISOString();
    await services.entityService.createEntity({
      entity: {
        id: "resilience-is-not-redundancy",
        entityType: "post",
        content: "# Resilience Is Not Redundancy",
        metadata: {
          title: "Resilience Is Not Redundancy",
          status: "published",
        },
        created: now,
        updated: now,
      },
    });
    const before = await services.entityService.listEntities({
      entityType: "post",
    });

    // Misrouted status change: "make the Resilience post a draft" reaches
    // system_create instead of system_update. The derived id resolves to the
    // existing post, so the tool must refuse and name the right tool — before
    // any confirmation card — instead of silently minting a deduped copy.
    const result = await execRaw({
      entityType: "post",
      title: "Resilience Is Not Redundancy",
      content: "# Resilience Is Not Redundancy\n\nMake this a draft.",
    });

    expect(result).toMatchObject({ success: false });
    expect(expectToolError(result).error).toContain("use system_update");
    expect(result).not.toHaveProperty("needsConfirmation");

    const after = await services.entityService.listEntities({
      entityType: "post",
    });
    expect(after.length).toBe(before.length);
  });

  it("allows replace:true to bypass the already-exists guard", async () => {
    const now = new Date().toISOString();
    await services.entityService.createEntity({
      entity: {
        id: "resilience-is-not-redundancy",
        entityType: "post",
        content: "# Resilience Is Not Redundancy",
        metadata: { title: "Resilience Is Not Redundancy" },
        created: now,
        updated: now,
      },
    });

    const result = await exec({
      entityType: "post",
      title: "Resilience Is Not Redundancy",
      content: "# A deliberate new copy",
      replace: true,
    });

    expect(result).toMatchObject({ success: true });
  });

  it("rejects an existing title for interceptor-backed types too", async () => {
    let interceptorCalled = false;
    services.entityRegistry.registerCreateInterceptor("note", async (input) => {
      interceptorCalled = true;
      return { kind: "continue", input };
    });
    const now = new Date().toISOString();
    await services.entityService.createEntity({
      entity: {
        id: "community-launch-plan",
        entityType: "note",
        content: "# Community Launch Plan\n\nLaunch day: Monday.",
        metadata: { title: "Community Launch Plan" },
        created: now,
        updated: now,
      },
    });

    // An edit of a just-imported note misrouted to system_create: the note
    // interceptor must not let it mint a deduplicated copy.
    const result = await execRaw({
      entityType: "note",
      title: "Community Launch Plan",
      content: "# Community Launch Plan\n\nLaunch day: Friday.",
    });

    expect(expectToolError(result).error).toContain("use system_update");
    expect(result).not.toHaveProperty("needsConfirmation");
    expect(interceptorCalled).toBe(false);
  });

  it("should require confirmation before creating durable entities", async () => {
    const result = await execRaw({
      entityType: "note",
      title: "Confirm Me",
      content: "Confirm this create.",
    });

    expect(result).toMatchObject({
      needsConfirmation: true,
      toolName: "system_create",
      summary: 'Create "Confirm Me"?',
    });
    expect(result).toHaveProperty("args.confirmed", true);
  });

  it("preserves explicit visibility through confirmation and persistence", async () => {
    const sourceContent = "Keep this exact private note.";
    const pending = await execRaw(
      {
        entityType: "note",
        title: "Private Note",
        visibility: "restricted",
        content: sourceContent,
      },
      { userPermissionLevel: "admin" },
    );

    expect(pending).toMatchObject({
      needsConfirmation: true,
      preview: expect.stringContaining("Visibility: restricted"),
      args: {
        entityType: "note",
        title: "Private Note",
        visibility: "restricted",
        source: { kind: "text", content: sourceContent },
        confirmed: true,
      },
    });
    if (!("needsConfirmation" in pending)) {
      throw new Error("Expected create confirmation");
    }

    const result = await execRaw(confirmationArgs(pending.args), {
      userPermissionLevel: "admin",
    });
    expect(result).toMatchObject({ success: true });
    const entity = await services.entityService.getEntity({
      entityType: "note",
      id: "private-note",
      visibilityScope: "restricted",
    });
    expect(entity?.visibility).toBe("restricted");
    expect(entity?.content).toContain(sourceContent);
  });

  it("omits stale upload refs from direct-content confirmation preview copy", async () => {
    const uploadId = "upload-00000000-0000-4000-8000-000000000777";
    const conversationService: IConversationService = {
      startConversation: async () => "conv-1",
      addMessage: async () => undefined,
      getMessages: async () => [
        {
          id: "message-1",
          conversationId: "conv-1",
          role: "user",
          content: "",
          timestamp: new Date(0).toISOString(),
          metadata: JSON.stringify({
            attachments: [
              {
                kind: "file",
                filename: "brief.pdf",
                mediaType: "application/pdf",
                source: { kind: "upload", id: uploadId },
              },
            ],
          }),
        },
      ],
      countMessages: async () => 1,
      getConversation: async () => null,
      listConversations: async () => [],
      updateConversationMetadata: async () => false,
      forgetMessages: async (): Promise<number> => 0,
      deleteConversation: async () => false,
      deleteExpiredGuestConversations: async () => 0,
      searchConversations: async () => [],
      close: () => undefined,
    };
    services = createSeededSystemServices({ conversationService });
    tools = createSystemTools(services);

    const result = await execRaw(
      {
        entityType: "note",
        title: "Brief",
        content: "Preserve uploaded PDF.",
        upload: { kind: "upload", id: uploadId },
      },
      { conversationId: "conv-1" },
    );

    const parsedConfirmation = z
      .object({ preview: z.string() })
      .passthrough()
      .parse(result);
    expect(result).toMatchObject({ needsConfirmation: true });
    expect(parsedConfirmation.preview).not.toContain("Upload: uploaded file");
    expect(parsedConfirmation.preview).not.toContain(uploadId);
  });

  it("uses deduplicated ids for direct content creates", async () => {
    let createRequest: unknown;
    services.entityService.createEntity = async (
      request,
    ): Promise<{ entityId: string; jobId: string; skipped: boolean }> => {
      createRequest = request;
      return {
        entityId: "duplicate-title-2",
        jobId: "job-duplicate-title-2",
        skipped: false,
      };
    };

    const result = await exec({
      entityType: "note",
      title: "Duplicate Title",
      content: "Create a sibling instead of failing on a duplicate slug.",
    });

    expect(result).toEqual({
      success: true,
      data: { entityId: "duplicate-title-2", status: "created" },
    });
    expect(createRequest).toMatchObject({
      entity: { id: "duplicate-title", entityType: "note" },
      options: { deduplicateId: true },
    });
  });

  it("says why a title without a letter or digit gives no entry", async () => {
    const result = await exec({
      entityType: "note",
      title: "🎉🎉",
      content: "We did it.",
    });

    expect(result).toEqual({
      success: false,
      error:
        "Nothing was saved: no name can be made of the title “🎉🎉”, which has no letter or digit. Give a title with at least one.",
    });
  });

  it("uses deduplicated ids for finalized markdown creates", async () => {
    services.addEntities([
      {
        id: "existing-deck",
        entityType: "deck",
        content: "Existing deck",
        metadata: { title: "Existing Deck" },
        created: new Date().toISOString(),
        updated: new Date().toISOString(),
        contentHash: "hash-existing-deck",
      },
    ]);
    let markdownRequest: unknown;
    services.entityService.createEntityFromMarkdown = async (
      request,
    ): Promise<{ entityId: string; jobId: string; skipped: boolean }> => {
      markdownRequest = request;
      return {
        entityId: "duplicate-deck-2",
        jobId: "job-duplicate-deck-2",
        skipped: false,
      };
    };

    const markdown = `---
title: Duplicate Deck
slug: duplicate-deck
status: draft
---

# Duplicate Deck

---

## Final Slide`;

    const result = await exec({
      entityType: "deck",
      title: "Duplicate Deck",
      document: markdown,
    });

    expect(result).toEqual({
      success: true,
      data: { entityId: "duplicate-deck-2", status: "created" },
    });
    expect(markdownRequest).toMatchObject({
      input: {
        entityType: "deck",
        id: "duplicate-deck",
        markdown,
      },
      options: { deduplicateId: true },
    });
  });

  it("should reject confirmed create calls without a pending confirmation token", async () => {
    const result = await execRaw({
      entityType: "note",
      title: "No Token",
      content: "Do not create directly.",
      confirmed: true,
    });

    expect(result).toEqual({
      success: false,
      error:
        "No pending create confirmation found. Please request creation again and confirm the new approval.",
    });
  });

  it("should reject confirmed create calls when the confirmed source is changed", async () => {
    const confirmation = await execRaw({
      entityType: "note",
      title: "Original Source",
      content: "Create this original content.",
    });

    expect(confirmation).toMatchObject({ needsConfirmation: true });
    const confirmationArgs = z
      .object({
        confirmationToken: z.string(),
      })
      .passthrough()
      .parse(expectConfirmationArgs(confirmation));

    const result = await execRaw({
      ...confirmationArgs,
      source: { kind: "text", content: "Create swapped content instead." },
    });

    expect(result).toEqual({
      success: false,
      error:
        "Confirmed create arguments do not match the pending approval. Please request creation again and confirm the new approval.",
    });
  });

  it("passes separate conversation, channel, run, and tool call provenance to entity creation", async () => {
    const result = await exec(
      {
        entityType: "base",
        title: "Provenance Note",
        content: "remember this",
      },
      {
        conversationId: "conversation-1",
        channelId: "channel-1",
        runId: "run-1",
        toolCallId: "call-1",
        userPermissionLevel: "admin",
      },
    );

    expect("success" in result && result.success).toBe(true);
    const request = createEntityRequestSchema.parse(
      services.getLastCreateRequest(),
    );
    expect(request.options?.eventContext).toEqual({
      conversationId: "conversation-1",
      channelId: "channel-1",
      runId: "run-1",
      toolCallId: "call-1",
      userPermissionLevel: "admin",
      actor: { kind: "user", userId: "test" },
      interfaceType: "test",
    });
  });

  it("tells the entity service who a record is made for", async () => {
    const result = await exec(
      { entityType: "base", title: "Intergov", content: "Niels takes it" },
      { userId: "usr_niels", interfaceType: "mcp" },
    );

    expect("success" in result && result.success).toBe(true);
    const request = createEntityRequestSchema.parse(
      services.getLastCreateRequest(),
    );
    expect(request.options?.eventContext).toEqual({
      actor: { kind: "user", userId: "usr_niels" },
      interfaceType: "mcp",
    });
  });

  it("should pass normalized generate input and execution context to registered create interceptors", async () => {
    let capturedInput: CreateInput | undefined;
    let capturedContext: CreateExecutionContext | undefined;

    services.entityRegistry.registerCreateInterceptor(
      "note",
      async (input, executionContext) => {
        capturedInput = input;
        capturedContext = executionContext;
        return {
          kind: "handled",
          result: {
            success: true,
            data: { status: "intercepted", entityId: "intercepted-id" },
          },
        } as const;
      },
    );

    const result = await execGenerate(
      {
        entityType: "note",
        prompt: "Write about TypeScript.",
        title: "",
      },
      {
        interfaceType: "matrix",
        userId: "alice",
        channelId: "!room:test",
        channelName: "#general",
      },
    );

    expect(result).toEqual({
      success: true,
      data: { status: "intercepted", entityId: "intercepted-id" },
    });
    expect(capturedInput).toEqual({
      entityType: "note",
      prompt: "Write about TypeScript.",
    });
    expect(capturedContext).toEqual({
      interfaceType: "matrix",
      actor: { kind: "user", userId: "alice" },
      userPermissionLevel: "public",
      channelId: "!room:test",
      channelName: "#general",
    });
  });

  it("should pass accessible upload transform refs to registered create interceptors", async () => {
    let capturedInput: CreateInput | undefined;
    services = createSeededSystemServices({
      runtimeUploads: briefPdfUploads,
      conversationService: {
        ...services.conversationService,
        getMessages: async () => [
          {
            id: "message-1",
            conversationId: "web-conversation-1",
            role: "user",
            content: "",
            metadata: JSON.stringify({
              attachments: [
                {
                  kind: "file",
                  filename: "brief.pdf",
                  mediaType: "application/pdf",
                  source: {
                    kind: "upload",
                    id: "upload-00000000-0000-4000-8000-000000000301",
                  },
                },
              ],
            }),
            timestamp: new Date().toISOString(),
          },
        ],
      },
    });
    tools = createSystemTools(services);
    services.entityRegistry.registerCreateInterceptor("note", async (input) => {
      capturedInput = input;
      return {
        kind: "handled",
        result: {
          success: true,
          data: { status: "created", entityId: "brief" },
        },
      };
    });

    const result = await exec(
      {
        entityType: "note",
        upload: {
          kind: "upload",
          id: "upload-00000000-0000-4000-8000-000000000301",
        },
        transform: "extract-markdown",
      },
      { interfaceType: "web-chat", channelId: "web-conversation-1" },
    );

    expect(result).toEqual({
      success: true,
      data: {
        status: "created",
        entityId: "brief",
        entityType: "note",
        uploadId: "upload-00000000-0000-4000-8000-000000000301",
      },
    });
    expect(capturedInput).toEqual({
      entityType: "note",
      title: "brief",
      from: {
        kind: "upload",
        id: "upload-00000000-0000-4000-8000-000000000301",
      },
      transform: "extract-markdown",
    });
  });

  it.each(["note", "test-markdown"])(
    "should pass upload markdown transforms to declared %s interceptors",
    async (entityType) => {
      let capturedInput: CreateInput | undefined;
      services = createSeededSystemServices({
        runtimeUploads: briefPdfUploads,
        conversationService: {
          ...services.conversationService,
          getMessages: async () => [
            {
              id: "message-1",
              conversationId: "web-conversation-1",
              role: "user",
              content: "",
              metadata: JSON.stringify({
                attachments: [
                  {
                    kind: "file",
                    filename: "brief.pdf",
                    mediaType: "application/pdf",
                    source: {
                      kind: "upload",
                      id: "upload-00000000-0000-4000-8000-000000000304",
                    },
                  },
                ],
              }),
              timestamp: new Date().toISOString(),
            },
          ],
        },
      });
      services.registerEntityTypes([entityType]);
      services.entityRegistry.getEntityTypeConfig = (): EntityTypeConfig => ({
        markdownImport: true,
      });
      tools = createSystemTools(services);
      services.entityRegistry.registerCreateInterceptor(
        entityType,
        async (input) => {
          capturedInput = input;
          return {
            kind: "handled",
            result: {
              success: true,
              data: { status: "created", entityId: "brief-note" },
            },
          };
        },
      );

      const result = await exec(
        {
          entityType,
          upload: {
            kind: "upload",
            id: "upload-00000000-0000-4000-8000-000000000304",
          },
          transform: "extract-markdown",
        },
        { interfaceType: "web-chat", channelId: "web-conversation-1" },
      );

      expect(result).toEqual({
        success: true,
        data: {
          status: "created",
          entityId: "brief-note",
          entityType,
          uploadId: "upload-00000000-0000-4000-8000-000000000304",
        },
      });
      expect(capturedInput).toEqual({
        entityType,
        title: "brief",
        from: {
          kind: "upload",
          id: "upload-00000000-0000-4000-8000-000000000304",
        },
        transform: "extract-markdown",
      });
    },
  );

  it("should reject extract-markdown transform without an upload ref", async () => {
    const result = await exec({
      entityType: "note",
      content: "# Notes\n\nStore this directly.",
      transform: "extract-markdown",
    });

    expect(result).toMatchObject({ success: false });
    expect(expectToolError(result).error).toContain("Unrecognized key");
  });

  it("should reject extract-markdown transform for raw document upload promotion", async () => {
    services = createSeededSystemServices({
      runtimeUploads: briefPdfUploads,
      conversationService: {
        ...services.conversationService,
        getMessages: async () => [
          {
            id: "message-1",
            conversationId: "web-conversation-1",
            role: "user",
            content: "",
            metadata: JSON.stringify({
              attachments: [
                {
                  kind: "file",
                  filename: "brief.pdf",
                  mediaType: "application/pdf",
                  source: {
                    kind: "upload",
                    id: "upload-00000000-0000-4000-8000-000000000305",
                  },
                },
              ],
            }),
            timestamp: new Date().toISOString(),
          },
        ],
      },
    });
    tools = createSystemTools(services);
    let interceptorCalled = false;
    services.entityRegistry.registerCreateInterceptor("document", async () => {
      interceptorCalled = true;
      return {
        kind: "handled",
        result: {
          success: true,
          data: { status: "created", entityId: "brief" },
        },
      };
    });

    const result = await exec(
      {
        entityType: "document",
        upload: {
          kind: "upload",
          id: "upload-00000000-0000-4000-8000-000000000305",
        },
        transform: "extract-markdown",
      },
      { interfaceType: "web-chat", channelId: "web-conversation-1" },
    );

    expect(result).toEqual({
      success: false,
      error:
        'A document takes the text of a text upload; brief.pdf (application/pdf) is not text. Import it as a note, or keep the file itself with transform "preserve".',
    });
    expect(interceptorCalled).toBe(false);
  });

  it("should treat empty transform strings as omitted for direct creates", async () => {
    let capturedInput: CreateInput | undefined;
    services.entityRegistry.registerCreateInterceptor("note", async (input) => {
      capturedInput = input;
      return {
        kind: "handled",
        result: {
          success: true,
          data: { status: "created", entityId: "operating-notes" },
        },
      };
    });

    const result = await exec({
      entityType: "note",
      title: "Operating Notes",
      content: "# Operating Notes\n\n- Store it as-is.",
      transform: "",
    });

    expect(result).toEqual({
      success: true,
      data: { status: "created", entityId: "operating-notes" },
    });
    expect(capturedInput).toEqual({
      entityType: "note",
      title: "Operating Notes",
      content: "# Operating Notes\n\n- Store it as-is.",
    });
  });

  it("should use conversationId for upload-transform access when channelId is not the conversation id", async () => {
    let capturedInput: CreateInput | undefined;
    services = createSeededSystemServices({
      runtimeUploads: briefPdfUploads,
      conversationService: {
        ...services.conversationService,
        getMessages: async (conversationId: string) =>
          conversationId === "web-conversation-1"
            ? [
                {
                  id: "message-1",
                  conversationId: "web-conversation-1",
                  role: "user",
                  content: "",
                  metadata: JSON.stringify({
                    attachments: [
                      {
                        kind: "file",
                        filename: "brief.pdf",
                        mediaType: "application/pdf",
                        source: {
                          kind: "upload",
                          id: "upload-00000000-0000-4000-8000-000000000303",
                        },
                      },
                    ],
                  }),
                  timestamp: new Date().toISOString(),
                },
              ]
            : [],
      },
    });
    tools = createSystemTools(services);
    services.entityRegistry.registerCreateInterceptor("note", async (input) => {
      capturedInput = input;
      return {
        kind: "handled",
        result: {
          success: true,
          data: { status: "created", entityId: "brief" },
        },
      };
    });

    const result = await exec(
      {
        entityType: "note",
        upload: {
          kind: "upload",
          id: "upload-00000000-0000-4000-8000-000000000303",
        },
        transform: "extract-markdown",
      },
      {
        interfaceType: "web-chat",
        conversationId: "web-conversation-1",
        channelId: "web-channel-1",
      },
    );

    expect(result).toEqual({
      success: true,
      data: {
        status: "created",
        entityId: "brief",
        entityType: "note",
        uploadId: "upload-00000000-0000-4000-8000-000000000303",
      },
    });
    expect(capturedInput?.from).toEqual({
      kind: "upload",
      id: "upload-00000000-0000-4000-8000-000000000303",
    });
  });

  it("should reject upload refs outside the current conversation", async () => {
    const result = await exec(
      {
        entityType: "note",
        upload: {
          kind: "upload",
          id: "upload-00000000-0000-4000-8000-000000000302",
        },
        transform: "extract-markdown",
      },
      { interfaceType: "web-chat", channelId: "web-conversation-1" },
    );

    expect(result).toEqual({
      success: false,
      error:
        "Upload ref is not accessible in this conversation or no longer exists.",
    });
  });

  it("should return handled interceptor results without falling through", async () => {
    services.entityRegistry.registerCreateInterceptor("note", async () => ({
      kind: "handled",
      result: {
        success: true,
        data: { status: "handled", entityId: "from-interceptor" },
      },
    }));

    const result = await exec({
      entityType: "note",
      title: "My Note",
      content: "This is a test.",
    });

    expect(result).toEqual({
      success: true,
      data: { status: "handled", entityId: "from-interceptor" },
    });
    expect(services.getEntities().size).toBe(0);
    expect(services.getLastEnqueuedJob()).toBeUndefined();
  });

  it("should continue with rewritten input for generation jobs", async () => {
    services.addEntities([
      {
        id: "existing-base",
        entityType: "note",
        content: "Existing base",
        metadata: { title: "Existing Base" },
        created: new Date().toISOString(),
        updated: new Date().toISOString(),
        contentHash: "hash-existing-base",
      },
    ]);
    services.entityRegistry.registerCreateInterceptor(
      "note",
      async (input) => ({
        kind: "continue",
        input: {
          ...input,
          prompt: "Rewritten prompt",
          title: "Rewritten Title",
        },
      }),
    );

    await execGenerate({
      entityType: "note",
      prompt: "Original prompt",
    });

    const enqueuedJob = services.getLastEnqueuedJob();
    if (!enqueuedJob) throw new Error("No job was enqueued");
    expect(enqueuedJob.type).toBe("note:generation");
    expect(enqueuedJob.data).toEqual({
      entityId: "rewritten-title",
      prompt: "Rewritten prompt",
      title: "Rewritten Title",
    });
  });

  it("queues a generation through the enqueuer its type registered", async () => {
    const queued: { data: Record<string, unknown>; toolContext: unknown }[] =
      [];
    services.entityRegistry.registerGenerationEnqueuer(
      "note",
      async (data, toolContext) => {
        queued.push({ data, toolContext });
        return "job-recorded";
      },
    );

    const result = await execGenerate(
      { entityType: "note", prompt: "Write about tides", title: "Tides" },
      { userId: "usr_writer", userPermissionLevel: "trusted" },
    );

    expect(result).toMatchObject({
      success: true,
      data: { entityId: "tides", status: "generating", jobId: "job-recorded" },
    });
    expect(queued).toEqual([
      {
        data: {
          entityId: "tides",
          prompt: "Write about tides",
          title: "Tides",
        },
        toolContext: expect.objectContaining({
          actor: { kind: "user", userId: "usr_writer" },
          userPermissionLevel: "trusted",
        }),
      },
    ]);
    // The type's enqueuer queued it; nothing went to the queue as written.
    expect(services.getLastEnqueuedJob()).toBeUndefined();
  });

  it("removes the generation stub when the job queue refuses the generation job", async () => {
    spyOn(services.jobs, "enqueue").mockRejectedValue(
      new Error("queue write refused"),
    );

    const result = await execGenerate({
      entityType: "note",
      prompt: "Write about refusals",
      title: "Refused Note",
    });

    expect(result).toMatchObject({
      success: false,
      error: "queue write refused",
    });
    expect(
      await services.entityService.getEntity({
        entityType: "note",
        id: "refused-note",
      }),
    ).toBeNull();
  });

  it("should continue with rewritten input for direct create", async () => {
    services.entityRegistry.registerCreateInterceptor(
      "note",
      async (input) => ({
        kind: "continue",
        input: {
          ...input,
          title: "Interceptor Title",
          content: "Interceptor body.",
        },
      }),
    );

    const result = await exec({
      entityType: "note",
      title: "Original Title",
      content: "Original body.",
    });

    const data = createOutputSchema.parse(expectToolSuccess(result).data);
    expect(data.entityId).toBe("interceptor-title");
    const entity = await services.entityService.getEntity({
      entityType: "note",
      id: "interceptor-title",
    });
    expect(entity?.content).toBe("Interceptor body.");
    expect(entity?.metadata["title"]).toBe("Interceptor Title");
  });

  it("should create entity with title and content", async () => {
    const result = await exec({
      entityType: "note",
      title: "My Note",
      content: "This is a test.",
    });

    expect(result).toHaveProperty("success", true);
    const data = createOutputSchema.parse(expectToolSuccess(result).data);
    expect(data.status).toBe("created");
    expect(data.entityId).toBeDefined();
  });

  it("should slugify title as entity ID", async () => {
    const result = await exec({
      entityType: "note",
      title: "My Cool Note Title",
      content: "Body.",
    });

    const data = createOutputSchema.parse(expectToolSuccess(result).data);
    expect(data.entityId).toBe("my-cool-note-title");
  });

  it("names an entry no longer than a disk takes, whatever its script", async () => {
    const result = await exec({
      entityType: "note",
      title:
        "人工智能時代的知識管理：為什麼每個組織都需要一個屬於自己的大腦，以及我們如何在不依賴大型科技公司的情況下，一步一步地把團隊的經驗、決定和記憶保存下來，讓後來的人也能理解",
      content: "Body.",
    });

    const { entityId } = createOutputSchema.parse(
      expectToolSuccess(result).data,
    );
    expect(entityId).toStartWith("人工智能時代的知識管理為什麼每個組織");
    expect(Buffer.byteLength(entityId ?? "")).toBeLessThanOrEqual(200);
  });

  it("should store entity in entity service", async () => {
    await exec({
      entityType: "note",
      title: "Retrievable Note",
      content: "Find me.",
    });

    const entity = await services.entityService.getEntity({
      entityType: "note",
      id: "retrievable-note",
    });
    expect(entity).not.toBeNull();
  });

  it("should use adapter-validated markdown creation for structured content", async () => {
    services.addEntities([
      {
        id: "existing-deck",
        entityType: "deck",
        content: "Existing deck",
        metadata: { title: "Existing Deck" },
        created: new Date().toISOString(),
        updated: new Date().toISOString(),
        contentHash: "hash-existing-deck",
      },
    ]);
    const markdown = `---
title: Approved Deck
slug: approved-deck
status: draft
---

# Approved Deck

---

## Final Slide`;

    const result = await exec({
      entityType: "deck",
      title: "Approved Deck",
      document: markdown,
    });

    expect(result).toHaveProperty("success", true);
    const data = createOutputSchema.parse(expectToolSuccess(result).data);
    expect(data).toEqual({ status: "created", entityId: "approved-deck" });
    expect(services.getLastEnqueuedJob()).toBeUndefined();
    expect(services.getLastMarkdownCreate()).toEqual({
      entityType: "deck",
      id: "approved-deck",
      markdown,
    });
  });

  it("should keep note direct content on the generic create path", async () => {
    await exec({
      entityType: "note",
      title: "Plain Note",
      content: "No frontmatter required.",
    });

    expect(services.getLastMarkdownCreate()).toBeUndefined();
    const entity = await services.entityService.getEntity({
      entityType: "note",
      id: "plain-note",
    });
    expect(entity?.content).toBe("No frontmatter required.");
  });

  describe("a title given with plain content", () => {
    const titledFrontmatter = z.object({
      title: z.string().optional(),
      status: z.string().optional(),
    });

    it("is stated in the frontmatter of a type whose frontmatter has a title", async () => {
      services.registerEntityTypes(["note"], { note: titledFrontmatter });

      await exec({
        entityType: "note",
        title: "Small teams",
        content:
          "Small teams keep helping each other when everyone can see who needs help.",
      });

      expect(services.getLastMarkdownCreate()).toEqual({
        entityType: "note",
        id: "small-teams",
        markdown: `---
title: Small teams
---
Small teams keep helping each other when everyone can see who needs help.
`,
      });
    });

    it("stores text that opens with a block of fields as the body it is", async () => {
      services.registerEntityTypes(["note"], { note: titledFrontmatter });
      const body = "---\ntitle: Stated In The Text\n---\n\nStill the body.";

      await exec({ entityType: "note", title: "Given Title", content: body });

      expect(services.getLastMarkdownCreate()?.markdown).toBe(
        `---\ntitle: Given Title\n---\n${body}\n`,
      );
    });

    it("leaves a title a whole document's frontmatter already states", async () => {
      services.registerEntityTypes(["note"], { note: titledFrontmatter });
      const markdown = `---
title: Stated In The File
---

The file names itself.`;

      await exec({
        entityType: "note",
        title: "Given Title",
        document: markdown,
      });

      expect(services.getLastMarkdownCreate()?.markdown).toBe(markdown);
    });

    it("leaves text whose heading already is that title as written", async () => {
      services.registerEntityTypes(["note"], { note: titledFrontmatter });
      const content = "# Small teams\n\nThe heading already names the note.";

      await exec({ entityType: "note", title: "Small teams", content });

      expect(services.getLastMarkdownCreate()?.markdown).toBe(content);
    });

    it("is not added to a type whose frontmatter has no title", async () => {
      services.registerEntityTypes(["note"], {
        note: z.object({ status: z.string().optional() }),
      });

      await exec({
        entityType: "note",
        title: "Untitled Type",
        content: "Only a body.",
      });

      expect(services.getLastMarkdownCreate()?.markdown).toBe("Only a body.");
    });
  });

  it("should queue generation job when prompt provided", async () => {
    services.addEntities([
      {
        id: "existing-base",
        entityType: "note",
        content: "Existing base",
        metadata: { title: "Existing Base" },
        created: new Date().toISOString(),
        updated: new Date().toISOString(),
        contentHash: "hash-existing-base",
      },
    ]);

    const result = await execGenerate({
      entityType: "note",
      prompt: "Write about TypeScript.",
    });

    expect(result).toHaveProperty("success", true);
    const data = createOutputSchema.parse(expectToolSuccess(result).data);
    expect(data.status).toBe("generating");
    expect(data.entityId).toBe("write-about-typescript");
    expect(data.jobId).toBeDefined();
    const stub = await services.entityService.getEntity({
      entityType: "note",
      id: "write-about-typescript",
    });
    expect(stub?.metadata["status"]).toBe("generating");
  });

  it("refuses to generate over an existing entity of an interceptor-backed type", async () => {
    services.entityRegistry.registerCreateInterceptor(
      "note",
      async (input) => ({ kind: "continue", input }),
    );
    services.addEntities([
      {
        id: "community-launch-plan",
        entityType: "note",
        content: "# Community Launch Plan\n\nLaunch day: Monday.",
        metadata: { title: "Community Launch Plan" },
        created: new Date().toISOString(),
        updated: new Date().toISOString(),
        contentHash: "hash-plan",
      },
    ]);

    const result = await execGenerateRaw({
      entityType: "note",
      title: "Community Launch Plan",
      prompt: "Make the launch day Friday.",
    });

    expect(expectToolError(result).error).toContain("use system_update");
    expect(services.getEntities().has("community-launch-plan-2")).toBe(false);
  });

  it("generates again over a placeholder whose generation failed", async () => {
    services.addEntities([
      {
        id: "write-about-typescript",
        entityType: "note",
        content: "---\ntitle: write-about-typescript\nstatus: failed\n---\n",
        metadata: { title: "write-about-typescript", status: "failed" },
        created: new Date().toISOString(),
        updated: new Date().toISOString(),
        contentHash: "hash-failed",
      },
    ]);

    const pending = await execGenerateRaw(
      { entityType: "note", prompt: "Write about TypeScript." },
      { userPermissionLevel: "admin" },
    );
    expect(pending).toMatchObject({
      needsConfirmation: true,
      preview: expect.stringContaining(
        'Replaces: failed note "write-about-typescript"',
      ),
    });
    const result = await execGenerate(
      { entityType: "note", prompt: "Write about TypeScript." },
      { userPermissionLevel: "admin" },
    );

    const data = createOutputSchema.parse(expectToolSuccess(result).data);
    expect(data.entityId).toBe("write-about-typescript");
    const stub = await services.entityService.getEntity({
      entityType: "note",
      id: "write-about-typescript",
    });
    expect(stub?.metadata["status"]).toBe("generating");
  });

  it("should require a create source", async () => {
    const result = await exec({
      entityType: "note",
      title: "Nothing else",
    });

    expect(result).toHaveProperty("success", false);
    expect(expectToolError(result).error).toContain(
      "Invalid input: source: Invalid input",
    );
  });

  it("should reject url-only create for unsupported entity types", async () => {
    const result = await exec({
      entityType: "note",
      source: { kind: "url", url: "https://example.com/test" },
    });

    expect(result).toHaveProperty("success", false);
    expect(expectToolError(result).error).toContain(
      "URL or upload source creation is supported only for entity types that explicitly handle it",
    );
  });

  it("should queue agent generation from a prompt source", async () => {
    const result = await execGenerate({
      entityType: "agent",
      prompt: "https://yeehaa.io",
    });

    expect(result).toHaveProperty("success", true);
    const data = createOutputSchema.parse(expectToolSuccess(result).data);
    expect(data.status).toBe("generating");

    const enqueuedJob = services.getLastEnqueuedJob();
    if (!enqueuedJob) throw new Error("No job was enqueued");
    expect(enqueuedJob.type).toBe("agent:generation");
    const rawJobData = z
      .record(z.string(), z.unknown())
      .parse(enqueuedJob.data);
    expect(rawJobData["prompt"]).toBe("https://yeehaa.io");
  });

  it("should route top-level url link creation to link capture", async () => {
    const result = await exec({
      entityType: "link",
      url: "https://anthropic.com/research",
    });

    expect(result).toHaveProperty("success", true);
    const data = createOutputSchema.parse(expectToolSuccess(result).data);
    expect(data.status).toBe("generating");
    expect(data.jobId).toBeDefined();

    const enqueuedJob = services.getLastEnqueuedJob();
    if (!enqueuedJob) throw new Error("No job was enqueued");
    expect(enqueuedJob.type).toBe("link:capture");
    const jobData = enqueuedLinkJobSchema.parse(enqueuedJob.data);
    expect(jobData.url).toBe("https://anthropic.com/research");
  });

  it("should route url-source link creation to link capture", async () => {
    const result = await exec({
      entityType: "link",
      url: "https://anthropic.com/research",
    });

    expect(result).toHaveProperty("success", true);
    const data = createOutputSchema.parse(expectToolSuccess(result).data);
    expect(data.status).toBe("generating");
    expect(data.jobId).toBeDefined();

    const enqueuedJob = services.getLastEnqueuedJob();
    if (!enqueuedJob) throw new Error("No job was enqueued");
    expect(enqueuedJob.type).toBe("link:capture");
    const jobData = enqueuedLinkJobSchema.parse(enqueuedJob.data);
    expect(jobData.url).toBe("https://anthropic.com/research");
    expect(jobData.metadata.interfaceId).toBe("test");
    expect(jobData.metadata.userId).toBe("test");
  });

  it("should create a link directly from full markdown/frontmatter content", async () => {
    const markdown = `---
status: draft
title: Anthropic Research
url: https://anthropic.com/research
description: Research updates from Anthropic
keywords:
  - ai
  - research
domain: anthropic.com
capturedAt: "2026-04-14T08:00:00.000Z"
source:
  ref: "manual:local"
  label: MANUAL
---

A saved research link.`;

    const result = await exec({
      entityType: "link",
      content: markdown,
    });

    expect(result).toHaveProperty("success", true);
    const data = createOutputSchema.parse(expectToolSuccess(result).data);
    expect(data.status).toBe("created");
    expect(data.entityId).toBeDefined();
    if (!data.entityId) throw new Error("Expected entityId to be defined");

    const stored = await services.entityService.getEntity({
      entityType: "link",
      id: data.entityId,
    });
    expect(stored).not.toBeNull();
    expect(stored?.metadata["title"]).toBe("Anthropic Research");
    expect(stored?.metadata["status"]).toBe("draft");
    expect(stored?.content).toBe(markdown);
  });

  it("should route raw link content to link capture", async () => {
    const result = await exec({
      entityType: "link",
      content: "https://en.wikipedia.org/wiki/The_Drama_(film)",
    });

    expect(result).toHaveProperty("success", true);
    const data = createOutputSchema.parse(expectToolSuccess(result).data);
    expect(data.status).toBe("generating");

    const enqueuedJob = services.getLastEnqueuedJob();
    if (!enqueuedJob) throw new Error("No job was enqueued");
    expect(enqueuedJob.type).toBe("link:capture");
    const jobData = enqueuedLinkJobSchema.parse(enqueuedJob.data);
    expect(jobData.url).toBe("https://en.wikipedia.org/wiki/The_Drama_(film)");
  });

  it("should reject invalid direct link content that is not full markdown/frontmatter", async () => {
    const result = await exec({
      entityType: "link",
      content: "This is not a valid link entity body.",
    });

    expect(result).toHaveProperty("success", false);
    expect(expectToolError(result).error).toContain(
      "Direct link creation requires full link markdown/frontmatter",
    );
  });

  it("should reject direct link content without a URL", async () => {
    const result = await exec({
      entityType: "link",
      content: "Save the article I mentioned earlier",
    });

    expect(result).toHaveProperty("success", false);
    expect(expectToolError(result).error).toContain("provide a URL");
  });

  it("should ignore empty optional strings when queuing generation jobs", async () => {
    await execGenerate({
      entityType: "post",
      prompt: "Write about TypeScript.",
      title: "",
    });

    const enqueuedJob = services.getLastEnqueuedJob();
    if (!enqueuedJob) throw new Error("No job was enqueued");
    expect(enqueuedJob.type).toBe("post:generation");
    const rawJobData = z
      .record(z.string(), z.unknown())
      .parse(enqueuedJob.data);
    expect(rawJobData["title"]).toBeUndefined();
    expect(rawJobData["content"]).toBeUndefined();
    expect(rawJobData["targetEntityType"]).toBeUndefined();
    expect(rawJobData["targetEntityId"]).toBeUndefined();
    expect(rawJobData["prompt"]).toBe("Write about TypeScript.");
  });

  it("should reject top-level and invalid operation target fields at parse time", () => {
    expect(
      generateInputSchema.safeParse({
        operation: {
          kind: "standalone-image",
          prompt: "Generate a robot image",
        },
        targetEntityType: "post",
      }).success,
    ).toBe(false);
    expect(
      generateInputSchema.safeParse({
        operation: {
          kind: "standalone-image",
          prompt: "Generate a robot image",
          targetEntityType: "post",
          targetEntityId: "my-post",
        },
      }).success,
    ).toBe(false);
    expect(
      generateInputSchema.safeParse({
        operation: {
          kind: "cover-image",
          targetEntityType: "post",
          prompt: "Generate a cover image",
        },
      }).success,
    ).toBe(false);
  });

  it("should reject coverImage anywhere on system_generate at parse time", () => {
    expect(
      generateInputSchema.safeParse({
        operation: {
          kind: "prompt",
          entityType: "post",
          prompt: "Write about continuous learning",
        },
        coverImage: true,
      }).success,
    ).toBe(false);
    expect(
      generateInputSchema.safeParse({
        operation: {
          kind: "cover-image",
          target: { entityType: "post", entityId: "my-post" },
          prompt: "Generate a cover image",
          coverImage: true,
        },
      }).success,
    ).toBe(false);
  });

  it("should resolve image generation targets to canonical entity ids before confirmation", async () => {
    services.addEntities([
      {
        id: "my-blog-post",
        entityType: "post",
        content: "---\ntitle: My Blog Post\nslug: my-blog-post\n---\nContent",
        metadata: { title: "My Blog Post", slug: "my-blog-post" },
        created: new Date().toISOString(),
        updated: new Date().toISOString(),
        contentHash: "hash-1",
      },
    ]);

    const confirmation = await execGenerateRaw({
      entityType: "image",
      prompt: "Generate a cover image",
      targetEntityType: "post",
      targetEntityId: "My Blog Post",
    });

    expect(confirmation).toMatchObject({ needsConfirmation: true });
    expect(expectConfirmationArgs(confirmation)).toMatchObject({
      operation: {
        kind: "cover-image",
        target: { entityType: "post", entityId: "my-blog-post" },
      },
    });

    const result = await execGenerateRaw(expectConfirmationArgs(confirmation));
    expect(result).toHaveProperty("success", true);
    const enqueuedJob = services.getLastEnqueuedJob();
    if (!enqueuedJob) throw new Error("No job was enqueued");
    const jobData = enqueuedCreateJobSchema.parse(enqueuedJob.data);
    expect(jobData.targetEntityType).toBe("post");
    expect(jobData.targetEntityId).toBe("my-blog-post");
  });

  it("should reject image generation when the target entity does not exist before confirmation", async () => {
    const result = await execGenerateRaw({
      entityType: "image",
      prompt: "Generate a cover image",
      targetEntityType: "post",
      targetEntityId: "missing-post",
    });

    expect(result).toEqual({
      success: false,
      error: "Entity not found: post/missing-post",
      code: "target-not-found",
    });
    expect("needsConfirmation" in result).toBe(false);
    expect(services.getLastEnqueuedJob()).toBeUndefined();
  });

  it("should resolve prompt generation source refs before confirmation and forward them to jobs", async () => {
    services.addEntities([
      {
        id: "event-sourcing-sustainability",
        entityType: "post",
        content: "Post content",
        metadata: { title: "Event Sourcing for Sustainability Metrics" },
        created: new Date().toISOString(),
        updated: new Date().toISOString(),
        contentHash: "hash-source-post",
      },
    ]);

    const confirmation = await execGenerateRaw({
      operation: {
        kind: "prompt-from-source",
        entityType: "newsletter",
        source: {
          entityType: "post",
          entityId: "Event Sourcing for Sustainability Metrics",
        },
        prompt: "Write a newsletter from the source post",
      },
    });

    expect(confirmation).toMatchObject({ needsConfirmation: true });
    expect(expectConfirmationArgs(confirmation)).toMatchObject({
      operation: {
        kind: "prompt-from-source",
        entityType: "newsletter",
        source: {
          entityType: "post",
          entityId: "event-sourcing-sustainability",
        },
      },
    });

    const result = await execGenerateRaw(expectConfirmationArgs(confirmation));

    expect(result).toHaveProperty("success", true);
    const enqueuedJob = services.getLastEnqueuedJob();
    if (!enqueuedJob) throw new Error("No job was enqueued");
    expect(enqueuedJob.type).toBe("newsletter:generation");
    const rawJobData = z
      .record(z.string(), z.unknown())
      .parse(enqueuedJob.data);
    expect(rawJobData["sourceEntityType"]).toBe("post");
    expect(rawJobData["sourceEntityId"]).toBe("event-sourcing-sustainability");
    expect(rawJobData["sourceEntityIds"]).toEqual([
      "event-sourcing-sustainability",
    ]);
  });

  it("should expose canonical concrete source and no generation branches on system_create", () => {
    const tool = tools.find((t) => t.name === "system_create");
    if (!tool) throw new Error("system_create not found");

    expect(tool.inputSchema).toHaveProperty("source");
    expect(tool.inputSchema).not.toHaveProperty("content");
    expect(tool.inputSchema).not.toHaveProperty("prompt");
    expect(tool.inputSchema).not.toHaveProperty("url");
    expect(tool.inputSchema).not.toHaveProperty("from");
    expect(tool.inputSchema).not.toHaveProperty("upload");
    expect(tool.inputSchema).not.toHaveProperty("transform");
    expect(tool.inputSchema).not.toHaveProperty("sourceAttachment");
    expect(tool.inputSchema).not.toHaveProperty("fromUpload");
    expect(tool.inputSchema).toHaveProperty("replace");
    expect(tool.inputSchema).not.toHaveProperty("coverImage");
    expect(tool.inputSchema).not.toHaveProperty("targetEntityType");
    expect(tool.inputSchema).not.toHaveProperty("targetEntityId");
    expect(tool.inputSchema).not.toHaveProperty("options");
    expect(tool.description).toContain(
      "proactive capture of the user's request itself",
    );
    expect(tool.description).toContain("no separate save verb is required");

    expect(
      createInputSchema.safeParse({
        entityType: "note",
        source: { kind: "generate", prompt: "Draft" },
      }).success,
    ).toBe(false);
    expect(
      createInputSchema.safeParse({
        entityType: "document",
        source: {
          kind: "attachment",
          sourceEntityType: "deck",
          sourceEntityId: "deck-1",
          attachmentType: "carousel",
        },
      }).success,
    ).toBe(false);
  });

  it("should expose system_generate operation union for generation and source-derived artifacts", () => {
    const tool = tools.find((t) => t.name === "system_generate");
    if (!tool) throw new Error("system_generate not found");

    expect(tool.inputSchema).toHaveProperty("operation");
    expect(tool.inputSchema).toHaveProperty("confirmed");
    expect(tool.inputSchema).not.toHaveProperty("entityType");
    expect(tool.inputSchema).not.toHaveProperty("source");
    expect(tool.inputSchema).not.toHaveProperty("targetEntityType");
    expect(tool.inputSchema).not.toHaveProperty("targetEntityId");
    expect(tool.inputSchema).not.toHaveProperty("coverImage");
    expect(tool.description).toContain(
      "do not stop to ask what details to highlight",
    );
    expect(tool.description).toContain(
      "after an optional search finds no source",
    );
    expect(tool.visibility).toBe("trusted");
    expect(tool.sideEffects).toBe("writes");

    expect(
      generateInputSchema.safeParse({
        operation: { kind: "standalone-image", prompt: "Draw a robot" },
      }).success,
    ).toBe(true);
    expect(
      generateInputSchema.safeParse({
        operation: {
          kind: "prompt-from-source",
          entityType: "newsletter",
          source: { entityType: "post", entityId: "post-1" },
          prompt: "Write a newsletter from the source post",
        },
      }).success,
    ).toBe(true);
    expect(
      generateInputSchema.safeParse({
        operation: {
          kind: "prompt",
          entityType: "newsletter",
          source: { entityType: "post", entityId: "post-1" },
          prompt: "Write a newsletter from the source post",
        },
      }).success,
    ).toBe(false);
    expect(
      generateInputSchema.safeParse({
        operation: {
          kind: "cover-image",
          target: { entityType: "post", entityId: "post-1" },
          prompt: "Draw a cover image",
        },
      }).success,
    ).toBe(true);
    expect(
      generateInputSchema.safeParse({
        operation: {
          kind: "attachment",
          source: { entityType: "deck", entityId: "deck-1" },
          attachmentType: "carousel",
        },
      }).success,
    ).toBe(true);
    expect(
      generateInputSchema.safeParse({
        operation: {
          kind: "attachment",
          entityType: "image",
          source: { entityType: "deck", entityId: "deck-1" },
          attachmentType: "carousel",
        },
      }).success,
    ).toBe(false);
    expect(
      generateInputSchema.safeParse({
        entityType: "image",
        source: { kind: "prompt", prompt: "Draw a robot" },
      }).success,
    ).toBe(false);
  });

  it("should accept every canonical source branch and reject cross-branch fields", () => {
    const validInputs = [
      { entityType: "note", source: { kind: "text", content: "Body" } },
      {
        entityType: "link",
        source: { kind: "url", url: "https://example.com" },
      },
      {
        entityType: "note",
        source: {
          kind: "upload",
          id: "upload-1",
          transform: "extract-markdown",
        },
      },
      { entityType: "note", source: { kind: "prior-response" } },
      { entityType: "note", source: { kind: "user-message" } },
      {
        entityType: "note",
        source: {
          kind: "user-message",
          messageId: "message-1",
          startAfter: "BEGIN\n",
          endBefore: "\nEND",
        },
      },
    ];

    for (const input of validInputs) {
      expect(createInputSchema.safeParse(input).success).toBe(true);
    }

    expect(
      createInputSchema.safeParse({
        entityType: "note",
        source: { kind: "user-message", content: "Model-copied body" },
      }).success,
    ).toBe(false);
    expect(
      createInputSchema.safeParse({
        entityType: "note",
        source: { kind: "text", content: "Body", prompt: "Nope" },
      }).success,
    ).toBe(false);
    expect(
      createInputSchema.safeParse({
        entityType: "note",
        content: "Body",
      }).success,
    ).toBe(false);
    expect(
      createInputSchema.safeParse({
        entityType: "note",
        source: { kind: "text", content: "Body" },
        content: "Other body",
      }).success,
    ).toBe(false);
  });

  it("should reject direct content combined with stale upload refs", async () => {
    const result = await execRaw({
      entityType: "note",
      title: "Image Discussion",
      source: {
        kind: "text",
        content: "Notes from the image discussion.",
      },
      upload: {
        kind: "upload",
        id: "upload-00000000-0000-4000-8000-000000000951",
      },
      transform: "extract-markdown",
    });

    expect(result).toMatchObject({ success: false });
    expect(expectToolError(result).error).toContain("Unrecognized key");
  });

  it("should reject image prompts combined with stale upload refs", async () => {
    const result = await execRaw({
      entityType: "image",
      source: {
        kind: "generate",
        prompt: "Editorial cover image for the social post.",
      },
      targetEntityType: "social-post",
      targetEntityId: "ecosystems-over-extraction",
      upload: {
        kind: "upload",
        id: "upload-00000000-0000-4000-8000-000000000952",
      },
      transform: "extract-markdown",
    });

    expect(result).toMatchObject({ success: false });
    expect(expectToolError(result).error).toContain("Unrecognized key");
  });

  it("should reject attachment generation when the source entity does not exist before confirmation", async () => {
    services.attachments.register("deck", "carousel", {
      metadata: { outputEntityType: "document" },
      resolve: () => undefined,
    });

    const result = await execGenerateRaw({
      entityType: "document",
      source: {
        kind: "attachment",
        sourceEntityType: "deck",
        sourceEntityId: "missing-deck",
        attachmentType: "carousel",
      },
    });

    expect(result).toMatchObject({
      success: false,
      code: "source-not-found",
      error: "Entity not found: deck/missing-deck",
    });
    expect("needsConfirmation" in result).toBe(false);
  });

  it("should reject attachment generation when no provider exists before confirmation", async () => {
    services.addEntities([
      {
        id: "distributed-systems-primer",
        entityType: "deck",
        content: "---\ntitle: Distributed Systems Primer\n---\n# Slide",
        metadata: { title: "Distributed Systems Primer" },
        created: new Date().toISOString(),
        updated: new Date().toISOString(),
        contentHash: "hash-deck",
      },
    ]);

    const result = await execGenerateRaw({
      entityType: "document",
      source: {
        kind: "attachment",
        sourceEntityType: "deck",
        sourceEntityId: "distributed-systems-primer",
        attachmentType: "carousel",
      },
    });

    expect(result).toMatchObject({
      success: false,
      code: "no-provider",
      error: "No attachment provider found for deck/carousel.",
    });
    expect("needsConfirmation" in result).toBe(false);
  });

  it("should reject attachment generation when provider metadata is missing before confirmation", async () => {
    services.addEntities([
      {
        id: "distributed-systems-primer",
        entityType: "deck",
        content: "---\ntitle: Distributed Systems Primer\n---\n# Slide",
        metadata: { title: "Distributed Systems Primer" },
        created: new Date().toISOString(),
        updated: new Date().toISOString(),
        contentHash: "hash-deck",
      },
    ]);
    services.attachments.register("deck", "carousel", {
      resolve: () => undefined,
    });

    const result = await execGenerateRaw({
      entityType: "document",
      source: {
        kind: "attachment",
        sourceEntityType: "deck",
        sourceEntityId: "distributed-systems-primer",
        attachmentType: "carousel",
      },
    });

    expect(result).toMatchObject({
      success: false,
      code: "provider-missing-metadata",
      error:
        "Attachment provider for deck/carousel is missing output metadata.",
    });
    expect("needsConfirmation" in result).toBe(false);
  });

  it("should reject model-supplied output entityType on attachment operations at parse time", () => {
    expect(
      generateInputSchema.safeParse({
        operation: {
          kind: "attachment",
          entityType: "image",
          source: {
            entityType: "deck",
            entityId: "distributed-systems-primer",
          },
          attachmentType: "carousel",
        },
      }).success,
    ).toBe(false);
  });

  it("should canonicalize attachment sourceEntityId before system_generate confirmation and create interceptors", async () => {
    services.addEntities([
      {
        id: "resilience-in-distributed-systems",
        entityType: "post",
        content: "Resilience post content",
        metadata: {
          title: "Resilience Is Not Redundancy",
          slug: "resilience-in-distributed-systems",
        },
        created: new Date(0).toISOString(),
        updated: new Date(0).toISOString(),
        visibility: "public",
        contentHash: "hash-resilience-post",
      },
    ]);
    services.attachments.register("post", "printable", {
      metadata: { outputEntityType: "document" },
      resolve: () => undefined,
    });
    let capturedInput: CreateInput | undefined;
    services.entityRegistry.registerCreateInterceptor(
      "document",
      async (input: CreateInput): Promise<CreateInterceptionResult> => {
        capturedInput = input;
        return {
          kind: "handled",
          result: {
            success: true,
            data: { entityId: "printable-post", status: "generated" },
          },
        };
      },
    );

    const confirmation = await execGenerateRaw({
      entityType: "document",
      sourceAttachment: {
        sourceEntityType: "post",
        sourceEntityId: "Resilience Is Not Redundancy",
        attachmentType: "printable",
      },
    });

    expect(confirmation).toMatchObject({ needsConfirmation: true });
    if (!("needsConfirmation" in confirmation)) {
      throw new Error("Expected generate confirmation");
    }
    expect(confirmation).toHaveProperty("args.operation", {
      kind: "attachment",
      source: {
        entityType: "post",
        entityId: "resilience-in-distributed-systems",
      },
      attachmentType: "printable",
    });
    expect(confirmation).not.toHaveProperty("args.sourceAttachment");
    const confirmationArgs = z
      .record(z.string(), z.unknown())
      .parse(confirmation.args);

    const result = await execGenerateRaw(confirmationArgs);

    expect(result).toMatchObject({
      success: true,
      data: { entityId: "printable-post", status: "generated" },
    });
    expect(capturedInput).toMatchObject({
      entityType: "document",
      from: {
        kind: "entity-attachment",
        sourceEntityType: "post",
        sourceEntityId: "resilience-in-distributed-systems",
        attachmentType: "printable",
      },
    });
  });

  it("should forward normalized attachment source plus replace to create interceptors", async () => {
    services.addEntities([
      {
        id: "launch-post",
        entityType: "social-post",
        content: "---\ntitle: Launch Post\nstatus: draft\n---\n",
        metadata: { title: "Launch Post", status: "draft" },
        created: new Date().toISOString(),
        updated: new Date().toISOString(),
        contentHash: "hash-launch-post",
      },
      {
        id: "distributed-systems-primer",
        entityType: "deck",
        content: "---\ntitle: Distributed Systems Primer\n---\n# Slide",
        metadata: { title: "Distributed Systems Primer" },
        created: new Date().toISOString(),
        updated: new Date().toISOString(),
        contentHash: "hash-deck",
      },
    ]);
    services.attachments.register("deck", "carousel", {
      metadata: { outputEntityType: "document" },
      resolve: () => undefined,
    });

    let capturedInput: CreateInput | undefined;
    services.entityRegistry.registerCreateInterceptor(
      "document",
      async (input: CreateInput): Promise<CreateInterceptionResult> => {
        capturedInput = input;
        return {
          kind: "handled",
          result: {
            success: true,
            data: {
              entityId: "deck-carousel",
              status: "generating",
              jobId: "job-document",
            },
          },
        };
      },
    );

    const result = await execGenerate({
      entityType: "document",
      sourceAttachment: {
        sourceEntityType: "deck",
        sourceEntityId: "distributed-systems-primer",
        attachmentType: "carousel",
      },
      replace: true,
      targetEntityType: "social-post",
      targetEntityId: "launch-post",
    });

    expect(result).toMatchObject({
      success: true,
      data: {
        entityId: "deck-carousel",
        status: "generating",
        jobId: "job-document",
      },
    });
    expect(capturedInput).toEqual({
      entityType: "document",
      from: {
        kind: "entity-attachment",
        sourceEntityType: "deck",
        sourceEntityId: "distributed-systems-primer",
        attachmentType: "carousel",
      },
      replace: true,
    });
  });

  it("should reject create-time coverImage because covers are generated separately", async () => {
    const result = await exec({
      entityType: "post",
      title: "Cover Ready Post",
      content: "A post that needs a visual cover.",
      coverImage: {
        generate: true,
        prompt: "Editorial abstract for a cover-ready post",
      },
    });

    expect(result).toHaveProperty("success", false);
    expect(expectToolError(result).error).toContain("Unrecognized key");
    expect(services.getEntities().size).toBe(0);
    expect(services.getLastEnqueuedJob()).toBeUndefined();
  });

  it("should allow coverImage only for generated images targeting an existing entity", async () => {
    services.addEntities([
      {
        id: "cover-ready-post",
        entityType: "post",
        content:
          "---\ntitle: Cover Ready Post\nslug: cover-ready-post\n---\nContent",
        metadata: { title: "Cover Ready Post", slug: "cover-ready-post" },
        created: new Date().toISOString(),
        updated: new Date().toISOString(),
        contentHash: "hash-cover-ready",
      },
    ]);

    await execGenerate({
      entityType: "image",
      prompt: "Editorial abstract for a cover-ready post",
      targetEntityType: "post",
      targetEntityId: "Cover Ready Post",
    });

    const enqueuedJob = services.getLastEnqueuedJob();
    if (!enqueuedJob) throw new Error("No job was enqueued");
    expect(enqueuedJob.type).toBe("image:generation");
    const rawJobData = z
      .record(z.string(), z.unknown())
      .parse(enqueuedJob.data);
    expect(rawJobData["targetEntityType"]).toBe("post");
    expect(rawJobData["targetEntityId"]).toBe("cover-ready-post");
    expect(rawJobData["coverImage"]).toBeUndefined();
  });

  it("should reject coverImage on system_create for all entity types", async () => {
    const result = await exec({
      entityType: "note",
      title: "Plain Note",
      content: "Notes do not support create-time cover images.",
      coverImage: true,
    });

    expect(result).toHaveProperty("success", false);
    expect(expectToolError(result).error).toContain("Unrecognized key");
    expect(services.getEntities().size).toBe(0);
    expect(services.getLastEnqueuedJob()).toBeUndefined();
  });

  it("handles a denial outside the local Error chain only for agent calls", async () => {
    const denial = new EntityActionPermissionError({
      entityType: "summary",
      action: "create",
      callerLevel: "trusted",
      requiredLevel: "admin",
    });
    Object.setPrototypeOf(denial, null);
    expect(denial).not.toBeInstanceOf(Error);
    services.permissionService = new PermissionService({
      entityActions: { summary: { create: "admin" } },
    });
    spyOn(
      services.permissionService,
      "assertEntityActionAllowed",
    ).mockImplementation(() => {
      throw denial;
    });
    const context = buildContext({ userPermissionLevel: "trusted" });
    await expect(
      entityActionRefusal(services, "summary", "create", context),
    ).rejects.toBe(denial);
    expect(
      await entityActionRefusal(services, "summary", "create", {
        ...context,
        toolCallId: "agent-call",
      }),
    ).toEqual({
      success: false,
      error: denial.message,
      code: "permission_denied",
    });
  });

  it("should enforce entity action policy before generic direct create", async () => {
    services.permissionService = new PermissionService({
      entityActions: {
        "*": { create: "trusted" },
        summary: { create: "admin" },
      },
    });

    const result = await exec(
      {
        entityType: "summary",
        content: "Protected summary",
      },
      { userPermissionLevel: "trusted", toolCallId: "call-1" },
    );

    expect(result).toMatchObject({
      success: false,
      code: "permission_denied",
      error:
        "Creating `summary` requires Admin permission; your current permission is Trusted.",
    });
    expect(services.getEntities().size).toBe(0);
  });

  it("should enforce entity action policy after create interceptors rewrite entity type", async () => {
    services.permissionService = new PermissionService({
      entityActions: {
        "*": { create: "trusted" },
        summary: { create: "admin" },
      },
    });
    services.entityRegistry.registerCreateInterceptor(
      "note",
      async (input) => ({
        kind: "continue",
        input: { ...input, entityType: "summary" },
      }),
    );

    const result = await exec(
      {
        entityType: "note",
        content: "Rewritten summary",
      },
      { userPermissionLevel: "trusted" },
    );

    expect(result).not.toHaveProperty("code");
    expect(result).toMatchObject({
      success: false,
      error:
        "Creating `summary` requires Admin permission; your current permission is Trusted.",
    });
    expect(services.getEntities().size).toBe(0);
  });

  it("should pass target fields as top-level (not nested in options)", async () => {
    services.addEntities([
      {
        id: "test-post",
        entityType: "post",
        content: "---\ntitle: Test Post\nslug: test-post\n---\nContent",
        metadata: { title: "Test Post", slug: "test-post" },
        created: new Date().toISOString(),
        updated: new Date().toISOString(),
        contentHash: "hash-2",
      },
    ]);

    await execGenerate({
      entityType: "image",
      prompt: "Generate image",
      targetEntityType: "post",
      targetEntityId: "test-post",
    });

    const enqueuedJob = services.getLastEnqueuedJob();
    if (!enqueuedJob) throw new Error("No job was enqueued");
    const rawJobData = z
      .record(z.string(), z.unknown())
      .parse(enqueuedJob.data);
    expect(rawJobData).not.toHaveProperty("options");
    const jobData = enqueuedCreateJobSchema.parse(rawJobData);
    expect(jobData.targetEntityType).toBe("post");
  });
});
