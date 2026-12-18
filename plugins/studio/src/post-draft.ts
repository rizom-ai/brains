import type { IRuntimeStateStore } from "@brains/sdk/internal/service-runtime";
import {
  canWriteVisibility,
  type BaseEntity,
} from "@brains/sdk/internal/entity-runtime";
import {
  FRONTMATTER_BLOCK,
  readMarkdownFrontmatter,
} from "@brains/utils/markdown-frontmatter";
import { isRecord } from "@brains/utils/is-record";
import { z } from "@brains/utils/zod";
import type {
  StudioRequestAccess,
  StudioTypeCapabilities,
} from "./editor-contracts";
import type { StudioContext } from "./studio-context";
import { jsonResponse } from "./editor-response";
import { noteDraftVisibilities, type SourceNote } from "./note-draft-contract";

// A Studio-only link, never an article field. Bind both ends to the original
// creation so deleting and reusing a path cannot adopt another entry's link.
interface PostOrigin {
  postCreated: string;
  noteCreated: string;
  noteId: string;
  noteHash: string;
}
export const postOriginSchema: z.ZodType<PostOrigin, PostOrigin> = z.object({
  postCreated: z.string(),
  noteCreated: z.string(),
  noteId: z.string(),
  noteHash: z.string(),
});
export type PostOrigins = Pick<
  IRuntimeStateStore<z.output<typeof postOriginSchema>>,
  "get" | "set"
>;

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
  return noteDraftVisibilities.filter((value) =>
    canWriteVisibility(access.permissionLevel, value),
  );
}

/** Copy the writing, not the raw note's bookkeeping or Studio's Inbox link. */
export function articleBody(
  markdown: string,
  title: string,
): string | undefined {
  let body = markdown.replace(/^\uFEFF/, "");
  if (/^---[ \t]*(?:\r?\n|$)/.test(body)) {
    const header = FRONTMATTER_BLOCK.exec(body)?.[0];
    if (!header) return undefined;
    try {
      if (!isRecord(readMarkdownFrontmatter(header).data)) return undefined;
    } catch {
      return undefined;
    }
    body = body.slice(header.length);
  }
  body = body
    .replace(
      /(?:^|(?:\r?\n){1,2})## Source\r?\n\r?\n\[Open the Inbox item\]\(entity:\/\/[^\r\n]+\)[ \t]*(?=\r?\n|$)/g,
      "",
    )
    .trim();
  const heading = /^#[ \t]+([^\r\n]+)/.exec(body);
  return heading?.[1]?.trim() === title.trim()
    ? body.slice(heading[0].length).trim()
    : body;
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
