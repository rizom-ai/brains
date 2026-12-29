import { z } from "@brains/utils/zod";
import { defineBusContract, type BusContract } from "./bus-contract";

/**
 * Discussions of the brain's work elsewhere: a source (Hacker News, later
 * Reddit or LinkedIn comments) finds a thread that links to one of the
 * brain's domains and hands what it sees to the discussions owner, which
 * keeps the thread and lists it in the Inbox. Comment text is never handed
 * over here; the owner asks the thread's source for it when the thread is
 * opened.
 */

type DiscussionSourceIdSchema = z.ZodString;

/** A source's id: lowercase words joined by dashes, such as `hacker-news`. */
export const discussionSourceIdSchema: DiscussionSourceIdSchema = z
  .string()
  .regex(/^[a-z][a-z0-9-]{0,39}$/);

type DiscussionObservationSchema = z.ZodObject<
  {
    source: DiscussionSourceIdSchema;
    sourceName: z.ZodString;
    externalId: z.ZodString;
    url: z.ZodURL;
    title: z.ZodString;
    author: z.ZodOptional<z.ZodString>;
    matchedUrl: z.ZodString;
    createdAt: z.ZodISODateTime;
    points: z.ZodOptional<z.ZodNumber>;
    commentCount: z.ZodNumber;
    latestCommentAt: z.ZodOptional<z.ZodISODateTime>;
  },
  z.core.$strict
>;

/**
 * A thread as its source sees it now. `url` is the thread itself;
 * `matchedUrl` is the link to the brain's domain that made it a match.
 */
export const discussionObservationSchema: DiscussionObservationSchema =
  z.strictObject({
    source: discussionSourceIdSchema,
    sourceName: z.string().trim().min(1).max(60),
    externalId: z.string().trim().min(1).max(200),
    url: z.url(),
    title: z.string().trim().min(1).max(300),
    author: z.string().trim().min(1).max(100).optional(),
    matchedUrl: z.string().trim().min(1).max(2_000),
    createdAt: z.iso.datetime(),
    points: z.number().int().optional(),
    commentCount: z.number().int().nonnegative(),
    latestCommentAt: z.iso.datetime().optional(),
  });

export type DiscussionObservation = z.output<
  typeof discussionObservationSchema
>;

type DiscussionObservedAckSchema = z.ZodObject<
  Record<string, never>,
  z.core.$strict
>;

/** An acknowledgement carries nothing; it exists or it does not. */
export const discussionObservedAckSchema: DiscussionObservedAckSchema =
  z.strictObject({});

/**
 * A source hands a new or changed thread to the discussions owner. Without
 * an acknowledgement the source hands it over again on its next check.
 */
export const discussionObservedContract: BusContract<
  DiscussionObservationSchema,
  DiscussionObservedAckSchema,
  "request"
> = defineBusContract({
  channel: "discussion:observed",
  request: discussionObservationSchema,
  response: discussionObservedAckSchema,
  delivery: "request",
});

type DiscussionDetailRequestSchema = z.ZodObject<
  {
    source: DiscussionSourceIdSchema;
    externalId: z.ZodString;
    limit: z.ZodNumber;
  },
  z.core.$strict
>;

export const discussionDetailRequestSchema: DiscussionDetailRequestSchema =
  z.strictObject({
    source: discussionSourceIdSchema,
    externalId: z.string().trim().min(1).max(200),
    limit: z.number().int().min(1).max(50),
  });

export type DiscussionDetailRequest = z.output<
  typeof discussionDetailRequestSchema
>;

type DiscussionCommentSchema = z.ZodObject<
  { author: z.ZodString; createdAt: z.ZodISODateTime; text: z.ZodString },
  z.core.$strict
>;

/** One comment as plain text, its markup already removed by its source. */
export const discussionCommentSchema: DiscussionCommentSchema = z.strictObject({
  author: z.string().trim().min(1).max(100),
  createdAt: z.iso.datetime(),
  text: z.string().max(4_000),
});

export type DiscussionComment = z.output<typeof discussionCommentSchema>;

type DiscussionDetailResponseSchema = z.ZodObject<
  { comments: z.ZodOptional<z.ZodArray<DiscussionCommentSchema>> },
  z.core.$strict
>;

/** No comments is the answer of a source that does not own the thread. */
export const discussionDetailResponseSchema: DiscussionDetailResponseSchema =
  z.strictObject({
    comments: z.array(discussionCommentSchema).max(50).optional(),
  });

export type DiscussionDetailResponse = z.output<
  typeof discussionDetailResponseSchema
>;

/**
 * A thread's newest comments, newest first, asked of every source; the
 * thread's own source answers with them.
 */
export const discussionDetailContract: BusContract<
  DiscussionDetailRequestSchema,
  DiscussionDetailResponseSchema,
  "collect"
> = defineBusContract({
  channel: "discussion:detail",
  request: discussionDetailRequestSchema,
  response: discussionDetailResponseSchema,
  delivery: "collect",
});
