import {
  defineStateMachine,
  type StateMachine,
} from "@brains/utils/state-machine";

/**
 * stale: it changed while it was read, and is read again after.
 * waiting: reading it or telling of it failed, and it is retried later.
 */
type SourceState = "settled" | "queued" | "reading" | "stale" | "waiting";

export const pushSourceMachine: StateMachine<
  SourceState,
  "queue" | "read" | "outdate" | "requeue" | "settle" | "wait" | "resume"
> = defineStateMachine({
  name: "notification source",
  initial: ["settled"],
  states: ["settled", "queued", "reading", "stale", "waiting"],
  steps: {
    queue: { from: ["settled"], to: "queued" },
    read: { from: ["queued"], to: "reading" },
    outdate: { from: ["reading"], to: "stale" },
    requeue: { from: ["stale"], to: "queued" },
    settle: { from: ["reading"], to: "settled" },
    /** A change made while it failed is read by the retry, not sooner. */
    wait: { from: ["reading", "stale"], to: "waiting" },
    resume: { from: ["waiting"], to: "queued" },
  },
});

interface Source {
  state: SourceState;
  /** Failed reads and deliveries in a row. */
  failures: number;
  retry?: ReturnType<typeof setTimeout>;
}

/** The Inbox sources with something to tell of, or still to be read. */
export class PushSources {
  private readonly sources = new Map<string, Source>();

  /** A source that waits for its retry is read by that retry. */
  changed(id: string): void {
    const source = this.source(id);
    if (!move(source, "queue")) move(source, "outdate");
  }

  hasQueued(): boolean {
    return [...this.sources.values()].some(({ state }) => state === "queued");
  }

  /** Every queued source, to be read now. */
  take(): Set<string> {
    return new Set(
      [...this.sources].flatMap(([id, source]) =>
        move(source, "read") ? [id] : [],
      ),
    );
  }

  /** Read and told, or put off until its next change. */
  done(id: string): void {
    const source = this.source(id);
    source.failures = 0;
    if (!move(source, "requeue")) move(source, "settle");
  }

  /** How often it failed in a row, this time included. */
  failed(id: string): number {
    return ++this.source(id).failures;
  }

  /** Queue it again later, and say so then. */
  retry(id: string, delay: number, queued: () => void): void {
    const source = this.source(id);
    if (!move(source, "wait")) return;
    source.retry = setTimeout(() => {
      if (move(source, "resume")) queued();
    }, delay);
    source.retry.unref();
  }

  stop(): void {
    for (const { retry } of this.sources.values()) clearTimeout(retry);
    this.sources.clear();
  }

  private source(id: string): Source {
    const known = this.sources.get(id);
    if (known) return known;
    const source: Source = { state: "settled", failures: 0 };
    this.sources.set(id, source);
    return source;
  }
}

function move(
  source: Source,
  step: Parameters<typeof pushSourceMachine.next>[1],
): boolean {
  const next = pushSourceMachine.next(source.state, step);
  if (!next) return false;
  source.state = next;
  return true;
}
