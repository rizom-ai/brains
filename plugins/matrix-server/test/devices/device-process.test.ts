import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import { mkdtemp, readdir, rm, stat } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  connectDevices,
  type DeviceProcess,
} from "../../src/devices/device-client";
import { startDeviceProcess } from "../../src/devices/device-process";
import type { RoomUpdate } from "../../src/devices/protocol";
import { FakeHomeserver } from "./fake-homeserver";
import { newDevice, until } from "./people";

const ADA = "@ada:test";
const BOB = "@bob:test";

let homeserver: FakeHomeserver;
let directory: string;
let stops: (() => Promise<void>)[];
let fatal: unknown[];

beforeEach(async () => {
  homeserver = new FakeHomeserver();
  directory = await mkdtemp(join(tmpdir(), "device-process-"));
  stops = [];
  fatal = [];
});

afterEach(async () => {
  await Promise.all(stops.map((stop) => stop()));
  await homeserver.stop();
  await rm(directory, { recursive: true, force: true });
});

const stores = (): string => join(directory, "stores");

async function start(
  name = "devices",
): Promise<{ devices: DeviceProcess; stop: () => Promise<void> }> {
  const socketPath = join(directory, "run", `${name}.sock`);
  const server = await startDeviceProcess({
    socketPath,
    directory: stores(),
    logger: { info: (): void => undefined, warn: (): void => undefined },
    onFatal: (error): void => void fatal.push(error),
  });
  stops.push(() => server.stop());
  return { devices: connectDevices(socketPath), stop: () => server.stop() };
}

const text = (body: string): Record<string, unknown> => ({
  msgtype: "m.text",
  body,
});

describe("the process with people's devices", () => {
  it("runs the devices it is asked for, on a private socket", async () => {
    const { devices } = await start();
    const socket = join(directory, "run", "devices.sock");
    expect((await stat(socket)).mode & 0o777).toBe(0o600);
    expect(await devices.status()).toEqual([]);

    const ada = newDevice(homeserver, ADA);
    expect(await devices.open(ada)).toBe("running");
    expect(await devices.open(ada)).toBe("running");
    await until(async () => (await devices.status())[0]?.inSync);
    expect(await devices.status()).toEqual([
      { matrixUserId: ADA, deviceId: ada.deviceId, inSync: true },
    ]);
  });

  it("opens many at once", async () => {
    const { devices } = await start();
    const people = Array.from({ length: 10 }, (_, index) =>
      newDevice(homeserver, `@person${index}:test`),
    );
    const opened = await Promise.all(people.map((who) => devices.open(who)));
    expect(new Set(opened)).toEqual(new Set(["running"]));
    expect(await devices.status()).toHaveLength(10);
  });

  it("sends, reads in pages and follows a room as a person", async () => {
    const { devices } = await start();
    await devices.open(newDevice(homeserver, ADA));
    await devices.open(newDevice(homeserver, BOB));
    const roomId = homeserver.createRoom([ADA, BOB]);
    const updates: RoomUpdate[] = [];
    const watching = new AbortController();
    const watched = (async (): Promise<void> => {
      const room = { matrixUserId: BOB, roomId };
      for await (const update of devices.watch(room, watching.signal)) {
        updates.push(update);
      }
    })().catch(() => undefined);
    await until(async () =>
      (await devices.status()).every(({ inSync }) => inSync),
    );

    for (const body of ["one", "two", "three"]) {
      await devices.send({
        matrixUserId: ADA,
        roomId,
        transactionId: body,
        type: "m.room.message",
        content: text(body),
      });
    }
    await until(
      () => updates.filter(({ type }) => type === "message").length === 3,
    );
    expect(updates.filter(({ type }) => type === "message")).toHaveLength(3);
    watching.abort();
    await watched;

    const read = { matrixUserId: BOB, roomId, limit: 2 };
    const newest = await devices.read(read);
    expect(newest.messages.map(({ content }) => content?.["body"])).toEqual([
      "three",
      "two",
    ]);
    const older = await devices.read({ ...read, before: newest.before });
    expect(older.messages[0]).toMatchObject({
      sender: ADA,
      type: "m.room.message",
      content: { body: "one" },
    });
  });

  it("says why a call did not work, and stays up", async () => {
    const { devices } = await start();
    await devices
      .read({ matrixUserId: ADA, roomId: "!room:test", limit: 1 })
      .then(
        () => expect.unreachable(),
        (error: unknown) => expect(String(error)).toContain("does not run"),
      );
    expect(await devices.status()).toEqual([]);
    expect(fatal).toEqual([]);
  });

  it("hands the stores to the next process without losing anything", async () => {
    const before = await start("before");
    const ada = newDevice(homeserver, ADA);
    await before.devices.open(ada);
    await before.devices.open(newDevice(homeserver, BOB));
    const roomId = homeserver.createRoom([ADA, BOB]);

    const after = await start("after");
    expect(await after.devices.open(ada)).toBe("busy");
    await before.devices.send({
      matrixUserId: BOB,
      roomId,
      transactionId: "t",
      type: "m.room.message",
      content: text("just before"),
    });
    await before.stop();

    expect(await after.devices.open(ada)).toBe("running");
    const page = await until(async () => {
      const read = { matrixUserId: ADA, roomId, limit: 10 };
      const { messages } = await after.devices.read(read);
      return messages[0]?.content && messages;
    });
    expect(page && page[0]?.content).toMatchObject({ body: "just before" });
  });

  it("keeps the store of a device it closes, and deletes one it removes", async () => {
    const { devices } = await start();
    const ada = newDevice(homeserver, ADA);
    await devices.open(ada);
    await devices.close(ADA);
    expect(await devices.status()).toEqual([]);
    expect(await readdir(stores())).not.toEqual([]);
    expect(await devices.open(ada)).toBe("running");

    await devices.remove(ADA);
    expect(await devices.status()).toEqual([]);
    expect(await readdir(stores())).toEqual([]);
  });

  it("gives a person's store to the new device that replaces the old", async () => {
    const { devices } = await start();
    const old = newDevice(homeserver, ADA);
    await devices.open(old);
    homeserver.signOut(old.accessToken);
    await until(async () => (await devices.status()).length === 0);
    expect(await devices.open(old)).toBe("signed-out");

    const renewed = newDevice(homeserver, ADA, old.recoveryKey);
    expect(await devices.open(renewed)).toBe("running");
    expect(homeserver.isCrossSigned(ADA, renewed.deviceId)).toBe(true);
    expect(await readdir(stores())).toHaveLength(3);
  });
});
