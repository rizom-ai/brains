import type {
  AccountSettingsBackend,
  AccountSettingsStorageIdentity,
  StoredAccountSettings,
} from "@brains/plugins";

/** Account settings kept in memory. */
export class MemoryAccountSettings implements AccountSettingsBackend {
  readonly records: Map<string, StoredAccountSettings> = new Map();

  private key(identity: AccountSettingsStorageIdentity): string {
    return JSON.stringify([
      identity.packageName,
      identity.definitionId,
      identity.actorId,
    ]);
  }

  async read(
    identity: AccountSettingsStorageIdentity,
  ): Promise<StoredAccountSettings | null> {
    return this.records.get(this.key(identity)) ?? null;
  }

  async list(): Promise<never[]> {
    return [];
  }

  async write(
    identity: AccountSettingsStorageIdentity,
    values: StoredAccountSettings["values"],
  ): Promise<StoredAccountSettings> {
    const stored = {
      values,
      revision: (this.records.get(this.key(identity))?.revision ?? 0) + 1,
    };
    this.records.set(this.key(identity), stored);
    return stored;
  }

  async delete(identity: AccountSettingsStorageIdentity): Promise<boolean> {
    return this.records.delete(this.key(identity));
  }

  async deleteActor(): Promise<number> {
    return 0;
  }
}
