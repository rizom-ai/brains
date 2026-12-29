import type { ContentVisibility } from "@brains/sdk/internal/service-runtime";
import { contentVisibilitySchema } from "@brains/sdk/internal/presentation";
import {
  entityGroupsSchema,
  extractGroupsFromMarkdown,
  groupsAtVisibility,
  parseMarkdownWithFrontmatter,
} from "@brains/sdk/internal/entity-runtime";
import { z } from "@brains/utils/zod";
import { parseMarkdown } from "@brains/utils/markdown-frontmatter";
import { GROUPING_DEFINITIONS_TYPE } from "./grouping-definitions-contract";
import { isRawEntityType } from "./config";
import { jsonResponse } from "./editor-response";
import { editorValidationResponse } from "./editor-validation";
import type { StudioContext } from "./studio-context";

export function stripStudioPolicyMetadata(
  metadata: Record<string, unknown>,
): Record<string, unknown> {
  const {
    visibility: _visibility,
    forGroup: _forGroup,
    groups: _groups,
    fromBrains: _fromBrains,
    ...rest
  } = metadata;
  return rest;
}

export function resolveStudioVisibility(
  frontmatter: Record<string, unknown>,
  fallback: ContentVisibility,
):
  | { success: true; visibility: ContentVisibility }
  | { success: false; response: Response } {
  if (!Object.hasOwn(frontmatter, "visibility")) {
    return { success: true, visibility: fallback };
  }
  const parsed = contentVisibilitySchema.safeParse(frontmatter["visibility"]);
  return parsed.success
    ? { success: true, visibility: parsed.data }
    : {
        success: false,
        response: jsonResponse({ error: "Invalid content visibility" }, 400),
      };
}

/** A header with who may read the entry, where the store writes it. */
export function withStudioPolicy(
  frontmatter: Record<string, unknown>,
  visibility: ContentVisibility,
  groups: readonly string[] | undefined,
): Record<string, unknown> {
  const {
    visibility: _untrustedVisibility,
    groups: _untrustedGroups,
    ...fields
  } = frontmatter;
  const named = groupsAtVisibility(groups, visibility);
  return {
    ...fields,
    ...(visibility !== "public" && { visibility }),
    ...(named.length > 0 && { groups: named }),
  };
}

/**
 * The people groups a save names, in its fields or in the document it is:
 * nothing when it names none, which changes none. Whether the person may
 * name them is the save's to check.
 */
export function statedGroups(
  frontmatter: Record<string, unknown>,
  document?: string,
): { groups?: string[] } | Response {
  try {
    const groups = Object.hasOwn(frontmatter, "groups")
      ? entityGroupsSchema.parse(frontmatter["groups"])
      : document === undefined
        ? undefined
        : extractGroupsFromMarkdown(document);
    return groups ? { groups } : {};
  } catch (error) {
    const invalid = editorValidationResponse(error);
    if (invalid) return invalid;
    throw error;
  }
}

/**
 * Whether a type's entries have a body edited as text: none for a type
 * without a body, and none for a type that presents its body as fields,
 * whose save writes the body from them.
 */
export function hasBodyText(
  context: StudioContext,
  entityType: string,
): boolean {
  return (
    context.shapes.hasBody(entityType) &&
    context.shapes.bodyFields(entityType) === undefined
  );
}

export function rejectBodyForBodylessType(
  context: StudioContext,
  entityType: string,
  body: string | undefined,
): Response | null {
  if (body === undefined) return null;
  if (!context.shapes.hasBody(entityType)) {
    return jsonResponse(
      { error: `Entity type ${entityType} does not have a body` },
      400,
    );
  }
  return null;
}

export function splitEntityContent(
  entityType: string,
  content: string,
  context: StudioContext,
): {
  frontmatter: Record<string, unknown>;
  body: string;
  malformed?: true;
} {
  if (entityType === GROUPING_DEFINITIONS_TYPE) {
    try {
      const parsed = parseMarkdown(content, { cache: false });
      return { frontmatter: parsed.frontmatter, body: parsed.content };
    } catch {
      // Keep the entire unparseable source visible in the compound field.
      // It cannot pass strict writes until the administrator explicitly resets it.
      return { frontmatter: { groupings: content }, body: "", malformed: true };
    }
  }
  // Without grouping participation, retain whole-document note editing,
  // including any authored frontmatter or leading Markdown horizontal rule.
  if (isRawEntityType(entityType, context.entities)) {
    return { frontmatter: {}, body: content };
  }
  try {
    const parsed = parseMarkdownWithFrontmatter(
      content,
      z.record(z.string(), z.unknown()),
    );
    // The groups an entry is kept for are shown as the editor's own field and
    // in its Share panel, never among the fields of its type; the brains it
    // was written from, beside its title.
    const {
      groups: _groups,
      fromBrains: _fromBrains,
      ...frontmatter
    } = parsed.metadata;
    return { frontmatter, body: parsed.content };
  } catch {
    // A header that does not parse stays in the body, whole, to be repaired.
    return { frontmatter: {}, body: content };
  }
}
