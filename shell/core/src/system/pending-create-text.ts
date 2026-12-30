import { actorRefKey } from "@brains/contracts";
import type { CreateQuestion } from "@brains/entity-service";
import type { ToolContext } from "@brains/mcp-service";
import type { z } from "@brains/utils/zod";
import type { createInputSchema } from "./schemas";
import { isCopyOf } from "./text-copy";

type CreateSource = z.infer<typeof createInputSchema>["source"];

/** The text a create was given when its type asked the user a question. */
interface PendingText {
  /** The source asked about, frozen to its message and content hash. */
  source: CreateSource;
  content: string;
  question: CreateQuestion;
  /** The caller may have supplied the title separately from the pinned body. */
  title?: string;
  expiresAt: number;
}

/** What a retry's source resolved to. */
export interface RetrySource {
  source: CreateSource;
  content: string | undefined;
  resolvedMessageId: string | undefined;
}

export type RetryResolution =
  /** Save the pinned original: its bytes and its frozen source. */
  | { kind: "pinned"; source: CreateSource; content: string; title?: string }
  /** Save what the retry names. Only an exact re-selection can inherit a title. */
  | { kind: "as-given"; title?: string };

function pinnedText(
  pending: PendingText,
): Extract<RetryResolution, { kind: "pinned" }> {
  return {
    kind: "pinned",
    source: pending.source,
    content: pending.content,
    ...(pending.title && { title: pending.title }),
  };
}

const PIN_LIFETIME_MS = 30 * 60 * 1000;

/** The longest message still read as the answer to a question. */
const ANSWER_MAX_LENGTH = 400;

/** Slide separators a writer adds when told where a deck's slides break. */
const SEPARATOR_LINE = /^[ \t]*---[ \t]*$/gm;

function words(text: string): string {
  return text.replace(/\s+/g, " ").trim();
}

function withSlideBreaks(pending: PendingText, content: string): boolean {
  return (
    pending.question === "slide-breaks" &&
    content !== pending.content &&
    words(content.replace(SEPARATOR_LINE, "")) === words(pending.content)
  );
}

function pinnedMessageId(source: CreateSource): string | undefined {
  return source.kind === "user-message" ? source.messageId : undefined;
}

/** Whether a retry selects its own part of a message, not the pinned one's. */
function selectsAnew(source: CreateSource, pinned: CreateSource): boolean {
  if (source.kind !== "user-message") return false;
  const { startAfter, endBefore } = source;
  if (!startAfter && !endBefore) return false;
  return (
    pinned.kind !== "user-message" ||
    startAfter !== pinned.startAfter ||
    endBefore !== pinned.endBefore
  );
}

/** Whether the latest message, as a retry selects it, is the user's answer. */
function isAnswer(pending: PendingText, retry: RetrySource): boolean {
  const length = retry.content?.length ?? 0;
  return (
    length <= ANSWER_MAX_LENGTH &&
    length * 2 < pending.content.length &&
    !selectsAnew(retry.source, pending.source)
  );
}

/**
 * Verbatim text survives a clarifying question. When a type asks the user
 * something before a create is confirmed (a project's year, a doc's
 * section, where a deck's slides break), the text it was given is pinned
 * per caller, audience, conversation and type. The retry saves those bytes
 * when the model resends its own copy of the text, or the latest message,
 * which holds the answer. Any other text is saved as given and ends the pin.
 * Separators added after a slide-break question are saved as given too.
 */
export class PendingCreateTexts {
  private readonly pins = new Map<string, PendingText>();
  private readonly now: () => number;

  constructor(now: () => number = Date.now) {
    this.now = now;
  }

  pin(key: string, pending: Omit<PendingText, "expiresAt">): void {
    this.pins.set(key, {
      ...pending,
      expiresAt: this.now() + PIN_LIFETIME_MS,
    });
  }

  clearSaved(key: string, content: string | undefined): void {
    // An older approval may finish while a different question is outstanding.
    const pending = this.live(key);
    if (!pending || content === undefined) return;
    if (pending.content === content || withSlideBreaks(pending, content)) {
      this.pins.delete(key);
    }
  }

  private live(key: string): PendingText | undefined {
    const pending = this.pins.get(key);
    if (pending && pending.expiresAt < this.now()) {
      this.pins.delete(key);
      return undefined;
    }
    return pending;
  }

  /**
   * For a retry whose boundaries the latest message, which holds the answer,
   * does not contain: the same selection in the original message, and the
   * original to save when they fit there.
   */
  fromOriginal(
    key: string,
    source: CreateSource,
  ):
    | {
        source: CreateSource;
        pinned: Extract<RetryResolution, { kind: "pinned" }>;
      }
    | undefined {
    const pending = this.live(key);
    const messageId = pending && pinnedMessageId(pending.source);
    if (!messageId || source.kind !== "user-message" || source.messageId) {
      return undefined;
    }
    return { source: { ...source, messageId }, pinned: pinnedText(pending) };
  }

  resolve(key: string, retry: RetrySource): RetryResolution {
    const pending = this.live(key);
    if (!pending) return { kind: "as-given" };

    const pinnedId = pinnedMessageId(pending.source);
    if (
      retry.source.kind === "user-message" &&
      pinnedId &&
      retry.resolvedMessageId === pinnedId &&
      retry.content === pending.content &&
      pending.title
    ) {
      return { kind: "as-given", title: pending.title };
    }
    if (retry.source.kind === "user-message" && retry.source.messageId) {
      // A message the model names: the original, or new text the user pasted.
      if (retry.source.messageId !== pinnedId) this.pins.delete(key);
      return { kind: "as-given" };
    }
    if (retry.content === undefined) return { kind: "as-given" };
    if (withSlideBreaks(pending, retry.content)) {
      return { kind: "as-given" };
    }
    if (retry.source.kind === "text" || retry.source.kind === "document") {
      if (isCopyOf(retry.content, pending.content)) return pinnedText(pending);
      this.pins.delete(key);
    }
    if (
      retry.source.kind === "user-message" &&
      retry.resolvedMessageId !== pinnedId
    ) {
      // The latest message: the user's short answer, or new text they pasted.
      if (isAnswer(pending, retry)) return pinnedText(pending);
      this.pins.delete(key);
    }
    return { kind: "as-given" };
  }
}

/** A conversation may have several authors or change audience between turns. */
export function pendingCreateKey(
  context: ToolContext,
  entityType: string,
): string | undefined {
  if (!context.conversationId && !context.channelId) return undefined;
  return JSON.stringify([
    context.interfaceType,
    context.interfaceId,
    context.conversationId,
    context.channelId,
    actorRefKey(context.actor),
    context.userPermissionLevel,
    context.actorPermissionLevel,
    context.readerGroupId,
    entityType,
  ]);
}

/** The source a model passes to save the pinned text again, without internal fields. */
export function retrySourceHint(source: CreateSource): CreateSource {
  if (source.kind !== "user-message") return source;
  const { contentHash: _hash, ...hint } = source;
  return hint;
}
