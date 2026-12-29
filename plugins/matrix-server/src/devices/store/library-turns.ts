import { SerialQueue } from "@brains/utils/serial-queue";

/**
 * The stores of one process take turns at the crypto library, one unit at a
 * time. Whose data the library was at work on when it crashed, or when the
 * process was killed, is then never in doubt.
 */
export class LibraryTurns {
  private readonly turns = new SerialQueue();
  private crash: Error | undefined;

  run<T>(turn: () => Promise<T>): Promise<T> {
    return this.turns.run(() => {
      // The memory every store shares cannot be trusted any more.
      if (this.crash) throw this.crash;
      return turn();
    });
  }

  /** The library crashed or never answered: no one gets another turn. */
  end(crash: Error): void {
    this.crash ??= crash;
  }
}
