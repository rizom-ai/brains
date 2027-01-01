/** Counts the news of one room for one person, while someone asks for it. */
export class RoomFeed {
  private readonly id = crypto.randomUUID();
  private readonly options: {
    follow(signal: AbortSignal): AsyncIterable<unknown>;
    lingerMs: number;
    retryMs: number;
    stopped(): void;
  };
  private readonly stopping = new AbortController();
  private readonly waiting = new Set<() => void>();
  private count = 0;
  private linger: ReturnType<typeof setTimeout> | undefined;

  constructor(options: RoomFeed["options"]) {
    this.options = options;
    void this.follow();
  }

  /** Another feed's `seen` counts as old: what came in between is unknown. */
  async wait(seen: string | undefined, limitMs: number): Promise<string> {
    clearTimeout(this.linger);
    if (seen === this.seen) {
      const news = Promise.withResolvers<void>();
      const timer = setTimeout(news.resolve, limitMs);
      this.waiting.add(news.resolve);
      await news.promise;
      clearTimeout(timer);
      this.waiting.delete(news.resolve);
    }
    if (this.waiting.size === 0) {
      clearTimeout(this.linger);
      this.linger = setTimeout(() => {
        this.options.stopped();
        this.stopping.abort();
      }, this.options.lingerMs);
      this.linger.unref();
    }
    return this.seen;
  }

  /** Answers whoever waits now, with nothing new. */
  release(): void {
    for (const wake of this.waiting) wake();
  }

  private get seen(): string {
    return `${this.id}:${this.count}`;
  }

  private async follow(): Promise<void> {
    const { signal } = this.stopping;
    try {
      for await (const _ of this.options.follow(signal)) this.tell();
    } catch {
      // The devices are away; health says so if they stay away.
    }
    if (signal.aborted) return;
    await Bun.sleep(this.options.retryMs);
    // What came while nobody followed is news too.
    this.tell();
    return this.follow();
  }

  private tell(): void {
    this.count += 1;
    this.release();
  }
}
