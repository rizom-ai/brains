import { z } from "@brains/utils/zod";
import { defineBusContract, type BusContract } from "./bus-contract";

/**
 * Comments on a passage of an entry, as threads. Whoever keeps comments
 * answers. Every request names the person it is for, and shows and takes
 * only what that person may: an entry they cannot read has no comments.
 */

/** The entity type that holds one thread. */
export const COMMENT_ENTITY_TYPE = "comment";

/** The longest passage a thread is about. */
export const COMMENT_PASSAGE_LENGTH = 2000;
/** The most a thread keeps of what stands on either side of its passage. */
export const COMMENT_CONTEXT_LENGTH = 200;
/** The longest remark. */
export const COMMENT_TEXT_LENGTH = 5000;
/** The most remarks one thread holds. */
export const COMMENT_THREAD_LENGTH = 200;
/** The most remarks a proposed thread begins with. */
export const COMMENT_PROPOSAL_LENGTH = 20;

/**
 * A passage, kept by its words so it is found again after the entry
 * changed: the words, and what stood directly before and after them.
 */
export interface CommentPassage {
  quote: string;
  before: string;
  after: string;
}
export const commentPassageSchema: z.ZodType<CommentPassage, CommentPassage> =
  z.object({
    quote: z.string().min(1).max(COMMENT_PASSAGE_LENGTH),
    before: z.string().max(COMMENT_CONTEXT_LENGTH),
    after: z.string().max(COMMENT_CONTEXT_LENGTH),
  });

/** Who a request is for, as the way in authenticated them. */
export interface CommentPerson {
  userId: string;
  /** The name their remarks are kept under. */
  displayName: string;
  permissionLevel: "admin" | "trusted" | "public";
}
export const commentPersonSchema: z.ZodType<CommentPerson, CommentPerson> =
  z.object({
    userId: z.string().min(1),
    displayName: z.string().trim().min(1).max(200),
    permissionLevel: z.enum(["admin", "trusted", "public"]),
  });

/** Who did something and when, by the name they had then. */
export interface CommentMark {
  /** Their user id. */
  by: string;
  name: string;
  at: string;
}
const markShape = {
  by: z.string().min(1),
  name: z.string().min(1).max(200),
  at: z.iso.datetime(),
};
export const commentMarkSchema: z.ZodType<CommentMark, CommentMark> =
  z.object(markShape);

/** One thing said in a thread. */
export interface CommentRemark extends CommentMark {
  /** Identity of one deliberate submission, independent of its words. */
  submissionId?: string | undefined;
  text: string;
}
export const commentRemarkSchema: z.ZodType<CommentRemark, CommentRemark> =
  z.object({
    ...markShape,
    submissionId: z.uuid().optional(),
    text: z.string().min(1).max(COMMENT_TEXT_LENGTH),
  });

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
   * While the brain proposes it and nobody has accepted it: where the
   * remarks were said, by the name people know the place under.
   */
  proposed?: { place?: string | undefined } | undefined;
  /** Oldest first; never empty. */
  remarks: CommentRemark[];
}
export const commentThreadSchema: z.ZodType<CommentThread, CommentThread> =
  z.object({
    id: z.string().min(1),
    entityType: z.string().min(1),
    entityId: z.string().min(1),
    passage: commentPassageSchema,
    created: z.iso.datetime(),
    resolved: commentMarkSchema.optional(),
    proposed: z.object({ place: z.string().min(1).optional() }).optional(),
    remarks: z.array(commentRemarkSchema).min(1).max(COMMENT_THREAD_LENGTH),
  });

const entry = {
  entityType: z.string().min(1).max(100),
  entityId: z.string().min(1).max(300),
};
const text = z.string().trim().min(1).max(COMMENT_TEXT_LENGTH);
const threadId = z.string().min(1).max(500);

export interface CommentListRequest {
  entityType: string;
  entityId: string;
  person: CommentPerson;
}
export interface CommentListResponse {
  /** Feed cursor taken before the snapshot, so no changes are missed. */
  seen?: string | undefined;
  /** Every thread of the entry, resolved ones too, oldest first. */
  threads: CommentThread[];
  /**
   * What the brain proposes as threads and this person may accept or
   * dismiss, oldest first. They are no threads yet: nobody else sees them.
   */
  proposals: CommentThread[];
}
/** The threads of an entry the person can read; an error when they cannot. */
export const commentListContract: BusContract<
  z.ZodType<CommentListRequest, CommentListRequest>,
  z.ZodType<CommentListResponse, CommentListResponse>,
  "request"
> = defineBusContract({
  channel: "comments:list",
  request: z.object({ ...entry, person: commentPersonSchema }),
  response: z.object({
    seen: z.string().min(1).max(100).optional(),
    threads: z.array(commentThreadSchema),
    proposals: z.array(commentThreadSchema),
  }),
  delivery: "request",
});

/**
 * What a person does with comments:
 * - `open`: a new thread on a passage, with its first remark;
 * - `answer`: one more remark in a thread;
 * - `resolve` and `reopen`;
 * - `attach`: the thread is about another passage from now on;
 * - `remove`: the thread is gone; for whoever opened it, or an admin;
 * - `accept`: what the brain proposed is a thread from now on;
 * - `dismiss`: what the brain proposed is gone.
 */
export type CommentAction =
  | {
      act: "open";
      submissionId?: string | undefined;
      entityType: string;
      entityId: string;
      passage: CommentPassage;
      text: string;
    }
  | {
      act: "answer";
      threadId: string;
      text: string;
      submissionId?: string | undefined;
    }
  | { act: "resolve"; threadId: string }
  | { act: "reopen"; threadId: string }
  | { act: "attach"; threadId: string; passage: CommentPassage }
  | { act: "remove"; threadId: string }
  | { act: "accept"; threadId: string }
  | { act: "dismiss"; threadId: string };
export const commentActionSchema: z.ZodType<CommentAction, CommentAction> =
  z.discriminatedUnion("act", [
    z.object({
      act: z.literal("open"),
      submissionId: z.uuid().optional(),
      ...entry,
      passage: commentPassageSchema,
      text,
    }),
    z.object({
      act: z.literal("answer"),
      threadId,
      text,
      submissionId: z.uuid().optional(),
    }),
    z.object({ act: z.literal("resolve"), threadId }),
    z.object({ act: z.literal("reopen"), threadId }),
    z.object({
      act: z.literal("attach"),
      threadId,
      passage: commentPassageSchema,
    }),
    z.object({ act: z.literal("remove"), threadId }),
    z.object({ act: z.literal("accept"), threadId }),
    z.object({ act: z.literal("dismiss"), threadId }),
  ]);

export interface CommentActRequest {
  action: CommentAction;
  person: CommentPerson;
}
export interface CommentActResponse {
  /** The thread as it is now; none once it is removed. */
  thread?: CommentThread | undefined;
}
export const commentActContract: BusContract<
  z.ZodType<CommentActRequest, CommentActRequest>,
  z.ZodType<CommentActResponse, CommentActResponse>,
  "request"
> = defineBusContract({
  channel: "comments:act",
  request: z.object({
    action: commentActionSchema,
    person: commentPersonSchema,
  }),
  response: z.object({ thread: commentThreadSchema.optional() }),
  delivery: "request",
});

export interface CommentWaitRequest {
  entityType: string;
  entityId: string;
  /** What the last answer gave; without it, the answer comes at once. */
  seen?: string | undefined;
}
/**
 * Answers when the threads of an entry changed since `seen`, or after a
 * while with the same `seen`. It says only that something changed, so it
 * names no person: what changed is asked for with the list. Take `seen`
 * before reading the list, so nothing falls between the two.
 */
export const commentWaitContract: BusContract<
  z.ZodType<CommentWaitRequest, CommentWaitRequest>,
  z.ZodType<{ seen: string }, { seen: string }>,
  "request"
> = defineBusContract({
  channel: "comments:wait",
  request: z.object({ ...entry, seen: z.string().max(100).optional() }),
  response: z.object({ seen: z.string().min(1) }),
  delivery: "request",
});

/**
 * The interfaces whose saves hand over both versions (`comments:follow`).
 * A passage is followed through their edits exactly, so it is not looked
 * for by approximation when their change is heard of.
 */
export const COMMENT_FOLLOWING_INTERFACES: readonly string[] = ["studio"];

export interface CommentFollowRequest {
  entityType: string;
  entityId: string;
  /** The entry's text before the edit and after it, in the same form. */
  before: string;
  after: string;
}
/**
 * A writer that holds both versions of an edit hands them over, so each
 * open thread's passage is followed through the edit itself. Sent after the
 * new version is stored. `moved` counts the threads whose passage was
 * renewed.
 */
export const commentFollowContract: BusContract<
  z.ZodType<CommentFollowRequest, CommentFollowRequest>,
  z.ZodType<{ moved: number }, { moved: number }>,
  "request"
> = defineBusContract({
  channel: "comments:follow",
  request: z.object({ ...entry, before: z.string(), after: z.string() }),
  response: z.object({ moved: z.number().int().nonnegative() }),
  delivery: "request",
});

/**
 * Something people said about a passage of an entry, somewhere else: the
 * brain proposes it as a thread. It becomes one when a person accepts it.
 */
export interface CommentProposal {
  entityType: string;
  entityId: string;
  /** The words of the entry it was about. Words the entry lacks propose nothing. */
  quote: string;
  /** What was said, as it was said and by whom, oldest first. */
  remarks: CommentRemark[];
  /** The conversation it was said in. */
  conversationId: string;
  /** The name people know that conversation's place under. */
  place?: string | undefined;
  /**
   * The user ids of the people it was said among: only they see it until
   * it is accepted. Without it, everyone who can read the entry does.
   */
  audience?: string[] | undefined;
  /** The same for the same remarks, however often they are read. */
  key: string;
}
export const commentProposalSchema: z.ZodType<
  CommentProposal,
  CommentProposal
> = z.object({
  ...entry,
  quote: z.string().min(1).max(COMMENT_PASSAGE_LENGTH),
  remarks: z.array(commentRemarkSchema).min(1).max(COMMENT_PROPOSAL_LENGTH),
  conversationId: z.string().min(1).max(500),
  place: z.string().trim().min(1).max(200).optional(),
  audience: z.array(z.string().min(1)).min(1).max(1000).optional(),
  key: z.string().min(1).max(500),
});

/**
 * What became of a proposal:
 * - `proposed`: it waits for a person;
 * - `duplicate`: these remarks were proposed before;
 * - `no-passage`: the entry does not have those words;
 * - `no-entry`: there is no such entry.
 */
export type CommentProposalOutcome =
  "proposed" | "duplicate" | "no-passage" | "no-entry";

export interface CommentOpenThreadsRequest {
  entityType: string;
  entityId: string;
}
/**
 * The open threads of an entry, for a reader the asker has already let in to
 * the entry: it names no person and checks none. Never a proposal.
 */
export const commentOpenThreadsContract: BusContract<
  z.ZodType<CommentOpenThreadsRequest, CommentOpenThreadsRequest>,
  z.ZodType<{ threads: CommentThread[] }, { threads: CommentThread[] }>,
  "request"
> = defineBusContract({
  channel: "comments:open-threads",
  request: z.object(entry),
  response: z.object({ threads: z.array(commentThreadSchema) }),
  delivery: "request",
});

/**
 * Whether the brain proposes comments from what is said in a room about an
 * entry. Only then is such a room read at all; without an answer it is not.
 */
export const commentRoomsContract: BusContract<
  z.ZodType<Record<string, never>, Record<string, never>>,
  z.ZodType<{ read: boolean }, { read: boolean }>,
  "request"
> = defineBusContract({
  channel: "comments:rooms",
  request: z.strictObject({}),
  response: z.object({ read: z.boolean() }),
  delivery: "request",
});

/**
 * The brain proposes a thread. It names no person: nobody asked for it, and
 * who may see it is settled by the entry and the audience.
 */
export const commentProposeContract: BusContract<
  z.ZodType<CommentProposal, CommentProposal>,
  z.ZodType<
    { outcome: CommentProposalOutcome },
    { outcome: CommentProposalOutcome }
  >,
  "request"
> = defineBusContract({
  channel: "comments:propose",
  request: commentProposalSchema,
  response: z.object({
    outcome: z.enum(["proposed", "duplicate", "no-passage", "no-entry"]),
  }),
  delivery: "request",
});
