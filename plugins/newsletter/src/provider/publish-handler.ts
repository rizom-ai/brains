import { computeContentHash } from "@brains/utils/hash";
import { generateIdFromText } from "@brains/utils/string-utils";
import {
  publishRefusal,
  type PublishCompletedPayload,
} from "@brains/contracts";
import {
  internalFullScope,
  type ServiceRuntime,
} from "@brains/sdk/internal/service-runtime";
import type { NewsletterMetadata } from "../entity";
import { blogPostSourceSchema } from "./types";

/** A post's own newsletter has this id, and so a post has one at most. */
function postNewsletterId(postId: string): string {
  // Two posts can share a slug: the hash is what tells them apart.
  return generateIdFromText(postId, computeContentHash(postId).slice(0, 8));
}

/** What became of a published post's newsletter, and why when it is not sent. */
export type PostNewsletterResult = { queued: string } | { skipped: string };

/**
 * Write the newsletter of a post that was just published and put it in the
 * publishing queue. From there it is an issue like any other: the publish
 * pipeline sends it, once, and its entry says what became of it.
 *
 * A post gets one newsletter, when it is first published. Published again,
 * as after a correction, it gets none: not while the first is kept, in
 * whatever state, and not after that was deleted or was sent by a release
 * that kept none.
 */
export async function queuePostNewsletter(
  {
    entityId,
    republished,
  }: Pick<PublishCompletedPayload, "entityId" | "republished">,
  {
    entityReads,
    entityWrites,
  }: Pick<ServiceRuntime, "entityReads" | "entityWrites">,
): Promise<PostNewsletterResult> {
  if (republished) return { skipped: "It was published before" };

  // As stored: an ordinary read holds the bytes of the pictures in its text.
  const found = await entityReads.getEntityRaw({
    entityType: "post",
    id: entityId,
  });
  if (!found) throw new Error(`Post ${entityId} not found`);
  // Parsed as the entity service parses a read it is handed a schema for.
  const post = blogPostSourceSchema.parse(found);

  const id = postNewsletterId(post.id);
  const readIssue = (): ReturnType<typeof entityReads.getEntityRaw> =>
    entityReads.getEntityRaw({
      entityType: "newsletter",
      id,
      visibilityScope: internalFullScope("one newsletter for each post"),
    });
  const existing = { skipped: `It already has the newsletter ${id}` };
  if (await readIssue()) return existing;

  const metadata: NewsletterMetadata = {
    subject: post.metadata.title,
    status: "draft",
    entityIds: [post.id],
    sourceEntityType: "post",
  };
  try {
    await entityWrites.createEntity({
      entity: {
        id,
        entityType: "newsletter",
        content: post.content,
        metadata,
        // No more public than its post, whoever that was written with.
        visibility: found.visibility,
        ...(found.fromBrains && { fromBrains: found.fromBrains }),
      },
      options: { conditionalWrite: { expectedRevision: null } },
    });
  } catch (error) {
    // The store and this package can carry separate copies of the error
    // class: match its stable name, not its constructor.
    if (error instanceof Error && error.name === "EntityWriteConflictError")
      return existing;
    throw error;
  }

  // A draft that is moved to queued joins the publishing queue. One that
  // arrived queued would be held, as an entry whose place was lost is.
  const draft = await readIssue();
  if (!draft) throw new Error(`Newsletter ${id} was not kept`);
  const queued: NewsletterMetadata = { ...metadata, status: "queued" };
  await entityWrites.updateEntity({
    entity: { ...draft, metadata: queued },
    options: { expectedContentHash: draft.contentHash },
  });
  return { queued: id };
}

/** The subject a newsletter is sent under; a newsletter without one is not sent. */
export function readSubject(metadata: Record<string, unknown>): string {
  const subject = metadata["subject"];
  if (typeof subject !== "string" || subject.trim().length === 0) {
    throw publishRefusal("Newsletter subject is required for publishing");
  }
  return subject;
}
