import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import { copyFile, mkdtemp, readdir, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  PersonDevice,
  type OpenedDevice,
} from "../../src/devices/person-device";
import type { OpenDevice, RoomUpdate } from "../../src/devices/protocol";
import { StoreBusyError } from "../../src/devices/store/device-database";
import { installIndexedDb } from "../../src/devices/store/indexed-db";
import { FakeHomeserver } from "./fake-homeserver";
import { newDevice, until } from "./people";
import { Phone } from "./phone";

const factory = installIndexedDb();
const ADA = "@ada:test";
const BOB = "@bob:test";

let homeserver: FakeHomeserver;
let directory: string;
let running: PersonDevice[];

beforeEach(async () => {
  homeserver = new FakeHomeserver();
  directory = await mkdtemp(join(tmpdir(), "person-device-"));
  running = [];
});

afterEach(async () => {
  await Promise.all(running.map((device) => device.close()));
  await homeserver.stop();
  await rm(directory, { recursive: true, force: true });
});

function person(matrixUserId: string, recoveryKey?: string): OpenDevice {
  return newDevice(homeserver, matrixUserId, recoveryKey);
}

const storeOf = (who: OpenDevice): string =>
  join(directory, `${who.matrixUserId.slice(1)}.sqlite`);

function open(who: OpenDevice): Promise<OpenedDevice> {
  return PersonDevice.open({
    ...who,
    storeKey: new Uint8Array(Buffer.from(who.storeKey, "base64")),
    factory,
    store: { path: storeOf(who) },
    logger: { warn: (): void => undefined },
  });
}

async function run(who: OpenDevice): Promise<PersonDevice> {
  const opened = await open(who);
  if (opened.status !== "running") throw new Error(`Is ${opened.status}`);
  running.push(opened.device);
  return opened.device;
}

function say(
  device: PersonDevice,
  roomId: string,
  body: string,
  transactionId: string = crypto.randomUUID(),
): Promise<string> {
  return device.send({
    roomId,
    transactionId,
    type: "m.room.message",
    content: { msgtype: "m.text", body },
  });
}

/** What each message in the room says, oldest first; null for unreadable. */
async function read(device: PersonDevice, roomId: string): Promise<unknown[]> {
  const { messages } = await device.readRoom({ roomId, limit: 100 });
  return messages
    .map(({ content }) => (content ? content["body"] : null))
    .reverse();
}

/** Wait until the device's place in the feed has caught up. */
const synced = (device: PersonDevice): Promise<unknown> =>
  until(() => device.inSync);

describe("the brain's device on a person's account", () => {
  it("sets up the keys of an account that has none, under the held recovery key", async () => {
    const ada = person(ADA);
    await run(ada);
    expect(homeserver.isCrossSigned(ADA, ada.deviceId)).toBe(true);

    // The recovery key is all a new device needs to be trusted.
    const second = person(ADA, ada.recoveryKey);
    await rm(storeOf(ada));
    await run(second);
    expect(homeserver.isCrossSigned(ADA, second.deviceId)).toBe(true);
  });

  it("finishes a set-up that stopped halfway, whatever it had reached", async () => {
    // Each request of a set-up fails once in turn; opening again finishes it.
    const ada = person(ADA);
    await run(ada);
    const steps = homeserver.requests.filter(
      (request) => !request.includes("sync"),
    ).length;
    expect(steps).toBeGreaterThan(10);

    for (const step of Array(steps).keys()) {
      const userId = `@person${step}:test`;
      const who = person(userId);
      let seen = 0;
      homeserver.failing = (request): boolean =>
        !request.includes("sync") && seen++ === step;
      const first = await open(who).catch(() => undefined);
      homeserver.failing = undefined;
      if (first?.status === "running") {
        running.push(first.device);
      } else {
        await run(who);
      }
      expect(homeserver.isCrossSigned(userId, who.deviceId)).toBe(true);
    }
    // One set-up for each request, one after the other.
  }, 60_000);

  it("leaves an account alone whose keys another app holds", async () => {
    await run(person(ADA));
    const other = { ...person(ADA), matrixUserId: ADA };
    await rm(storeOf(other));

    expect((await open(other)).status).toBe("elsewhere");
    expect(await Bun.file(storeOf(other)).exists()).toBe(false);
  });

  it("writes and reads encrypted rooms, and follows them live", async () => {
    const [ada, bob] = [await run(person(ADA)), await run(person(BOB))];
    const roomId = homeserver.createRoom([ADA, BOB]);
    const updates: RoomUpdate[] = [];
    await synced(bob);
    bob.watch(roomId, (update) => updates.push(update));

    await say(ada, roomId, "hello bob");
    await until(() => updates.some((update) => update.type === "message"));
    await say(bob, roomId, "hello ada");

    expect(await read(ada, roomId)).toEqual(["hello bob", "hello ada"]);
    expect(await read(bob, roomId)).toEqual(["hello bob", "hello ada"]);
    const live = updates.flatMap((update) =>
      update.type === "message" ? [update.message.content?.["body"]] : [],
    );
    expect(live).toContain("hello bob");
    const wire = homeserver
      .eventsIn(roomId)
      .filter((event) => event.type === "m.room.encrypted");
    expect(wire).toHaveLength(2);
  });

  it("writes in a room without encryption as the room is", async () => {
    const ada = await run(person(ADA));
    const roomId = homeserver.createRoom([ADA], { encrypted: false });
    await say(ada, roomId, "in the open");

    expect(homeserver.eventsIn(roomId).at(-1)?.type).toBe("m.room.message");
    expect(await read(ada, roomId)).toEqual(["in the open"]);
  });

  it("sends a message once however often it is sent under one id", async () => {
    const ada = await run(person(ADA));
    const roomId = homeserver.createRoom([ADA]);
    const first = await say(ada, roomId, "once", "tx1");
    expect(await say(ada, roomId, "once", "tx1")).toBe(first);
    expect(await read(ada, roomId)).toEqual(["once"]);
  });

  it("writes for people who joined, and not for people who left", async () => {
    const [ada, bob] = [await run(person(ADA)), await run(person(BOB))];
    const roomId = homeserver.createRoom([ADA]);
    await say(ada, roomId, "before");
    homeserver.join(roomId, BOB);
    await until(() => ada.inSync);
    await Bun.sleep(50);
    await say(ada, roomId, "while there");
    homeserver.leave(roomId, BOB);
    await Bun.sleep(50);
    await say(ada, roomId, "after");

    expect(await until(async () => (await read(bob, roomId))[1])).toBe(
      "while there",
    );
    expect(await read(bob, roomId)).toEqual([null, "while there", null]);
  });

  it("reads after a restart what was sent while it was away", async () => {
    const [adaPerson, bobPerson] = [person(ADA), person(BOB)];
    const ada = await run(adaPerson);
    const bob = await run(bobPerson);
    const roomId = homeserver.createRoom([ADA, BOB]);
    await synced(bob);
    await bob.close();
    for (const body of ["one", "two"]) await say(ada, roomId, body);

    const again = await run(bobPerson);
    expect(homeserver.deviceIds(BOB)).toEqual([bobPerson.deviceId]);
    await until(async () => (await read(again, roomId)).every(Boolean));
    expect(await read(again, roomId)).toEqual(["one", "two"]);
  });

  it("keeps no message, token or recovery key in its file", async () => {
    const ada = person(ADA);
    const device = await run(ada);
    const roomId = homeserver.createRoom([ADA]);
    await say(device, roomId, "a secret sentence");
    await read(device, roomId);

    const files = await readdir(directory);
    const held = Buffer.concat(
      await Promise.all(files.map((file) => readFile(join(directory, file)))),
    );
    for (const secret of [
      "a secret sentence",
      ada.accessToken,
      ada.recoveryKey,
      ada.recoveryKey.replaceAll(" ", ""),
      Buffer.from(ada.storeKey, "base64"),
    ]) {
      expect(held.includes(secret)).toBe(false);
    }
  });

  it("is open in one process at a time", async () => {
    const ada = person(ADA);
    const first = await run(ada);
    await open(ada).then(
      () => expect.unreachable(),
      (error: unknown) => expect(error).toBeInstanceOf(StoreBusyError),
    );
    await first.close();
    await run(ada);
  });

  it("refuses an earlier copy of its store, and a store that is gone", async () => {
    const ada = person(ADA);
    const first = await run(ada);
    await first.close();
    const copy = join(directory, "copy");
    await copyFile(storeOf(ada), copy);
    await (await run(ada)).close();
    await copyFile(copy, storeOf(ada));
    expect((await open(ada)).status).toBe("unusable");

    await rm(storeOf(ada), { force: true });
    expect((await open(ada)).status).toBe("unusable");
  });

  it("reads older messages on a new device made with the recovery key", async () => {
    const ada = person(ADA);
    const old = await run(ada);
    const roomId = homeserver.createRoom([ADA]);
    await say(old, roomId, "from before");
    await until(() => homeserver.backedUp(ADA).length > 0);
    await old.close();
    await rm(storeOf(ada));

    const renewed = await run(person(ADA, ada.recoveryKey));
    expect(await read(renewed, roomId)).toEqual(["from before"]);
  });

  it("approves a new device of the person's when they say the emoji match", async () => {
    const ada = person(ADA);
    const device = await run(ada);
    const phone = await Phone.open(homeserver, ADA);
    await phone.askToBeVerified();

    const pending = await until(async () => {
      await phone.sync();
      return device.pendingApproval();
    });
    if (!pending) throw new Error("Nothing to approve");
    expect(pending.deviceId).toBe(phone.deviceId);
    expect(pending.emoji.map(({ symbol }) => symbol)).toEqual(phone.emoji());
    expect(homeserver.isCrossSigned(ADA, phone.deviceId)).toBe(false);

    expect(await device.answerApproval("another", true)).toBe(false);
    await phone.confirm();
    expect(await device.answerApproval(pending.id, true)).toBe(true);
    expect(device.pendingApproval()).toBeUndefined();
    await until(async () => {
      await phone.sync();
      return homeserver.isCrossSigned(ADA, phone.deviceId);
    });
    expect(homeserver.isCrossSigned(ADA, phone.deviceId)).toBe(true);
  });

  it("refuses a new device when the emoji differ", async () => {
    const device = await run(person(ADA));
    const phone = await Phone.open(homeserver, ADA);
    await phone.askToBeVerified();
    const pending = await until(async () => {
      await phone.sync();
      return device.pendingApproval();
    });
    if (!pending) throw new Error("Nothing to approve");

    expect(await device.answerApproval(pending.id, false)).toBe(true);
    await until(async () => {
      await phone.sync();
      return phone.wasRefused();
    });
    expect(phone.wasRefused()).toBe(true);
    expect(device.pendingApproval()).toBeUndefined();
    expect(homeserver.isCrossSigned(ADA, phone.deviceId)).toBe(false);
  });

  it("goes on with the key backup the person's app replaced", async () => {
    const ada = person(ADA);
    const device = await run(ada);
    const roomId = homeserver.createRoom([ADA]);
    await say(device, roomId, "kept");
    await until(() => homeserver.backedUp(ADA).length > 0);
    // Reset with the same key: every room key is copied to the new one.
    homeserver.replaceBackup(ADA, homeserver.backupAuth(ADA));
    expect(homeserver.backedUp(ADA)).toEqual([]);
    await say(device, homeserver.createRoom([ADA]), "more");

    expect(await until(() => homeserver.backedUp(ADA).length === 2)).toBe(true);
  });

  it("keeps out of a key backup it has no key for", async () => {
    const ada = person(ADA);
    const device = await run(ada);
    homeserver.replaceBackup(ADA, { public_key: "of another app" });
    const roomId = homeserver.createRoom([ADA]);
    await say(device, roomId, "still sent");
    await Bun.sleep(100);

    expect(homeserver.backedUp(ADA)).toEqual([]);
    expect(await read(device, roomId)).toEqual(["still sent"]);
  });

  it("says when its session was ended", async () => {
    const ada = person(ADA);
    const device = await run(ada);
    await synced(device);
    homeserver.signOut(ada.accessToken);
    expect((await device.ended).reason).toBe("signed-out");
    await device.close();
    expect((await open(ada)).status).toBe("signed-out");
  });
});
