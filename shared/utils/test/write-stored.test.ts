import { describe, expect, it } from "bun:test";
import { writeStored, type StoredValues } from "../src/write-stored";

interface Alert {
  status: string;
}

/** A store of one value that another process can change before a write. */
function store(
  initial: Alert | null,
  beforeWrite: Array<Alert | null> = [],
): StoredValues<Alert> & { value: Alert | null } {
  const held = {
    value: initial,
    get: async (): Promise<Alert | null> => held.value,
    compareAndSet: async (
      _key: string,
      expected: Alert,
      value: Alert,
    ): Promise<boolean> => {
      const other = beforeWrite.shift();
      if (other !== undefined) held.value = other;
      if (held.value?.status !== expected.status) return false;
      held.value = value;
      return true;
    },
  };
  return held;
}

const deliver = (alert: Alert): Alert | undefined =>
  alert.status === "pending" ? { status: "delivered" } : undefined;

describe("writeStored", () => {
  it("writes the change over the value it read", async () => {
    const alerts = store({ status: "pending" });
    expect(await writeStored(alerts, "a", deliver)).toEqual({
      outcome: "written",
      value: { status: "delivered" },
    });
    expect(alerts.value).toEqual({ status: "delivered" });
  });

  it("makes the change again on what another writer left", async () => {
    const alerts = store({ status: "pending" }, [{ status: "resolved" }]);
    expect(await writeStored(alerts, "a", deliver)).toEqual({
      outcome: "dropped",
      value: { status: "resolved" },
    });
    expect(alerts.value).toEqual({ status: "resolved" });
  });

  it("says when nothing is stored, or when it went meanwhile", async () => {
    expect(await writeStored(store(null), "a", deliver)).toEqual({
      outcome: "gone",
    });
    expect(
      await writeStored(store({ status: "pending" }, [null]), "a", deliver),
    ).toEqual({ outcome: "gone" });
  });

  it("gives up when the value keeps changing", async () => {
    const changes = Array.from({ length: 9 }, (_, index) => ({
      status: `other-${index}`,
    }));
    await expect(
      writeStored(store({ status: "pending" }, changes), "a", () => ({
        status: "mine",
      })),
    ).rejects.toThrow("kept changing");
  });
});
