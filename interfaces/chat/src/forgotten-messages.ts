import type { ClassRuntimeState } from "@brains/sdk/internal/interface-runtime";
import { z } from "@brains/utils/zod";

/** Longer than a message waits for a turn, over a restart too. */
const KEEP_MS = 24 * 60 * 60_000;

interface Rows {
  get(key: string): Promise<{ at: number } | null>;
  set(key: string, value: { at: number }): Promise<void>;
  delete(key: string): Promise<unknown>;
  list(): Promise<readonly { key: string; value: { at: number } }[]>;
}

/**
 * Messages the brain was told to forget. One may still wait behind a running
 * turn then, and would be stored and answered after all once that is over.
 */
export class ForgottenMessages {
  private readonly rows: Rows;
  private readonly now: () => number;

  constructor(rows: Rows, now: () => number = Date.now) {
    this.rows = rows;
    this.now = now;
  }

  async add(messageIds: readonly string[]): Promise<void> {
    const at = this.now();
    for (const id of messageIds) await this.rows.set(id, { at });
    for (const { key, value } of await this.rows.list())
      if (at - value.at > KEEP_MS) await this.rows.delete(key);
  }

  async has(messageId: string): Promise<boolean> {
    return (await this.rows.get(messageId)) !== null;
  }
}

export function openForgottenMessages(
  runtimeState: Pick<ClassRuntimeState, "scoped">,
): ForgottenMessages {
  return new ForgottenMessages(
    runtimeState.scoped({
      namespace: "chat.forgotten-messages",
      schema: z.object({ at: z.number() }),
    }),
  );
}
