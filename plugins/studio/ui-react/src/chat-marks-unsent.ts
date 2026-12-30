import {
  chatContinuityRequestSchema,
  type ChatContinuityRequest,
} from "@brains/contracts/chat";
import { z } from "@brains/utils/zod";
import { signingOut } from "./tab-places";

/** A pin, a bookmark or a read mark, as the brain is told of it. */
export type ChatMark = Pick<ChatContinuityRequest, "pin" | "bookmark" | "read">;

const marksSchema = z.array(
  chatContinuityRequestSchema.pick({ pin: true, bookmark: true, read: true }),
);
const LIMIT = 500;

function storageKey(basePath: string, owner: string): string {
  return `studio.chat.unsent:${JSON.stringify([basePath, owner])}`;
}

/** Forget what one person marked and the brain was not told, as at logout. */
export function clearUnsentMarks(basePath: string, owner: string): void {
  try {
    window.localStorage.removeItem(storageKey(basePath, owner));
  } catch {
    // Blocked storage keeps no marks to clear.
  }
}

/**
 * What one person marked and the brain does not know yet. It stays in this
 * browser until the brain has it, with one mark for each thing: the later.
 */
export class UnsentMarks {
  private readonly key: string;
  private readonly owner: string;
  /** Used where the browser stores nothing. */
  private memory: readonly ChatMark[] | undefined;

  constructor(basePath: string, owner: string) {
    this.key = storageKey(basePath, owner);
    this.owner = owner;
  }

  first(): ChatMark | undefined {
    return this.read()[0];
  }

  add(mark: ChatMark): void {
    const marks = this.read();
    const before = marks.find((one) => subject(one) === subject(mark));
    this.write([
      ...marks.filter((one) => one !== before),
      before && isReadLater(before, mark) ? before : mark,
    ]);
  }

  /** The brain has it, unless another mark took its place meanwhile. */
  sent(mark: ChatMark): void {
    const same = JSON.stringify(mark);
    this.write(this.read().filter((one) => JSON.stringify(one) !== same));
  }

  private read(): readonly ChatMark[] {
    if (signingOut(this.owner)) return [];
    if (this.memory) return this.memory;
    try {
      const stored = JSON.parse(window.localStorage.getItem(this.key) ?? "[]");
      return marksSchema.safeParse(stored).data ?? [];
    } catch {
      return [];
    }
  }

  private write(marks: readonly ChatMark[]): void {
    if (signingOut(this.owner)) return;
    const next = marks.slice(-LIMIT);
    try {
      if (next.length)
        window.localStorage.setItem(this.key, JSON.stringify(next));
      else window.localStorage.removeItem(this.key);
      this.memory = undefined;
    } catch {
      this.memory = next;
    }
  }
}

/** What a mark is on; a later mark on the same takes its place. */
function subject({ pin, bookmark, read }: ChatMark): string {
  return JSON.stringify([
    pin?.id,
    bookmark?.conversationId,
    bookmark?.messageId,
    read?.id,
  ]);
}

function isReadLater(one: ChatMark, other: ChatMark): boolean {
  return (
    one.read !== undefined &&
    other.read !== undefined &&
    Date.parse(one.read.at) > Date.parse(other.read.at)
  );
}
