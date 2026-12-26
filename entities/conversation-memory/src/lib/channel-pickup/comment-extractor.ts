import {
  COMMENT_PASSAGE_LENGTH,
  COMMENT_PROPOSAL_LENGTH,
  COMMENT_TEXT_LENGTH,
  type CommentRemark,
} from "@brains/contracts";
import { getErrorMessage } from "@brains/utils/error";
import type { Logger } from "@brains/utils/logger";
import { locatePassage } from "@brains/utils/passage-anchor";
import { CHANNEL_COMMENTS_TEMPLATE_NAME } from "../constants";
import type { MemoryContext } from "../memory-context";
import { channelCommentExtractionSchema } from "./comment-schema";
import {
  actorOf,
  citable,
  formatLines,
  hiddenLinesNote,
  labelOf,
  singleDay,
  speakerKey,
  type PositionedMessage,
  type Speaker,
} from "./messages";

/** The entry a conversation is about, as it is stored. */
export interface CommentedEntry {
  entityType: string;
  id: string;
  title?: string | undefined;
  content: string;
}

export interface CommentExtractionInput {
  entry: CommentedEntry;
  /** Messages before the new ones, shown to the model as context only. */
  context: PositionedMessage[];
  /** The messages not processed yet; every comment is raised by one of them. */
  fresh: PositionedMessage[];
}

/** Something people said about a passage of the entry, as they said it. */
export interface FoundComment {
  /** The words it is about, as the entry has them. */
  quote: string;
  /** The position of the message that raises it. */
  sourcePosition: number;
  /** That message, then the answers to it: each as it was written. */
  remarks: CommentRemark[];
}

export interface CommentExtractionResult {
  comments: FoundComment[];
}

/** How much of a long entry the model is shown. */
const ENTRY_SHOWN = 24_000;

function speakersOf(messages: PositionedMessage[]): Map<string, Speaker> {
  return messages.reduce((speakers, { message, guestWords }) => {
    if (guestWords) return speakers;
    const key = speakerKey(message);
    if (!speakers.has(key)) {
      speakers.set(key, {
        ref: `p${speakers.size + 1}`,
        label: labelOf(message),
      });
    }
    return speakers;
  }, new Map<string, Speaker>());
}

function buildPrompt(
  input: CommentExtractionInput,
  speakers: Map<string, Speaker>,
): string {
  const day = singleDay([...input.context, ...input.fresh]);
  const dated = day === undefined;
  const { entry } = input;
  const shown =
    entry.content.length > ENTRY_SHOWN
      ? `${entry.content.slice(0, ENTRY_SHOWN)}\n[the entry goes on]`
      : entry.content;
  return `People are talking about an entry. Find what they say about a particular passage of it.

The entry${entry.title ? `, "${entry.title}"` : ""}:
<entry>
${shown}
</entry>

Earlier messages (context only; never cite them):
${formatLines(input.context, speakers, dated)}

New messages:
${formatLines(input.fresh, speakers, dated)}

A message marked [with the brain] is a request to the brain or its answer;
never cite one.${hiddenLinesNote(
    [...input.context, ...input.fresh],
    "do not say\nsomething about the entry, there is no candidate",
  )}

Return under candidates everything in the new messages that is said about
the entry, each with:
- messages: the number of the new message that raises it, then the numbers of the new messages that answer it, in the order they were written. A message belongs to one candidate only;
- says: in a few words, what the message claims, asks or proposes about what the entry says ("doubts the time: the ferry leaves earlier"); "nothing" when it says nothing about what the entry says;
- kind: what it turns out to be:
  - "passage": a question about, a doubt about, a correction of, an addition to or a proposed change of particular words of the entry ("is eleven right? the ferry leaves at 22:40"). It says something about what those words say: whether they are right, clear or complete;
  - "related": on the subject of some words of the entry, but saying nothing about those words: work someone takes on, a wish, a memory, news ("I'll order the candles on Monday", "let's hope it stays dry");
  - "whole-entry": about the entry as a whole, with no particular words it is about ("nice piece", "this needs an intro");
  - "other": anything else: telling people the entry exists or asking them to read it ("I put it in the brain, have a look"), thanks, chatter;
- quote: the words of the entry it is about, copied from the entry exactly as they stand there: the shortest stretch that carries what is talked about, at most a sentence. Never words from the messages.

Only candidates of kind "passage" are kept: what a reader of the entry
would want to see beside those words. Most new messages hold none: return
an empty list then.`;
}

/**
 * Asks the model what in a conversation's new messages is said about a
 * passage of the entry the conversation is about. Keeps what is raised by a
 * person of the brain about words the entry has, in the words they used:
 * nothing is reworded, since it will stand under their name.
 */
export class ChannelCommentExtractor {
  private readonly context: Pick<MemoryContext, "ai">;
  private readonly logger: Logger;

  constructor(context: Pick<MemoryContext, "ai">, logger: Logger) {
    this.context = context;
    this.logger = logger;
  }

  public async extract(
    input: CommentExtractionInput,
  ): Promise<CommentExtractionResult> {
    // Neither what was said with the brain nor a guest's words can be cited.
    const fresh = citable(input.fresh);
    if (fresh.size === 0) return { comments: [] };
    const speakers = speakersOf([...input.context, ...input.fresh]);

    try {
      const result = await this.context.ai.generate(
        {
          prompt: buildPrompt(input, speakers),
          templateName: CHANNEL_COMMENTS_TEMPLATE_NAME,
          data: { schema: channelCommentExtractionSchema },
          representedIdentity: "none",
        },
        channelCommentExtractionSchema,
      );
      const taken = new Set<number>();
      const comments = result.candidates.flatMap((found): FoundComment[] => {
        if (found.kind !== "passage") return [];
        const range =
          found.quote.trim().length > 0 &&
          found.quote.length <= COMMENT_PASSAGE_LENGTH
            ? locatePassage(input.entry.content, {
                quote: found.quote,
                before: "",
                after: "",
              })
            : undefined;
        if (!range) return [];
        const positions = [...new Set(found.messages)].slice(
          0,
          COMMENT_PROPOSAL_LENGTH,
        );
        // Up to the first message that cannot stand as a person's remark.
        const said = positions.map((position) =>
          taken.has(position) ? undefined : remarkOf(fresh.get(position)),
        );
        const end = said.findIndex((remark) => !remark);
        const remarks = (end === -1 ? said : said.slice(0, end)).flatMap(
          (remark) => (remark ? [remark] : []),
        );
        const [sourcePosition] = positions;
        if (remarks.length === 0 || sourcePosition === undefined) return [];
        positions.slice(0, remarks.length).forEach((position) => {
          taken.add(position);
        });
        return [
          {
            quote: input.entry.content.slice(range.from, range.to),
            sourcePosition,
            remarks,
          },
        ];
      });
      return { comments };
    } catch (error) {
      this.logger.error("Channel comment extraction failed", {
        error: getErrorMessage(error),
      });
      throw error;
    }
  }
}

/** A message as a remark, when a person of the brain wrote it. */
function remarkOf(
  message: PositionedMessage["message"] | undefined,
): CommentRemark | undefined {
  if (!message) return undefined;
  const actor = actorOf(message);
  const text = message.content.trim();
  const at = new Date(message.timestamp);
  if (
    actor?.identity.kind !== "user" ||
    text.length === 0 ||
    text.length > COMMENT_TEXT_LENGTH ||
    Number.isNaN(at.getTime())
  ) {
    return undefined;
  }
  return {
    by: actor.identity.userId,
    name: labelOf(message),
    at: at.toISOString(),
    text,
  };
}
