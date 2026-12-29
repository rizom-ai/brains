import { z } from "@brains/utils/zod";

/**
 * A passage of an entry, kept by its words so it is found again after the
 * entry changed: the words, and what stood directly before and after them.
 */
export interface CommentPassage {
  quote: string;
  before: string;
  after: string;
}

const commentPassageSchema: z.ZodType<CommentPassage, CommentPassage> =
  z.object({
    quote: z.string().min(1),
    before: z.string(),
    after: z.string(),
  });

/** Who did something and when, by the name they had then. */
export interface CommentMark {
  /** Their user id. */
  by: string;
  name: string;
  at: string;
}

const commentMarkShape = {
  by: z.string().min(1),
  name: z.string(),
  at: z.string(),
};

/** One thing said in a thread. */
export interface CommentRemark extends CommentMark {
  text: string;
}

/** A thread: a passage of an entry and what was said about it. */
export interface CommentThread {
  id: string;
  /** The entry it is about. */
  entityType: string;
  entityId: string;
  passage: CommentPassage;
  /** When it was opened. Its first remark says by whom. */
  created: string;
  /** Who resolved it, while it is resolved. */
  resolved?: CommentMark | undefined;
  /**
   * While the brain suggests it and nobody has added it to the comments:
   * where the remarks were said, by the name people know the place under.
   */
  proposed?: { place?: string | undefined } | undefined;
  /** Oldest first; never empty. */
  remarks: CommentRemark[];
}

const commentThreadSchema: z.ZodType<CommentThread, CommentThread> = z.object({
  id: z.string().min(1),
  entityType: z.string().min(1),
  entityId: z.string().min(1),
  passage: commentPassageSchema,
  created: z.string(),
  resolved: z.object(commentMarkShape).optional(),
  proposed: z.object({ place: z.string().optional() }).optional(),
  remarks: z.array(z.object({ ...commentMarkShape, text: z.string() })).min(1),
});

export const commentsAnswerSchema: z.ZodType<
  { threads: CommentThread[]; proposals: CommentThread[] },
  { threads: CommentThread[]; proposals?: CommentThread[] | undefined }
> = z.object({
  threads: z.array(commentThreadSchema),
  // A brain from before it suggested comments answers without them.
  proposals: z.array(commentThreadSchema).default([]),
});

export const commentActAnswerSchema: z.ZodType<{
  thread?: CommentThread | undefined;
}> = z.object({ thread: commentThreadSchema.optional() });

/**
 * What a person does with the comments on the entry a file is:
 * - `open`: a new thread on a passage of it, with its first remark;
 * - `answer`: one more remark in a thread;
 * - `resolve` and `reopen`;
 * - `attach`: the thread is about another passage from now on;
 * - `remove`: the thread is gone; for whoever opened it, or an admin;
 * - `accept`: what the brain suggested is a thread from now on;
 * - `dismiss`: what the brain suggested is gone.
 */
export type CommentAction =
  | { act: "open"; passage: CommentPassage; text: string }
  | { act: "answer"; threadId: string; text: string }
  | { act: "resolve"; threadId: string }
  | { act: "reopen"; threadId: string }
  | { act: "attach"; threadId: string; passage: CommentPassage }
  | { act: "remove"; threadId: string }
  | { act: "accept"; threadId: string }
  | { act: "dismiss"; threadId: string };

/** What the brain answered to "the comments on this file". */
export type CommentsOutcome =
  /** The threads, and what the brain suggests as threads for this person. */
  | { status: "ok"; threads: CommentThread[]; proposals: CommentThread[] }
  /** The brain's own sentence on why not. */
  | { status: "refused"; reason: string }
  /** A brain from before it kept comments. */
  | { status: "unsupported" }
  /** Nothing that could be read as an answer. */
  | { status: "unavailable" };

/** What the brain answered to one thing done with comments. */
export type CommentOutcome =
  /** The thread as it is now; none once it is removed or dismissed. */
  | { status: "ok"; thread?: CommentThread }
  /** The brain's own sentence on why not. */
  | { status: "refused"; reason: string }
  /** A brain from before it kept comments. */
  | { status: "unsupported" }
  /** Nothing that could be read as an answer. */
  | { status: "unavailable" };
