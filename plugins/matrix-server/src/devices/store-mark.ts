import { z } from "@brains/utils/zod";
import type { AccountData } from "./secret-storage";
import type { DeviceDatabase } from "./store/device-database";

/** Where the account remembers the mark of the store in use. */
const MARK_TYPE = "ai.rizom.brain_device";
const markSchema = z.object({ device_id: z.string(), mark: z.string() });

/** How often the store and the account agree on a new mark. */
const MARK_ROUND_MS = 60 * 60_000;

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

  async matches(): Promise<boolean> {
    const mark = this.database.read("mark");
    const next = this.database.read("next_mark");
    const account = markSchema.safeParse(
      await this.accountData.get(MARK_TYPE),
    ).data;
    // A new device: the account still has the mark of the one before.
    if (account?.device_id !== this.deviceId) return mark === undefined;
    return account.mark === mark || account.mark === next;
  }

  get isDue(): boolean {
    return Date.now() - this.renewedAt > MARK_ROUND_MS;
  }

  /**
   * The store writes the next mark down before the account gets it, so a
   * store that stopped in between is still known.
   */
  async renew(): Promise<void> {
    const mark = crypto.randomUUID();
    await this.database.write({ next_mark: mark });
    await this.accountData.set(MARK_TYPE, { device_id: this.deviceId, mark });
    await this.database.write({ mark, next_mark: undefined });
    this.renewedAt = Date.now();
  }
}
