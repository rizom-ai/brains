import type {
  CommentProposal,
  CommentProposalOutcome,
} from "@brains/contracts";
import type {
  ChannelCommentExtractor,
  CommentedEntry,
} from "./comment-extractor";
import type { PositionedMessage } from "./messages";

/** An entry, named. */
export interface EntryRef {
  entityType: string;
  id: string;
}

export interface CommentPickupDeps {
  extractor: Pick<ChannelCommentExtractor, "extract">;
  /** The entry the messages are about, when they are about one. */
  about: (messages: PositionedMessage[]) => EntryRef | undefined;
  /**
   * The entry as stored, if the people of the conversation may read it. In
   * the entry's own room it is read whoever else may read it: a proposal is
   * shown only to people of the room who can read the entry themselves.
   */
  entry: (
    ref: EntryRef,
    inItsRoom: boolean,
  ) => Promise<CommentedEntry | undefined>;
  /** Hands a proposal to whatever keeps comments; nothing when nothing does. */
  propose: (
    proposal: CommentProposal,
  ) => Promise<CommentProposalOutcome | undefined>;
}

export interface CommentBatch {
  conversationId: string;
  /** What names the batch's records: a group's apart from the team's. */
  key: string;
  /** The name people know the conversation's place under. */
  place?: string | undefined;
  /**
   * The people it was said among, when that is not the whole team. Empty
   * when none of them is left, which is not the same as absent.
   */
  audience?: string[] | undefined;
  /** The entry its room is about, which needs no link to be known. */
  about?: EntryRef | undefined;
  context: PositionedMessage[];
  fresh: PositionedMessage[];
}

/**
 * Proposes as comment threads what a batch's new messages say about
 * passages of the entry the conversation is about. Nothing when it is about
 * no entry, when its people may not read the entry, when none of them is
 * left, or when the brain keeps no comments. The keys of what now waits for a person.
 */
export async function proposeComments(
  deps: CommentPickupDeps,
  batch: CommentBatch,
): Promise<string[]> {
  if (batch.fresh.length === 0) return [];
  // Said among people of whom none is left: there is nobody to propose it to.
  if (batch.audience?.length === 0) return [];
  const ref = batch.about ?? deps.about([...batch.context, ...batch.fresh]);
  const entry = ref && (await deps.entry(ref, batch.about !== undefined));
  if (!entry) return [];
  const { comments } = await deps.extractor.extract({
    entry,
    context: batch.context,
    fresh: batch.fresh,
  });
  // One after the other: the same passage raised twice is proposed in order.
  return comments.reduce<Promise<string[]>>(async (proposed, comment) => {
    const done = await proposed;
    // The same for the same message, however often the batch is read.
    const key = `${batch.key}:${comment.sourcePosition}`;
    const outcome = await deps.propose({
      entityType: entry.entityType,
      entityId: entry.id,
      quote: comment.quote,
      remarks: comment.remarks,
      conversationId: batch.conversationId,
      ...(batch.place ? { place: batch.place } : {}),
      ...(batch.audience ? { audience: batch.audience } : {}),
      key,
    });
    return outcome === "proposed" ? [...done, key] : done;
  }, Promise.resolve([]));
}

/** An entry's address in Studio, wherever Studio is served. */
const ENTRY_LINK =
  /https?:\/\/[^\s<>()]*?\/entities\/([^/\s?#<>()]+)\/([^/\s?#<>()]+)/g;

function decoded(part: string): string | undefined {
  try {
    return decodeURIComponent(part);
  } catch {
    return undefined;
  }
}

/**
 * The entry a conversation is about, by the link people last gave to one:
 * its address in Studio, in a message of the team that was not for the brain.
 */
export function entryLinkedIn(
  messages: PositionedMessage[],
): EntryRef | undefined {
  return messages
    .filter(({ withBrain, guestWords }) => !withBrain && !guestWords)
    .flatMap(({ message }) => [...message.content.matchAll(ENTRY_LINK)])
    .flatMap(([, type, id]) => {
      const entityType = type && decoded(type);
      const entryId = id && decoded(id.replace(/[.,;:!]+$/, ""));
      return entityType && entryId ? [{ entityType, id: entryId }] : [];
    })
    .at(-1);
}
