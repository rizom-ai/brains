import { describe, expect, it } from "bun:test";
import { z } from "@brains/utils/zod";
import type { Sealer } from "@brains/plugins";
import { createSealing } from "@brains/plugins/internal/sealing";
import { sealedFields } from "../src/sealed-state";

function createSealer(secret: string): Sealer {
  const sealer = createSealing(secret).forPurpose("matrix-server held keys");
  if (!sealer) throw new Error("expected a sealer");
  return sealer;
}

const SECRET = "a deployment secret of at least thirty-two chars";

const heldSchema = z.object({
  keys: z.literal("held"),
  recoveryKey: z.string(),
  accessToken: z.string(),
  deviceId: z.string(),
});
type Held = z.output<typeof heldSchema>;
const elsewhereSchema = z.object({ keys: z.literal("elsewhere") });
type Elsewhere = z.output<typeof elsewhereSchema>;

function memoryStore<T>(): {
  rows: Map<string, T>;
  get(key: string): Promise<T | null>;
  set(key: string, value: T): Promise<void>;
  setIfNotExists(key: string, value: T): Promise<boolean>;
  compareAndSet(key: string, expected: T, value: T): Promise<boolean>;
} {
  const rows = new Map<string, T>();
  return {
    rows,
    get: async (key): Promise<T | null> => rows.get(key) ?? null,
    set: async (key, value): Promise<void> => {
      rows.set(key, value);
    },
    setIfNotExists: async (key, value): Promise<boolean> => {
      if (rows.has(key)) return false;
      rows.set(key, value);
      return true;
    },
    compareAndSet: async (key, expected, value): Promise<boolean> => {
      if (!Bun.deepEquals(rows.get(key), expected)) return false;
      rows.set(key, value);
      return true;
    },
  };
}

describe("sealed Matrix state", () => {
  it("stores the named fields encrypted and reads them back", async () => {
    const raw = memoryStore<Held>();
    const store = sealedFields(
      raw,
      createSealer(SECRET),
      ["recoveryKey", "accessToken"],
      heldSchema,
    );
    const value: Held = {
      keys: "held",
      recoveryKey: "EsTc 1234 abcd",
      accessToken: "syt_token",
      deviceId: "BRAIN",
    };

    await store.set("@a:x", value);

    const stored = raw.rows.get("@a:x");
    expect(stored?.recoveryKey).not.toContain("EsTc");
    expect(stored?.accessToken).not.toContain("syt_token");
    expect(stored?.deviceId).toBe("BRAIN");
    expect(await store.get("@a:x")).toEqual(value);
  });

  it("encrypts the same value differently each time", () => {
    const sealer = createSealer(SECRET);
    expect(sealer.seal("same")).not.toBe(sealer.seal("same"));
  });

  it("refuses a value sealed with another secret", () => {
    const sealed = createSealer(SECRET).seal("recovery key");
    expect(() =>
      createSealer("another deployment secret of thirty-two chars").open(
        sealed,
      ),
    ).toThrow();
  });

  it("reads a row stored before encryption once, and saves it back encrypted", async () => {
    const raw = memoryStore<Held>();
    const store = sealedFields(
      raw,
      createSealer(SECRET),
      ["recoveryKey", "accessToken"],
      heldSchema,
    );
    const plain: Held = {
      keys: "held",
      recoveryKey: "EsTc plain",
      accessToken: "syt_plain",
      deviceId: "D",
    };
    raw.rows.set("@a:x", plain);

    expect(await store.get("@a:x")).toEqual(plain);

    const stored = raw.rows.get("@a:x");
    if (!stored) throw new Error("expected the row to be stored");
    const sealer = createSealer(SECRET);
    expect(sealer.isSealed(stored.recoveryKey)).toBe(true);
    expect(sealer.isSealed(stored.accessToken)).toBe(true);
    expect(await store.get("@a:x")).toEqual(plain);
  });

  it("replaces a value only while it is the one it was made from", async () => {
    const raw = memoryStore<Held>();
    const store = sealedFields(
      raw,
      createSealer(SECRET),
      ["recoveryKey", "accessToken"],
      heldSchema,
    );
    const before: Held = {
      keys: "held",
      recoveryKey: "EsTc",
      accessToken: "one",
      deviceId: "D",
    };
    const after = { ...before, accessToken: "two" };
    expect(await store.compareAndSet("@a:x", before, after)).toBe(false);
    await store.set("@a:x", before);

    expect(await store.compareAndSet("@a:x", before, after)).toBe(true);
    expect(await store.compareAndSet("@a:x", before, before)).toBe(false);
    expect(await store.get("@a:x")).toEqual(after);
    expect(raw.rows.get("@a:x")?.accessToken).not.toContain("two");
  });

  it("leaves a value without the fields alone", async () => {
    const raw = memoryStore<Elsewhere>();
    const store = sealedFields(
      raw,
      createSealer(SECRET),
      ["recoveryKey"],
      elsewhereSchema,
    );

    await store.set("@a:x", { keys: "elsewhere" });

    expect(raw.rows.get("@a:x")).toEqual({ keys: "elsewhere" });
    expect(await store.get("@a:x")).toEqual({ keys: "elsewhere" });
  });
});
