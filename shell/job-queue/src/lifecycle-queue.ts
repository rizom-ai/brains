import { deferred, type Deferred } from "@brains/utils/deferred";

interface LifecycleRequest<Kind extends string> {
  readonly kind: Kind;
  readonly run: () => Promise<void>;
  readonly settled: Deferred;
}

/**
 * Start and stop requests, run one at a time in the order they came. A
 * request like the last one still outstanding joins it.
 */
export class LifecycleQueue<Kind extends string> {
  private active: LifecycleRequest<Kind> | null = null;
  private readonly waiting: LifecycleRequest<Kind>[] = [];

  public request(kind: Kind, run: () => Promise<void>): Promise<void> {
    const last = this.waiting.at(-1) ?? this.active;
    if (last?.kind === kind) return last.settled.promise;

    const request = { kind, run, settled: deferred() };
    this.waiting.push(request);
    this.runNext();
    return request.settled.promise;
  }

  /** Whether a request of this kind is still to run after the active one. */
  public awaits(kind: Kind): boolean {
    return this.waiting.some((request) => request.kind === kind);
  }

  private runNext(): void {
    if (this.active) return;
    const request = this.waiting.shift();
    if (!request) return;
    this.active = request;
    void request.run().then(
      () => this.finish(() => request.settled.resolve()),
      (error: unknown) => this.finish(() => request.settled.reject(error)),
    );
  }

  private finish(settle: () => void): void {
    this.active = null;
    settle();
    queueMicrotask(() => this.runNext());
  }
}
