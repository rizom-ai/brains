import { slugify } from "@brains/utils/string-utils";
import { getErrorMessage } from "@brains/utils/error";
import {
  generateMarkdown,
  headerlessDocument,
  mergeMarkdownFrontmatter,
  parseMarkdown,
} from "@brains/utils/markdown-frontmatter";
import {
  extractGroupsFromMarkdown,
  type CreateInput,
} from "@brains/entity-service";
import type { ToolResponse } from "@brains/mcp-service";
import type { SystemServices } from "./types";
import {
  createExecutionContextFrom,
  hasStructuredFrontmatter,
} from "./tool-helpers";
import type {
  CreateEventContext,
  CreateToolContext,
  PreparedCreate,
} from "./entity-create-tool-types";

/** Hand a kept upload to the plugin that saves its media type. */
export async function executeUploadPreserve(
  input: {
    upload: { kind: "upload"; id: string };
    title?: string;
    visibility?: CreateInput["visibility"];
    handler: NonNullable<PreparedCreate["uploadPreserve"]>["handler"];
  },
  toolContext: CreateToolContext,
): Promise<ToolResponse> {
  const executionContext = createExecutionContextFrom(toolContext);
  return input.handler(
    {
      upload: input.upload,
      ...(input.title && { title: input.title }),
      ...(input.visibility !== undefined
        ? { visibility: input.visibility }
        : {}),
    },
    executionContext,
  );
}

/**
 * The markdown a structured create stores: the text, with the fields the
 * caller set, and the title the caller gave stated in the frontmatter when
 * the type's frontmatter has a title and the text carries none, neither in
 * its frontmatter nor as its heading. Without it the type falls back to a
 * title taken from the body, not the one the user approved; text that
 * already names itself is stored exactly as written.
 */
function structuredCreateMarkdown(
  createInput: CreateInput,
  content: string,
  frontmatterHasTitle: boolean,
): string {
  // Only a whole document states frontmatter; a body is text throughout.
  const whole = createInput.contentForm === "document";
  const noFields: Record<string, unknown> = {};
  const parsed = whole
    ? parseMarkdown(content)
    : { content, frontmatter: noFields };
  const heading = parsed.content.match(/^#\s+(.+)$/m)?.[1]?.trim();
  const statesTitle =
    createInput.fields?.["title"] !== undefined ||
    parsed.frontmatter["title"] !== undefined ||
    (heading !== undefined && heading === createInput.title?.trim());
  const title =
    frontmatterHasTitle && !statesTitle ? createInput.title : undefined;
  const fields = {
    ...(title !== undefined && { title }),
    ...createInput.fields,
  };
  if (!whole)
    return Object.keys(fields).length > 0
      ? generateMarkdown(fields, content)
      : headerlessDocument(content);
  return Object.keys(fields).length > 0
    ? mergeMarkdownFrontmatter(fields, content)
    : content;
}

/**
 * Persist a content/text-source create directly, choosing markdown or raw
 * creation based on whether the entity type has structured frontmatter.
 */
export async function executeDirectCreate(
  services: SystemServices,
  createInput: CreateInput,
  eventContext: CreateEventContext,
): Promise<ToolResponse> {
  const { entityService, entityRegistry } = services;
  const id = slugify(
    createInput.title ?? `${createInput.entityType}-${Date.now()}`,
  );
  if (!id) {
    return {
      success: false,
      error: `Nothing was saved: no name can be made of the title “${createInput.title}”, which has no letter or digit. Give a title with at least one.`,
    };
  }
  const frontmatterSchema = entityRegistry.getEffectiveFrontmatterSchema(
    createInput.entityType,
  );
  const structured =
    createInput.content !== undefined &&
    hasStructuredFrontmatter(frontmatterSchema);
  if (createInput.fields && !structured) {
    return {
      success: false,
      error: `${createInput.entityType} has no frontmatter to set fields on; save the text without fields.`,
    };
  }
  try {
    // Whether the caller may name them was settled when the create was asked.
    const groups =
      createInput.contentForm === "document" && createInput.content
        ? extractGroupsFromMarkdown(createInput.content)
        : undefined;
    const createOptions = {
      deduplicateId: true,
      eventContext,
    };
    const result =
      createInput.content && structured
        ? await entityService.createEntityFromMarkdown({
            input: {
              entityType: createInput.entityType,
              id,
              markdown: structuredCreateMarkdown(
                createInput,
                createInput.content,
                "title" in (frontmatterSchema?.shape ?? {}),
              ),
              ...(createInput.visibility !== undefined
                ? { visibility: createInput.visibility }
                : {}),
              ...(groups && { groups }),
            },
            options: createOptions,
          })
        : await entityService.createEntity({
            entity: {
              id,
              entityType: createInput.entityType,
              content: createInput.content ?? "",
              metadata: { title: createInput.title ?? id },
              ...(createInput.visibility !== undefined
                ? { visibility: createInput.visibility }
                : {}),
              ...(groups && { groups }),
              created: new Date().toISOString(),
              updated: new Date().toISOString(),
            },
            options: {
              ...createOptions,
              ...(createInput.contentForm && {
                contentForm: createInput.contentForm,
              }),
            },
          });
    return {
      success: true,
      data: { entityId: result.entityId, status: "created" },
    };
  } catch (error) {
    return {
      success: false,
      error: getErrorMessage(error, "Failed to create entity"),
    };
  }
}
