/**
 * Counts the changes to the threads of each entry, for whoever waits for
 * news of one. Kept in memory: after a restart every `seen` is old, and
 * whoever waited reads the threads again.
 */
export class ThreadFeed {
  private readonly id = crypto.randomUUID();
  private readonly counts = new Map<string, number>();
  private readonly waiting = new Map<string, Set<() => void>>();
  private closed = false;

  /** The threads of an entry changed. */
  tell(entityType: string, entityId: string): void {
    const key = keyOf(entityType, entityId);
    this.counts.set(key, (this.counts.get(key) ?? 0) + 1);
    for (const wake of this.waiting.get(key) ?? []) wake();
  }

  /**
   * The brain is stopping: whoever waits is answered now, and nobody is held
   * from here on, so no open page keeps the brain from stopping.
   */
  close(): void {
    this.closed = true;
    for (const wakes of this.waiting.values()) for (const wake of wakes) wake();
  }

  /**
   * Answers at once when `seen` is not what is current, else when something
   * changes or `limitMs` has passed. What it answers is what is current.
   */
  async wait(
    entityType: string,
    entityId: string,
    seen: string | undefined,
    limitMs: number,
  ): Promise<string> {
    const key = keyOf(entityType, entityId);
    if (seen === this.seen(key) && !this.closed) {
      const news = Promise.withResolvers<void>();
      const timer = setTimeout(news.resolve, limitMs);
      const waiting = this.waiting.get(key) ?? new Set();
      this.waiting.set(key, waiting.add(news.resolve));
      await news.promise;
      clearTimeout(timer);
      waiting.delete(news.resolve);
      if (waiting.size === 0) this.waiting.delete(key);
    }
    return this.seen(key);
  }

  private seen(key: string): string {
    return `${this.id}:${this.counts.get(key) ?? 0}`;
  }
}

function keyOf(entityType: string, entityId: string): string {
  return `${entityType}\n${entityId}`;
}
