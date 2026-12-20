import { describe, expect, it } from "bun:test";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { RuntimeStateService } from "@brains/runtime-state";
import { migrateRuntimeState } from "@brains/runtime-state/migrate";
import { z } from "@brains/utils/zod";
import { createSealing } from "../src/internal/sealing";
import { ownerSettingsFor } from "../src/internal/owner-setting";

describe("owner settings", () => {
  it("keeps only sealed state, rejects stale writers across connections, and preserves disconnects across restarts", async () => {
    const dir = await mkdtemp(join(tmpdir(), "owner-settings-"));
    const url = `file:${join(dir, "runtime.db")}`;
    const services: RuntimeStateService[] = [];
    function open(): RuntimeStateService {
      const service = RuntimeStateService.createFresh({ url });
      services.push(service);
      return service;
    }
    try {
      await migrateRuntimeState({ url });
      const db = open();
      const schema = z.strictObject({ token: z.string().min(1) });
      const key = createSealing("k".repeat(32));
      const id = "chat.discord";
      expect(
        ownerSettingsFor(db, createSealing(undefined))(id, schema),
      ).toBeUndefined();
      const setting = ownerSettingsFor(db, key)(id, schema);
      const other = ownerSettingsFor(open(), key)(id, schema);
      if (!setting || !other) throw new Error("missing setting");
      const value = { token: "synthetic-credential" };
      const writes = await Promise.all([
        setting.replace(0, "ada", value),
        other.replace(0, "lee", value),
      ]);
      expect(writes.filter(Boolean)).toHaveLength(1);
      expect((await setting.read()).value).toEqual(value);
      const raw = db.scoped({
        namespace: "owner.settings",
        schema: z.unknown(),
      });
      const row = await raw.get(id);
      expect(JSON.stringify(row)).not.toContain(value.token);
      const wrong = ownerSettingsFor(db, createSealing("w".repeat(32)))(
        id,
        schema,
      );
      if (!wrong) throw new Error("missing setting");
      await expect(wrong.read()).rejects.toThrow();
      await expect(wrong.replace(1, "lee", null)).rejects.toThrow();
      await expect(setting.replace(1, "lee", { token: "" })).rejects.toThrow();
      expect(await setting.replace(1, "lee", null)).toMatchObject({
        revision: 2,
        value: null,
      });
      expect(await other.replace(1, "ada", value)).toBeNull();
      for (const s of services.splice(0)) s.close();
      const restored = await ownerSettingsFor(open(), key)(id, schema)?.read();
      expect(restored?.value).toBeNull();
      expect(restored?.history.map((item) => item.action)).toEqual([
        "disconnect",
        "create",
      ]);
      expect(restored?.history[0]?.actor).toBe("lee");
    } finally {
      for (const s of services) s.close();
      await rm(dir, { recursive: true, force: true });
    }
  });
});
