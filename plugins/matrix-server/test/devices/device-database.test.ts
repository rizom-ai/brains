import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import { mkdtemp, readdir, rm, stat } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import {
  DeviceDatabase,
  DeviceProcessError,
  StoreBusyError,
  StoreDamagedError,
  type DeviceDatabaseOptions,
} from "../../src/devices/store/device-database";
import { LibraryTurns } from "../../src/devices/store/library-turns";
import {
  StoreFactory,
  type StoreDatabase,
  type StoreRequest,
  StoreKeyRange,
} from "../../src/devices/store/indexed-db";

let directory: string;
let opened: DeviceDatabase[];

beforeEach(async () => {
  directory = await mkdtemp(join(tmpdir(), "device-store-"));
  opened = [];
});

afterEach(async () => {
  await Promise.all(opened.map((device) => device.close()));
  await rm(directory, { recursive: true, force: true });
});

const path = (): string => join(directory, "people", "ada.sqlite");

function open(options: Partial<DeviceDatabaseOptions> = {}): DeviceDatabase {
  const device = new DeviceDatabase({ path: path(), ...options });
  opened.push(device);
  return device;
}

function settled(request: StoreRequest): Promise<unknown> {
  return new Promise((resolve, reject) => {
    request.onsuccess = (): void => resolve(request.result);
    request.onerror = (): void => reject(request.error);
  });
}

/** Open one of the library's databases with the stores this test uses. */
async function library(device: DeviceDatabase): Promise<StoreDatabase> {
  const factory = new StoreFactory();
  factory.attach("ada", device);
  const request = factory.open("ada::crypto", 2);
  request.onupgradeneeded = (): void => {
    const database = request.result;
    if (!isDatabase(database)) throw new Error("No database to upgrade");
    database.createObjectStore("sessions");
    database
      .createObjectStore("rooms")
      .createIndex("by_age", ["room", "age"], { unique: false });
  };
  const database = await device.unit(() => settled(request));
  if (!isDatabase(database)) throw new Error("No database");
  return database;
}

function isDatabase(value: unknown): value is StoreDatabase {
  return typeof value === "object" && value !== null && "device" in value;
}

describe("a device's database", () => {
  it("is private to the brain's user", async () => {
    const device = open();
    await device.write({ position: "s1" });

    const folder = join(directory, "people");
    expect((await stat(folder)).mode & 0o777).toBe(0o700);
    const files = await readdir(folder);
    expect(files.sort()).toEqual([
      "ada.sqlite",
      "ada.sqlite-at-work",
      "ada.sqlite-wal",
    ]);
    for (const file of files) {
      expect((await stat(join(folder, file))).mode & 0o777).toBe(0o600);
    }
  });

  it("is open in one place at a time", async () => {
    const first = open();
    await first.write({ position: "s1" });
    expect(() => open()).toThrow(StoreBusyError);

    await first.close();
    expect(open().read("position")).toBe("s1");
  });

  it("says when the file is no store any more", async () => {
    const first = open();
    await first.write({ position: "s1" });
    await first.close();
    await Bun.write(
      path(),
      "not a database, though it is long enough".repeat(9),
    );

    expect(() => open()).toThrow(StoreDamagedError);
  });

  it("writes nothing more once a write failed", async () => {
    const device = open();
    await device.write({ position: "s1" });
    device.run("PRAGMA max_page_count = 1");

    const full = device.write({ position: "x".repeat(100_000) });
    await full.then(
      () => expect.unreachable(),
      () => undefined,
    );
    device.run("PRAGMA max_page_count = 1000000");
    expect(device.failure).toBeDefined();
    await device.write({ position: "s2" }).then(
      () => expect.unreachable(),
      () => undefined,
    );

    await device.close();
    expect(open().read("position")).toBe("s1");
  });

  it("knows, once it is open again, that the crypto library ended the process", async () => {
    const crashed = open();
    expect(crashed.interrupted).toBe(false);
    await crashed.unit(() => undefined);
    await crashed
      .unit(() => {
        crashed.run("INSERT INTO app VALUES ('position', 'half')");
        throw new WebAssembly.RuntimeError("unreachable");
      })
      .then(
        () => expect.unreachable(),
        (error: unknown) => expect(error).toBeInstanceOf(DeviceProcessError),
      );
    await crashed.close();

    const after = open();
    expect(after.interrupted).toBe(true);
    expect(after.read("position")).toBeUndefined();
    await after.close();
    expect(open().interrupted).toBe(false);
  });

  it("does not blame the person's data for a disk that is full", async () => {
    const device = open();
    device.run("PRAGMA max_page_count = 1");
    await device.write({ position: "x".repeat(100_000) }).then(
      () => expect.unreachable(),
      () => undefined,
    );
    await device.close();
    expect(open().interrupted).toBe(false);
  });

  it("lets no other store work on once the crypto library crashed", async () => {
    const turns = new LibraryTurns();
    const ada = open({ turns });
    const bob = open({ turns, path: join(directory, "bob.sqlite") });
    const crash = ada.unit(() => {
      throw new WebAssembly.RuntimeError("unreachable");
    });
    const next = bob.write({ position: "s1" });
    for (const unit of [crash, next]) {
      await unit.then(
        () => expect.unreachable(),
        (error: unknown) => expect(error).toBeInstanceOf(DeviceProcessError),
      );
    }
    await bob.close();
    const reopened = open({ path: join(directory, "bob.sqlite") });
    expect(reopened.interrupted).toBe(false);
  });

  it("stops when a unit never ends", async () => {
    const device = open({ unitLimitMs: 20 });
    await device
      .unit(async () => {
        device.run("INSERT INTO app VALUES ('position', 'half')");
        await new Promise(() => undefined);
      })
      .then(
        () => expect.unreachable(),
        (error: unknown) => expect(String(error)).toContain("in time"),
      );

    await device.close();
    expect(open().read("position")).toBeUndefined();
  });

  it("lets running work end before it closes, and refuses more", async () => {
    const device = open();
    const order: string[] = [];
    const work = device.unit(async () => {
      await new Promise((resolve) => setTimeout(resolve, 20));
      order.push("worked");
    });
    const close = device.close().then(() => order.push("closed"));
    await device.write({ position: "late" }).then(
      () => expect.unreachable(),
      () => undefined,
    );
    await Promise.all([work, close]);

    expect(order).toEqual(["worked", "closed"]);
  });
});

describe("the crypto library's databases in it", () => {
  it("put several transactions of one unit on disk in one commit", async () => {
    const commits: string[] = [];
    const device = open({
      onCommit: (moment): void => void commits.push(moment),
    });
    const database = await library(device);
    commits.length = 0;

    await device.unit(async () => {
      for (const key of ["a", "b"]) {
        const store = database
          .transaction("sessions", "readwrite")
          .objectStore("sessions");
        await settled(store.put({ key }, key));
        expect(commits).toEqual([]);
      }
    });

    expect(commits).toEqual(["before", "after"]);
  });

  it("survive being closed and opened again, with their version and indexes", async () => {
    const first = open();
    const before = await library(first);
    await first.unit(async () => {
      const rooms = before
        .transaction(["rooms"], "readwrite")
        .objectStore("rooms");
      await Promise.all(
        [3, 1, 2].map((age) =>
          settled(rooms.put({ room: "r", age, data: `${age}` }, `k${age}`)),
        ),
      );
    });
    await first.close();

    const second = open();
    const after = await library(second);
    expect(after.version).toBe(2);
    const read = await second.unit(() =>
      settled(
        after
          .transaction("rooms")
          .objectStore("rooms")
          .index("by_age")
          .getAll(StoreKeyRange.bound(["r", 2], ["r", 9])),
      ),
    );
    expect(read).toEqual([
      { room: "r", age: 2, data: "2" },
      { room: "r", age: 3, data: "3" },
    ]);
  });

  it("walk with a cursor that deletes as it goes", async () => {
    const device = open();
    const database = await library(device);
    await device.unit(async () => {
      const store = database
        .transaction("sessions", "readwrite")
        .objectStore("sessions");
      for (const key of ["a", "b", "c"]) await settled(store.put(key, key));
    });

    const seen: unknown[] = [];
    await device.unit(
      () =>
        new Promise<void>((resolve) => {
          const transaction = database.transaction("sessions", "readwrite");
          transaction.oncomplete = (): void => resolve();
          const request = transaction.objectStore("sessions").openCursor();
          request.onsuccess = (): void => {
            const cursor = request.result;
            if (typeof cursor !== "object" || cursor === null) return;
            if (!("key" in cursor) || !isCursor(cursor)) return;
            seen.push(cursor.key);
            if (cursor.key !== "b") cursor.delete();
            cursor.continue();
          };
        }),
    );
    expect(seen).toEqual(["a", "b", "c"]);

    const left = await device.unit(() =>
      settled(
        database.transaction("sessions").objectStore("sessions").getAllKeys(),
      ),
    );
    expect(left).toEqual(["b"]);
  });

  it("add a record only where there is none", async () => {
    const device = open();
    const database = await library(device);
    const add = (value: string): Promise<unknown> =>
      device.unit(() =>
        settled(
          database
            .transaction("sessions", "readwrite")
            .objectStore("sessions")
            .add(value, "a"),
        ),
      );
    await add("first");
    await add("second").then(
      () => expect.unreachable(),
      (error: unknown) => expect(String(error)).toContain("exists"),
    );
    const kept = await device.unit(() =>
      settled(
        database.transaction("sessions").objectStore("sessions").get("a"),
      ),
    );
    expect(kept).toBe("first");
    expect(device.failure).toBeUndefined();
  });

  it("take back a transaction that is aborted, and only that one", async () => {
    const device = open();
    const database = await library(device);
    await device.unit(async () => {
      const kept = database
        .transaction("sessions", "readwrite")
        .objectStore("sessions");
      await settled(kept.put(1, "kept"));
      const transaction = database.transaction("sessions", "readwrite");
      await settled(transaction.objectStore("sessions").put(2, "dropped"));
      await new Promise<void>((resolve) => {
        transaction.onabort = (): void => resolve();
        transaction.abort();
      });
    });

    const keys = await device.unit(() =>
      settled(
        database.transaction("sessions").objectStore("sessions").getAllKeys(),
      ),
    );
    expect(keys).toEqual(["kept"]);
  });
});

function isCursor(
  value: object,
): value is { key: unknown; delete(): void; continue(): void } {
  return "continue" in value;
}

it("the crypto library asks the browser for nothing it did not before", async () => {
  // It can take what a store lacks for the end of the data, without a word.
  // When an upgrade changes this list, look at what is new in it, extend
  // indexed-db.ts if the store has to give it, and run the full crash sweep.
  const glue = await Bun.file(
    fileURLToPath(
      new URL(
        "./pkg/matrix_sdk_crypto_wasm_bg.js",
        import.meta.resolve("@matrix-org/matrix-sdk-crypto-wasm"),
      ),
    ),
  ).text();
  const imports = [
    ...glue.matchAll(/^export function __wbg_(\w+?)_[0-9a-f]{16}\(/gm),
  ].map(([, name]) => name);
  expect([...new Set(imports)].sort()).toMatchSnapshot();
});
