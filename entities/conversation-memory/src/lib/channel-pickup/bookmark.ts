import { spaceNoticeTriedSchema } from "@brains/contracts";
import { z } from "@brains/utils/zod";

type ChannelNoticeSchema = z.ZodObject<{
  key: z.ZodString;
  forGroup: z.ZodOptional<z.ZodBoolean>;
  groupId: z.ZodOptional<z.ZodString>;
  cards: z.ZodArray<
    z.ZodObject<{
      id: z.ZodString;
      kind: z.ZodOptional<
        z.ZodEnum<{ decision: "decision"; insight: "insight" }>
      >;
      title: z.ZodString;
      owner: z.ZodOptional<z.ZodString>;
      dueDate: z.ZodOptional<z.ZodString>;
      sourceMessageId: z.ZodOptional<z.ZodString>;
      change: z.ZodOptional<
        z.ZodEnum<{
          updated: "updated";
          withdrawn: "withdrawn";
          superseded: "superseded";
        }>
      >;
      undo: z.ZodOptional<
        z.ZodObject<{
          outcome: z.ZodEnum<{ removed: "removed"; kept: "kept" }>;
          by: z.ZodString;
        }>
      >;
    }>
  >;
  postingAt: z.ZodOptional<z.ZodString>;
  failedAt: z.ZodOptional<z.ZodString>;
  tried: z.ZodOptional<typeof spaceNoticeTriedSchema>;
  projectRoom: z.ZodOptional<z.ZodBoolean>;
  postedMessageId: z.ZodOptional<z.ZodString>;
}>;

/** The note a batch's cards are announced with, until it is posted. */
const channelNoticeSchema: ChannelNoticeSchema = z.object({
  /** The message range it covers, e.g. "12-17". */
  key: z.string().min(1),
  /** Announced in a group's room: what it lists is that group's alone. */
  forGroup: z.boolean().optional(),
  /** The audience at capture, even if delivery happens much later. */
  groupId: z.string().min(1).optional(),
  cards: z.array(
    z.object({
      id: z.string().min(1),
      /** What the line announces; a card when it says nothing. */
      kind: z.enum(["decision", "insight"]).optional(),
      title: z.string().min(1),
      owner: z.string().min(1).optional(),
      /** When the card is due, as YYYY-MM-DD. */
      dueDate: z.string().min(1).optional(),
      /** The chat message the card was found in, to pin. */
      sourceMessageId: z.string().min(1).optional(),
      /** What the batch did to an own card; absent for a card it added. */
      change: z.enum(["updated", "withdrawn", "superseded"]).optional(),
      /** What someone's Undo did: removed it, or kept it as the board changed it. */
      undo: z
        .object({
          outcome: z.enum(["removed", "kept"]),
          by: z.string().min(1),
        })
        .optional(),
    }),
  ),
  /** When a drain started posting it; a fresh one makes others skip it. */
  postingAt: z.string().optional(),
  /** When a post last failed; the channel has not been told since. */
  failedAt: z.string().optional(),
  /** What went out before, until one is known to be in the channel. */
  tried: spaceNoticeTriedSchema.optional(),
  /** Set once the chat interface has posted it. */
  projectRoom: z.boolean().optional(),
  postedMessageId: z.string().min(1).optional(),
});

export type ChannelNotice = z.output<typeof channelNoticeSchema>;

type ChannelBookmarkSchema = z.ZodObject<{
  processedThrough: z.ZodNumber;
  claim: z.ZodOptional<
    z.ZodObject<{
      through: z.ZodNumber;
      jobId: z.ZodString;
      at: z.ZodString;
    }>
  >;
  notices: z.ZodOptional<z.ZodArray<ChannelNoticeSchema>>;
  rejected: z.ZodOptional<z.ZodArray<z.ZodString>>;
  own: z.ZodOptional<z.ZodRecord<z.ZodString, z.ZodString>>;
  forget: z.ZodOptional<z.ZodArray<z.ZodString>>;
}>;

export const channelBookmarkSchema: ChannelBookmarkSchema = z.object({
  /** The last message position handled. */
  processedThrough: z.number().int().min(0),
  /** The run processing the next batch, up to `through`. */
  claim: z
    .object({
      through: z.number().int().min(1),
      jobId: z.string().min(1),
      at: z.string(),
    })
    .optional(),
  /** Notices still to post, and recent posted ones for Undo. */
  notices: z.array(channelNoticeSchema).optional(),
  /** Cards someone took back with Undo; the pickup never writes them again. */
  rejected: z.array(z.string().min(1)).optional(),
  /**
   * The decisions and insights the pickup wrote, by id: the hash of what it
   * wrote. One whose content still has that hash is the pickup's own; one
   * edited since, or not listed here, belongs to whoever edited it. Kept
   * here, not in the entity: its file states nothing a person does not
   * read.
   */
  own: z.record(z.string(), z.string()).optional(),
  /**
   * Messages of a room about an entry, by the chat app's own ids, that were
   * read for comments and are read along with nothing that follows: the chat
   * interface takes what they said out of the store.
   */
  forget: z.array(z.string().min(1)).optional(),
});

export type ChannelBookmark = z.output<typeof channelBookmarkSchema>;
