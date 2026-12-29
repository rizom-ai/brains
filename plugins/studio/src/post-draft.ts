import {
  canWriteVisibility,
  type BaseEntity,
  type EntityIdPath,
} from "@brains/sdk/internal/entity-runtime";
import { canonicalContentVisibilitySchema } from "@brains/contracts";
import { z } from "@brains/utils/zod";
import type {
  EditorRouteOptions,
  StudioRequestAccess,
  StudioTypeCapabilities,
} from "./editor-contracts";
import { getTypeCapabilities, toStudioWorkspaceActor } from "./editor-access";
import { ownView } from "./group-notes";
import { entityDisplayTitle } from "./entity-display-title";
import type { PostOrigin, StudioContext } from "./studio-context";
import { jsonResponse } from "./editor-response";
import {
  draftAudiences,
  noteWritingBody,
  type SourceNote,
} from "./note-draft-contract";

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
    ...(await ownView(context, access)),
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

/**
 * A post draft from a note, checked and copied from the stored note: the
 * client names only the title, the destination and the audience.
 */
export async function prepareNoteDraft(
  context: StudioContext,
  access: StudioRequestAccess,
  workspaceRegistry: EditorRouteOptions["workspaceRegistry"],
  request: {
    entityType: string;
    idPath?: EntityIdPath | undefined;
    frontmatter: Record<string, unknown>;
    fromNote: SourceNote;
  },
): Promise<
  | { source: BaseEntity; body: string; frontmatter: Record<string, unknown> }
  | Response
> {
  const { title, visibility } = request.frontmatter;
  if (
    request.entityType !== "post" ||
    !request.idPath ||
    typeof title !== "string" ||
    !title.trim()
  )
    return jsonResponse(
      { error: "Choose a title and destination for this draft." },
      400,
    );
  const audiences = postDraftAudiences(
    context,
    access,
    await getTypeCapabilities(context, request.entityType, access),
    await workspaceRegistry.listDescriptors(toStudioWorkspaceActor(access)),
  );
  if (!audiences)
    return jsonResponse(
      { error: "Creating a draft from a note is unavailable." },
      403,
    );
  const note = await readDraftSource(context, access, request.fromNote);
  if (note instanceof Response) return note;
  if (
    !draftAudiences(note.visibility, audiences).some(
      (value) => value === visibility,
    )
  )
    return jsonResponse(
      { error: "This draft audience is not available for the source note." },
      403,
    );
  // Never trust client copy, metadata, or publication state for this handoff.
  // Read as stored: the note's document, whose header is cut.
  const body = noteWritingBody(
    note.content,
    entityDisplayTitle(context, note) ?? title,
    "document",
  );
  if (body === undefined)
    return jsonResponse(
      {
        error:
          "Check the opening Markdown or frontmatter in the note before creating a draft.",
      },
      400,
    );
  return {
    source: note,
    body,
    frontmatter: {
      title: title.trim(),
      status: "draft",
      author: "",
      excerpt: "",
      visibility,
    },
  };
}

/**
 * Remember which note a new post was drafted from. False when the link
 * could not be saved; the post itself is already saved by then.
 */
export async function recordPostOrigin(
  context: StudioContext,
  postId: string,
  postCreated: string,
  source: BaseEntity,
): Promise<boolean> {
  if (!context.postOrigins) return true;
  try {
    await context.postOrigins.set(postId, {
      postCreated,
      noteCreated: source.created,
      noteId: source.id,
      noteHash: source.contentHash,
    });
  } catch {
    // The post is already saved, so a lost link must not fail the create:
    // the caller reports it rather than inviting a second create.
    return false;
  }
  return true;
}
