import type { SpaceNoticeTried } from "@brains/contracts";
import type { Message } from "chat";

/** How far the platform's clock may be from the brain's. */
const CLOCK_SLACK_MS = 60_000;

/** A room's messages, newest first. */
export interface NoticeHistory {
  readonly messages: AsyncIterable<
    Pick<Message, "id" | "text" | "raw" | "author" | "metadata">
  >;
}

/**
 * Whether an earlier try reached the room. `unsure` when the bot said
 * something since that it cannot read back.
 */
export type NoticeSearch =
  { outcome: "found"; messageId: string } | { outcome: "absent" | "unsure" };

interface MatrixEvent {
  isDecryptionFailure(): boolean;
}

function isMatrixEvent(raw: unknown): raw is MatrixEvent {
  return (
    typeof raw === "object" &&
    raw !== null &&
    "isDecryptionFailure" in raw &&
    typeof raw.isDecryptionFailure === "function"
  );
}

/** Every text in what a platform gives back: a card has it all over. */
function textsIn(value: unknown): string[] {
  if (typeof value === "string") return [value];
  if (typeof value !== "object" || value === null) return [];
  return Object.values(value).flatMap(textsIn);
}

/**
 * A text's letters and digits. Platforms rewrite the rest: Slack escapes
 * signs, names emoji and wraps links, and each marks emphasis its own way.
 */
function bare(text: string): string {
  return text
    .replace(/<([^<>|\s]+)\|([^<>]+)>/g, "$2")
    .replace(/&(?:amp|lt|gt);/g, "")
    .replace(/:[a-z0-9_+-]+:/g, "")
    .replace(/[^\p{L}\p{N}]/gu, "")
    .toLowerCase();
}

/** Look in the room for the notice an earlier try may have left there. */
export async function findPostedNotice(
  history: NoticeHistory,
  tried: SpaceNoticeTried,
): Promise<NoticeSearch> {
  const since = Date.parse(tried.at) - CLOCK_SLACK_MS;
  const posts = tried.posts.map(({ title, lines }) =>
    [title, ...lines].map(bare),
  );
  let isUnsure = false;
  for await (const { id, text, raw, author, metadata } of history.messages) {
    if (metadata.dateSent.getTime() < since) break;
    if (!author.isMe) continue;
    // Each start is a new Matrix device: the keys of what the last one said
    // just before it was killed may never have reached the backup.
    if (isMatrixEvent(raw)) isUnsure ||= raw.isDecryptionFailure();
    const said = [text, ...(isMatrixEvent(raw) ? [] : textsIn(raw))]
      .map(bare)
      .join(" ");
    if (posts.some((post) => post.every((part) => said.includes(part))))
      return { outcome: "found", messageId: id };
  }
  return { outcome: isUnsure ? "unsure" : "absent" };
}
