/** How long after Obsidian finished deleting a file its event may still come. */
const SETTLE_MS = 2_000;

/**
 * Which deletes the person made in Obsidian. Obsidian tells of a file that
 * left the vault the same way whoever removed it: its own delete command, a
 * git branch switch, another sync tool. Only its own deleting is asked of
 * the vault first, so a delete event that follows such an ask is the
 * person's, and any other file is one that went missing some other way.
 */
export class PersonDeletes {
  private readonly now: () => number;
  /** Per path: how many asks still run, and until when a finished one counts. */
  private readonly asks = new Map<string, { running: number; until: number }>();

  constructor(now: () => number = Date.now) {
    this.now = now;
  }

  /**
   * Obsidian was asked to delete a file or a folder. Call what comes back
   * once it finished, whether or not it worked.
   */
  asked(path: string): () => void {
    const ask = this.asks.get(path) ?? { running: 0, until: 0 };
    ask.running += 1;
    this.asks.set(path, ask);
    return (): void => {
      ask.running -= 1;
      ask.until = this.now() + SETTLE_MS;
    };
  }

  /** Whether a file left the vault because Obsidian was asked to delete it. */
  covers(path: string): boolean {
    const now = this.now();
    for (const [asked, ask] of this.asks) {
      if (ask.running === 0 && ask.until < now) this.asks.delete(asked);
    }
    return [...this.asks.keys()].some(
      (asked) => path === asked || path.startsWith(`${asked}/`),
    );
  }
}
