/**
 * What is under way, by key and counted: with two at once under one key, it
 * is over when both are.
 */
export class RunningCount {
  private readonly counts = new Map<string, number>();

  has(key: string): boolean {
    return this.counts.has(key);
  }

  /** Counts one more; the function it returns takes that one off again. */
  begin(key: string): () => void {
    this.counts.set(key, (this.counts.get(key) ?? 0) + 1);
    return (): void => {
      const left = (this.counts.get(key) ?? 0) - 1;
      if (left > 0) this.counts.set(key, left);
      else this.counts.delete(key);
    };
  }

  clear(): void {
    this.counts.clear();
  }
}
