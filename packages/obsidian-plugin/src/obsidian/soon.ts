/** The timers a wait runs on: the window's in Obsidian. */
export interface Timers {
  set(run: () => void, ms: number): number;
  clear(id: number): void;
}

/**
 * Something done a moment after the last of a run of asks, once: a folder
 * deleted or a few notes renamed make one sync, not one each.
 */
export class Soon {
  private readonly run: () => void;
  private readonly ms: number;
  private readonly timers: Timers;
  private timer: number | undefined;

  constructor(run: () => void, ms: number, timers: Timers) {
    this.run = run;
    this.ms = ms;
    this.timers = timers;
  }

  ask(): void {
    this.stop();
    this.timer = this.timers.set(() => {
      this.timer = undefined;
      this.run();
    }, this.ms);
  }

  stop(): void {
    if (this.timer !== undefined) this.timers.clear(this.timer);
    this.timer = undefined;
  }
}
