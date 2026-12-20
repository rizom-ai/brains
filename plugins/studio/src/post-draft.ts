import {
  canWriteVisibility,
  type BaseEntity,
} from "@brains/sdk/internal/entity-runtime";
import { canonicalContentVisibilitySchema } from "@brains/contracts";
import { z } from "@brains/utils/zod";
import type {
  StudioRequestAccess,
  StudioTypeCapabilities,
} from "./editor-contracts";
import type { PostOrigin, StudioContext } from "./studio-context";
import { jsonResponse } from "./editor-response";
import type { SourceNote } from "./note-draft-contract";

// A Studio-only link, never an article field. Bind both ends to the original
// creation so deleting and reusing a path cannot adopt another entry's link.
export const postOriginSchema: z.ZodType<PostOrigin, PostOrigin> = z.object({
  postCreated: z.string(),
  noteCreated: z.string(),
  noteId: z.string(),
  noteHash: z.string(),
});

export function postDraftAudiences(
  context: StudioContext,
  access: StudioRequestAccess,
  capabilities: StudioTypeCapabilities | undefined,
  workspaces: readonly {
    id: string;
    entityTypes: readonly string[];
    lifecycle?: { steps: readonly { action: string }[] } | undefined;
  }[],
): string[] | undefined {
  if (
    !context.postOrigins ||
    !capabilities?.canCreate ||
    !capabilities.canUpdate ||
    !capabilities.canPublish ||
    !context.entityService.getEntityTypes().includes("note") ||
    !workspaces.some(
      (workspace) =>
        workspace.id === "content-pipeline:publishing" &&
        workspace.entityTypes.includes("post") &&
        workspace.lifecycle?.steps.some((step) => step.action === "publish"),
    )
  )
    return undefined;
  const config = context.entityService.getEntityTypeConfig("post");
  if (
    !config.publish ||
    config.fixedVisibility ||
    !context.shapes.hasBody("post") ||
    context.shapes.isSingleton("post")
  )
    return undefined;
  return canonicalContentVisibilitySchema.options.filter((value) =>
    canWriteVisibility(access.permissionLevel, value),
  );
}

async function readSourceNote(
  context: StudioContext,
  access: StudioRequestAccess,
  id: string,
): Promise<BaseEntity | null> {
  if (!context.entityService.getEntityTypes().includes("note")) return null;
  return context.entityService.getEntityRaw({
    entityType: "note",
    id,
    visibilityScope: access.visibilityScope,
    source: true,
  });
}

export async function postSourceId(
  context: StudioContext,
  access: StudioRequestAccess,
  post: BaseEntity,
): Promise<string | undefined> {
  if (post.entityType !== "post" || !context.postOrigins) return undefined;
  try {
    const origin = await context.postOrigins.get(post.id);
    if (origin?.postCreated !== post.created) return undefined;
    const note = await readSourceNote(context, access, origin.noteId);
    return note?.created === origin.noteCreated ? note.id : undefined;
  } catch {
    // A missing link must neither expose an unchecked id nor block the post.
    return undefined;
  }
}

export async function readDraftSource(
  context: StudioContext,
  access: StudioRequestAccess,
  expected: SourceNote & { created?: string },
): Promise<BaseEntity | Response> {
  const note = await readSourceNote(context, access, expected.id);
  if (
    note?.contentHash !== expected.contentHash ||
    note.visibility !== expected.visibility ||
    (expected.created !== undefined && note.created !== expected.created)
  )
    return jsonResponse(
      {
        error:
          "The source note changed or is unavailable. Reopen it before creating a draft.",
      },
      409,
    );
  return note;
}
