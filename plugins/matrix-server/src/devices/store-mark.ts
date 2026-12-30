import { z } from "@brains/utils/zod";
import type { AccountData } from "./secret-storage";
import type { DeviceDatabase } from "./store/device-database";
import { storeMarkMachine, type StoreMarkState } from "./store-mark-machine";

/** Where the account remembers the mark of the store in use. */
const MARK_TYPE = "ai.rizom.brain_device";
const markSchema = z.object({ device_id: z.string(), mark: z.string() });

/** How often the store and the account agree on a new mark. */
const MARK_ROUND_MS = 60 * 60_000;

/** The marks a store knows, and how far it is with the last of them. */
type StoredMark = { mark: string | undefined; before: string | undefined } & (
  | { state: "unmarked" | "agreed" }
  /** The mark the account was sent, and may have. */
  | { state: "offered"; next: string }
);

/**
 * Tells the store in use from an earlier copy of it put back, which would
 * use one-time keys and the places of messages a second time. The store and
 * the account agree on a mark each time the store is opened and every hour
 * it is in use; a copy from before the last one no longer matches.
 */
export class StoreMark {
  private readonly database: DeviceDatabase;
  private readonly accountData: AccountData;
  private readonly deviceId: string;
  private renewedAt = 0;

  constructor(
    database: DeviceDatabase,
    accountData: AccountData,
    deviceId: string,
  ) {
    this.database = database;
    this.accountData = accountData;
    this.deviceId = deviceId;
  }

  /**
   * What the account says of the store as it is found. Only a mark of this
   * very device that the store cannot have missed makes it outdated.
   */
  async compare(): Promise<StoreMarkState> {
    const stored = this.stored();
    const { state, mark, before } = stored;
    const next = state === "offered" ? stored.next : undefined;
    const account = markSchema.safeParse(
      await this.accountData.get(MARK_TYPE),
    ).data;
    if (account?.device_id !== this.deviceId) {
      // A new device: the account still has the mark of the one before.
      return mark === undefined ? state : storeMarkMachine.take(state, "doubt");
    }
    // One that was sent before the last may reach the account after it.
    if ([mark, next, before].includes(account.mark)) return state;
    return (
      storeMarkMachine.next(state, "outdate") ??
      storeMarkMachine.take(state, "doubt")
    );
  }

  get isDue(): boolean {
    return Date.now() - this.renewedAt > MARK_ROUND_MS;
  }

  /**
   * The store writes the next mark down before the account gets it, so a
   * store that stopped in between is still known.
   */
  async renew(): Promise<void> {
    await this.settle();
    storeMarkMachine.take(this.stored().state, "offer");
    await this.database.write({ next_mark: crypto.randomUUID() });
    await this.settle();
    this.renewedAt = Date.now();
  }

  /**
   * Have the account take the mark on offer. It may have it already, with
   * its answer lost: the same one is sent again, never another over it.
   */
  private async settle(): Promise<void> {
    const stored = this.stored();
    if (stored.state !== "offered") return;
    const { state, mark, next } = stored;
    await this.accountData.set(MARK_TYPE, {
      device_id: this.deviceId,
      mark: next,
    });
    storeMarkMachine.take(state, "agree");
    await this.database.write({
      mark: next,
      mark_before: mark,
      next_mark: undefined,
    });
  }

  private stored(): StoredMark {
    const mark = this.database.read("mark");
    const before = this.database.read("mark_before");
    const next = this.database.read("next_mark");
    if (next !== undefined) return { state: "offered", mark, before, next };
    return {
      state: mark === undefined ? "unmarked" : "agreed",
      mark,
      before,
    };
  }
}
