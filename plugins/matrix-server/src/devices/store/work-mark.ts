import { closeSync, fchmodSync, openSync, readSync, writeSync } from "node:fs";

const AT_WORK = 1;
const AT_REST = 0;

export const WORK_MARK_SUFFIX = "-at-work";

/**
 * One byte beside a store that says whether the crypto library is at work on
 * it. A process that is killed leaves it as it was, so the next one knows.
 * It need not outlive the machine, and costs no wait for the disk.
 */
export class WorkMark {
  /** Whether the process before this one ended while at work on the store. */
  readonly interrupted: boolean;
  private readonly file: number;

  /** Open it once the store is this process's own. */
  constructor(storePath: string) {
    // Not "a+": that writes at the end, whatever the position.
    closeSync(openSync(`${storePath}${WORK_MARK_SUFFIX}`, "a", 0o600));
    this.file = openSync(`${storePath}${WORK_MARK_SUFFIX}`, "r+");
    fchmodSync(this.file, 0o600);
    const byte = new Uint8Array(1);
    readSync(this.file, byte, 0, 1, 0);
    this.interrupted = byte[0] === AT_WORK;
    this.rest();
  }

  work(): void {
    writeSync(this.file, Uint8Array.of(AT_WORK), 0, 1, 0);
  }

  rest(): void {
    writeSync(this.file, Uint8Array.of(AT_REST), 0, 1, 0);
  }

  close(): void {
    closeSync(this.file);
  }
}
