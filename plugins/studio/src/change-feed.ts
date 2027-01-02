import type { ContentVisibility } from "@brains/contracts";
import type { ChangedEntry, EntryNews } from "./change-contract";

export interface EntryChange extends ChangedEntry {
  /** What it could be read at when it was deleted; a change that is not one has none. */
  deletedAt?: ContentVisibility | undefined;
}

/** The news before it is known who hears it. */
export interface FeedNews extends EntryNews {
  changes: EntryChange[];
}

/** How many changes are kept for whoever was not listening. */
const KEPT = 200;

/**
 * What changed in the brain, for every page that is open, whoever or whatever
 * changed it. Kept in memory: after a restart every `seen` is old, and whoever
 * waited reads again.
 */
export class ChangeFeed {
  private readonly id = crypto.randomUUID();
  private count = 0;
  private kept: EntryChange[] = [];
  private readonly waiting = new Set<() => void>();
  private closed = false;

  tell(change: EntryChange): void {
    this.count += 1;
    this.kept = [...this.kept, change].slice(-KEPT);
    for (const wake of this.waiting) wake();
  }

  /**
   * The brain is stopping: whoever waits is answered now, and nobody is held
   * from here on, so no open page keeps the brain from stopping.
   */
  close(): void {
    this.closed = true;
    for (const wake of this.waiting) wake();
  }

  /** Answers at once when something changed since `seen`, else on the next change or after `limitMs`. */
  async wait(
    seen: string | undefined,
    limitMs: number,
    signal?: AbortSignal,
  ): Promise<FeedNews> {
    if (seen === this.seen() && !this.closed) {
      const news = Promise.withResolvers<void>();
      const timer = setTimeout(news.resolve, limitMs);
      const stop = (): void => news.resolve();
      signal?.addEventListener("abort", stop, { once: true });
      this.waiting.add(news.resolve);
      await news.promise;
      this.waiting.delete(news.resolve);
      signal?.removeEventListener("abort", stop);
      clearTimeout(timer);
    }
    return this.since(seen);
  }

  private since(seen: string | undefined): FeedNews {
    const current = this.seen();
    // Whoever has only just come has read nothing yet that could be old.
    if (seen === undefined)
      return { seen: current, changes: [], missed: false };
    const [id, at] = seen.split(":");
    const behind = this.count - Number(at);
    return id !== this.id || !(behind >= 0) || behind > this.kept.length
      ? { seen: current, changes: [], missed: true }
      : {
          seen: current,
          changes: behind === 0 ? [] : this.kept.slice(-behind),
          missed: false,
        };
  }

  private seen(): string {
    return `${this.id}:${this.count}`;
  }
}
