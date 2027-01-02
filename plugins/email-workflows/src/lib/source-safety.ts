import type { InboundEmail } from "@brains/contracts";
import type { RetainedMailClassification } from "../schemas/triage";

/** A generated field may not repeat this many consecutive words of the mail. */
export const COPIED_WORD_RUN_LENGTH = 8;

const HTML_ENTITIES: Record<string, string> = {
  nbsp: " ",
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
};

/**
 * The stored item is a derived projection: it may name people, places, dates
 * and organizations, but must not copy the mail. Refuses a field that repeats
 * a run of words from the body or subject, contains an address or identifier,
 * equals a header token, or equals the whole subject.
 */
export function assertClassificationIsDerived(
  email: InboundEmail,
  classification: RetainedMailClassification,
): void {
  const fields = [
    classification.title,
    classification.organization ?? "",
    ...classification.requestedActions,
    classification.summary,
  ].filter((field) => field.trim().length > 0);
  const sourceRuns = new Set(
    [email.text, htmlToText(email.html ?? ""), email.subject].flatMap(wordRuns),
  );
  const identifiers = identifierValues(email).map(lowercase);
  const wholeValues = [
    email.subject,
    email.headers.autoSubmitted,
    email.headers.precedence,
  ].flatMap(normalizedWords);

  const copies = fields.some(
    (field) =>
      wordRuns(field).some((run) => sourceRuns.has(run)) ||
      identifiers.some((identifier) => lowercase(field).includes(identifier)) ||
      normalizedWords(field).some((words) => wholeValues.includes(words)),
  );
  if (copies) {
    throw new Error("Mail classification copied source content");
  }
}

function identifierValues(email: InboundEmail): string[] {
  return [
    email.messageId,
    email.threadId,
    email.from?.address,
    email.replyTo?.address,
    ...email.to.map((recipient) => recipient.address),
    email.headers.listUnsubscribe,
    email.headers.listId,
  ].filter((value): value is string => Boolean(value?.trim()));
}

function htmlToText(html: string): string {
  return html
    .replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1\s*>/gi, " ")
    .replace(/<[^>]*>/g, " ")
    .replace(/&(#x?[0-9a-f]+|[a-z]+);/gi, (entity, name: string) =>
      decodeEntity(entity, name.toLowerCase()),
    );
}

function decodeEntity(entity: string, name: string): string {
  if (name.startsWith("#")) {
    const code = name.startsWith("#x")
      ? Number.parseInt(name.slice(2), 16)
      : Number.parseInt(name.slice(1), 10);
    return Number.isFinite(code) && code <= 0x10ffff
      ? String.fromCodePoint(code)
      : " ";
  }
  return HTML_ENTITIES[name] ?? entity;
}

/** Every run of COPIED_WORD_RUN_LENGTH consecutive normalized words. */
function wordRuns(value: string): string[] {
  const words = toWords(value);
  return words
    .slice(0, Math.max(0, words.length - COPIED_WORD_RUN_LENGTH + 1))
    .map((_word, start) =>
      words.slice(start, start + COPIED_WORD_RUN_LENGTH).join(" "),
    );
}

/** The whole value as normalized words, or nothing when it has no words. */
function normalizedWords(value: string | undefined): string[] {
  const words = toWords(value ?? "");
  return words.length > 0 ? [words.join(" ")] : [];
}

function toWords(value: string): string[] {
  return lowercase(value)
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .split(/\s+/)
    .filter((word) => word.length > 0);
}

function lowercase(value: string): string {
  return value.toLowerCase();
}
