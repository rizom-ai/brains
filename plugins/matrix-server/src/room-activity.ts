import type {
  RoomActivityInput,
  RoomActivityState,
  RoomActivityView,
} from "@brains/contracts";

interface Signal extends RoomActivityState {
  room: string;
  id: string;
  at: number;
}

/** One process, no disk or federation. Silence expires even after a crash. */
export class RoomActivity {
  private readonly signals = new Map<string, Signal>();
  private readonly now: () => number;
  private sweeping = false;
  constructor(now: () => number = Date.now) {
    this.now = now;
  }

  update(
    room: string,
    id: string,
    { tab, ...state }: NonNullable<RoomActivityInput["update"]>,
  ): void {
    const key = JSON.stringify([room, id, tab]);
    this.signals.delete(key);
    if (!state.status && !state.typing && !state.read) return;
    if (this.signals.size >= 4096) {
      const oldest = this.signals.keys().next().value;
      if (oldest !== undefined) this.signals.delete(oldest);
    }
    this.signals.set(key, { room, id, at: this.now(), ...state });
    if (!this.sweeping) this.sweepLater();
  }

  /** Release expired entries even if nobody ever looks at the room again. */
  private sweepLater(): void {
    this.sweeping = true;
    setTimeout(() => {
      const cutoff = this.now() - 20000;
      for (const [key, signal] of this.signals)
        if (signal.at <= cutoff) this.signals.delete(key);
      this.sweeping = false;
      if (this.signals.size) this.sweepLater();
    }, 20000).unref();
  }

  list(room: string, joined: ReadonlySet<string>): RoomActivityView[] {
    const people = new Map<string, RoomActivityView>();
    const now = this.now();
    for (const [key, signal] of this.signals) {
      const age = now - signal.at;
      if (age >= 20000) {
        this.signals.delete(key);
        continue;
      }
      if (signal.room !== room || !joined.has(signal.id)) continue;
      const entry = people.get(signal.id) ?? { id: signal.id };
      if (signal.status && entry.status !== "active")
        entry.status = signal.status;
      if (signal.typing && age < 7000) entry.typing = true;
      if (signal.read) entry.read = signal.read;
      if (entry.status || entry.typing || entry.read)
        people.set(entry.id, entry);
    }
    return [...people.values()];
  }
}
