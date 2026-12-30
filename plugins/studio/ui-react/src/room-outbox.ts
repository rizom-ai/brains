import type { RoomSendInput } from "@brains/contracts";
import { outgoingMachine, type OutgoingState } from "./room-machines";

/** What a person says: the text, who it is meant for and what it answers. */
export type RoomDraft = Pick<
  RoomSendInput,
  "text" | "mentions" | "replyTo" | "audience" | "thread"
> & {
  /** Sent on its own; the text is its name. */
  file?: File;
};

/** A message of the person's that the room does not show yet. */
export interface OutgoingMessage extends RoomDraft {
  sendId: string;
  state: OutgoingState;
  /** The room's own id for it, once it was sent. */
  messageId?: string | undefined;
}

/** What a person said in a room and the room does not show yet. */
export class RoomOutbox {
  private messages: readonly OutgoingMessage[] = [];
  /** Settles once everything handed over so far was sent, or failed. */
  private delivered = Promise.resolve();
  private readonly listeners = new Set<() => void>();

  read = (): readonly OutgoingMessage[] => this.messages;

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return (): void => {
      this.listeners.delete(listener);
    };
  };

  add(message: OutgoingMessage): void {
    this.set([...this.messages, message]);
  }

  /** The message a step later; undefined when it may not take that step. */
  step(
    sendId: string,
    step: Parameters<typeof outgoingMachine.next>[1],
    messageId?: string,
  ): OutgoingMessage | undefined {
    const message = this.messages.find((one) => one.sendId === sendId);
    const state = message && outgoingMachine.next(message.state, step);
    if (!message || !state) return undefined;
    const next = { ...message, state, ...(messageId && { messageId }) };
    this.set(this.messages.map((one) => (one === message ? next : one)));
    return next;
  }

  /** Let go of what the room shows itself, by the room's own id for it. */
  arrived(ids: ReadonlySet<string>): void {
    this.keep(({ messageId }) => !messageId || !ids.has(messageId));
  }

  /** Let go of what was sent: whoever opens the room now reads it there. */
  open(): void {
    this.keep(({ state }) => state !== "sent");
  }

  /** One after the other, so the room has them in the order they were said. */
  inTurn(deliver: () => Promise<void>): void {
    this.delivered = this.delivered.then(deliver);
  }

  private keep(isWaiting: (message: OutgoingMessage) => boolean): void {
    if (!this.messages.every(isWaiting))
      this.set(this.messages.filter(isWaiting));
  }

  private set(messages: readonly OutgoingMessage[]): void {
    this.messages = messages;
    this.listeners.forEach((listener) => listener());
  }
}

/** By room and person, while Studio stays open. */
const outboxes = new Map<string, RoomOutbox>();

export function roomOutbox(
  roomId: string,
  personId: string | undefined,
): RoomOutbox {
  const key = JSON.stringify([roomId, personId]);
  const outbox = outboxes.get(key) ?? new RoomOutbox();
  outboxes.set(key, outbox);
  return outbox;
}
