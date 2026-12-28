import {
  canWriteVisibility,
  isVisibleWithinScope,
  type BaseEntity,
} from "@brains/sdk/internal/entity-runtime";
import {
  mergeMarkdownFrontmatter,
  parseMarkdown,
} from "@brains/utils/markdown-frontmatter";
import { z } from "@brains/utils/zod";
import type { ArtifactReview, StudioContext } from "./studio-context";
import type { StudioRequestAccess } from "./editor-contracts";
import { canPerformEntityAction, studioMutationOptions } from "./editor-access";
import { checkAudience } from "./record-sharing";

type UsedCopy = Extract<ArtifactReview, { kind: "used" }>;
export type DraftVersion = Pick<BaseEntity, "id" | "created"> & {
  revision: string;
};

const draft = z.object({
  status: z.literal("draft"),
  publishedAt: z.never().optional(),
  platformPostId: z.never().optional(),
  videoId: z.never().optional(),
  error: z.never().optional(),
  superseded: z.literal(false).optional(),
});
const storedDraft = draft.extend({
  status: z.literal("draft").optional(),
  documentIds: z.array(z.string().min(1)),
  documents: z.never().optional(),
});
const draftMetadata = draft.extend({
  documents: z.array(z.strictObject({ id: z.string().min(1) })),
});

/** A mention is not an attachment. Require the social post's stored list and
 * its publishing metadata to agree, and change exactly one position. */
export async function updatedDraft(
  context: StudioContext,
  access: StudioRequestAccess,
  post: BaseEntity,
  review: UsedCopy,
): Promise<BaseEntity | undefined> {
  const older = review.entity;
  const newer = review.replacement.entity;
  if (
    post.entityType !== "social-post" ||
    post.frozen ||
    post.fromBrains?.length ||
    newer.fromBrains?.length ||
    newer.groups?.length ||
    !canWriteVisibility(access.permissionLevel, post.visibility) ||
    !isVisibleWithinScope(newer.visibility, post.visibility) ||
    !(await canPerformEntityAction(context, post.entityType, "update", access))
  )
    return undefined;
  const fields = storedDraft.safeParse(parseMarkdown(post.content).frontmatter);
  const metadata = draftMetadata.safeParse(post.metadata);
  if (!fields.success || !metadata.success) return undefined;
  const ids = fields.data.documentIds;
  const documents = metadata.data.documents;
  if (
    ids.length !== documents.length ||
    !documents.every(({ id }, i) => id === ids[i]) ||
    ids.filter((id) => id === older.id).length !== 1 ||
    ids.includes(newer.id) ||
    (await checkAudience(context, access, post, post.visibility))
  )
    return undefined;
  const documentIds = ids.map((id) => (id === older.id ? newer.id : id));
  return {
    ...post,
    content: mergeMarkdownFrontmatter({ documentIds }, post.content),
    metadata: {
      ...post.metadata,
      documents: documentIds.map((id) => ({ id })),
    },
  };
}

export async function replaceDraftAttachment(
  context: StudioContext,
  access: StudioRequestAccess,
  draft: DraftVersion,
  review: UsedCopy,
): Promise<boolean> {
  const current = await context.getEntityWriteSnapshot({
    entityType: "social-post",
    id: draft.id,
    source: true,
    visibilityScope: access.visibilityScope,
  });
  if (
    current?.revision !== draft.revision ||
    current.entity.created !== draft.created
  )
    return false;
  const entity = await updatedDraft(context, access, current.entity, review);
  if (!entity) return false;
  const references = [review, review.replacement].map(
    ({ entity, revision }) => ({
      entityType: entity.entityType,
      id: entity.id,
      revision,
      created: Date.parse(entity.created),
    }),
  );
  const result = await context.entityService.updateEntity({
    entity,
    options: {
      ...studioMutationOptions(access),
      contentForm: "document",
      carriesNoReadContent: true,
      conditionalWrite: {
        expectedRevision: draft.revision,
        expectedCreated: Date.parse(draft.created),
        references,
      },
    },
  });
  return !result.skipped;
}
