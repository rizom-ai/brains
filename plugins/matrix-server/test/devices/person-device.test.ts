import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import { copyFile, mkdtemp, readdir, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { removeStore } from "../../src/devices/device-store";
import {
  PersonDevice,
  type OpenedDevice,
} from "../../src/devices/person-device";
import type { OpenDevice, RoomUpdate } from "../../src/devices/protocol";
import {
  StoreBusyError,
  type DeviceDatabaseOptions,
} from "../../src/devices/store/device-database";
import { installIndexedDb } from "../../src/devices/store/indexed-db";
import {
  OlmMachine,
  type RoomKeyImportResult,
} from "@matrix-org/matrix-sdk-crypto-wasm";
import { FakeHomeserver } from "./fake-homeserver";
import { addOldKeys, keysInStore } from "./old-keys";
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

function open(
  who: OpenDevice,
  store: Partial<DeviceDatabaseOptions> = {},
): Promise<OpenedDevice> {
  return PersonDevice.open({
    ...who,
    storeKey: new Uint8Array(Buffer.from(who.storeKey, "base64")),
    factory,
    store: { path: storeOf(who), ...store },
    logger: { warn: (): void => undefined },
  });
}

async function run(
  who: OpenDevice,
  store: Partial<DeviceDatabaseOptions> = {},
): Promise<PersonDevice> {
  const opened = await open(who, store);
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
    await removeStore(storeOf(ada));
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
    await removeStore(storeOf(other));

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
    await until(() => homeserver.hasCaughtUp(ADA));
    await say(ada, roomId, "while there");
    homeserver.leave(roomId, BOB);
    // Until her device has heard that he left, it still writes for him.
    await until(() => homeserver.hasCaughtUp(ADA));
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
    await removeStore(storeOf(ada));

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

  it("approves it also when each message to it is lost the first time", async () => {
    const device = await run(person(ADA));
    const phone = await Phone.open(homeserver, ADA);
    await phone.askToBeVerified();
    const lost = new Set<string>();
    // The answers that only the brain's device gives.
    homeserver.failing = (request): boolean => {
      const [, type] = /verification\.(ready|accept)\//.exec(request) ?? [];
      if (!type || lost.has(type)) return false;
      lost.add(type);
      return true;
    };
    const pending = await until(async () => {
      await phone.sync();
      return device.pendingApproval();
    });
    expect([...lost]).toEqual(["ready", "accept"]);
    if (!pending) throw new Error("Nothing to approve");

    homeserver.failing = (request): boolean => {
      const isLost = request.includes("verification.mac/") && !lost.has("mac");
      if (isLost) lost.add("mac");
      return isLost;
    };
    await device.answerApproval(pending.id, true).catch(() => undefined);
    expect(lost.has("mac")).toBe(true);
    await phone.confirm();
    await until(async () => {
      await phone.sync();
      return homeserver.isCrossSigned(ADA, phone.deviceId);
    });
    expect(homeserver.isCrossSigned(ADA, phone.deviceId)).toBe(true);
  }, 20_000);

  it("does not go on asking when an answer to a new device is refused", async () => {
    const device = await run(person(ADA));
    const phone = await Phone.open(homeserver, ADA);
    homeserver.refusing = (request): boolean =>
      request.includes("verification.ready/");
    await phone.askToBeVerified();
    const answers = (): number =>
      homeserver.requests.filter((one) => one.includes("verification.ready/"))
        .length;
    await until(() => answers() > 0);
    await until(() => !device.inSync);
    await until(() => device.inSync);
    expect(device.inSync).toBe(true);
    expect(answers()).toBe(1);
  }, 20_000);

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

describe("a long history in the key backup", () => {
  /** Someone with this many old keys, and a new device for them. */
  async function withHistory(
    count: number,
  ): Promise<{ who: OpenDevice; roomId: string; first: PersonDevice }> {
    const ada = person(ADA);
    const first = await run(ada);
    const roomId = homeserver.createRoom([ADA]);
    await say(first, roomId, "from before");
    await until(() => homeserver.backedUp(ADA).length > 0);
    await addOldKeys(homeserver, ADA, count);
    const who = { ...person(ADA, ada.recoveryKey), matrixUserId: ADA };
    return { who, roomId, first };
  }

  /** A device beside the first, with a store of its own. */
  const beside = (who: OpenDevice): Partial<DeviceDatabaseOptions> => ({
    path: storeOf({ ...who, matrixUserId: `@${who.deviceId}:test` }),
  });
  const storedBeside = (who: OpenDevice): Promise<number> =>
    keysInStore(storeOf({ ...who, matrixUserId: `@${who.deviceId}:test` }));

  const importKeys = OlmMachine.prototype.importBackedUpRoomKeys;
  afterEach(() => {
    OlmMachine.prototype.importBackedUpRoomKeys = importKeys;
  });

  /** Be told how many keys the library is about to take in. */
  function beforeImport(told: (count: number) => void): void {
    OlmMachine.prototype.importBackedUpRoomKeys = function (
      rooms,
      ...rest
    ): Promise<RoomKeyImportResult> {
      told([...rooms.values()].reduce((sum, { size }) => sum + size, 0));
      return importKeys.call(this, rooms, ...rest);
    };
  }

  it("comes in behind a device that already runs, without holding the process up", async () => {
    const { who, roomId, first } = await withHistory(1_000);
    // A slow server, where all of them in one piece would take 3 seconds.
    beforeImport((count) => Bun.sleepSync(count * 3));
    let longest = 0;
    let last = performance.now();
    const beat = setInterval(() => {
      longest = Math.max(longest, performance.now() - last);
      last = performance.now();
    }, 5);
    const device = await run(who, { ...beside(who), unitLimitMs: 1_500 });
    expect(device.takingOldKeys).toBe(true);

    await say(first, roomId, "from now");
    expect(await until(() => device.inSync)).toBe(true);
    expect(await read(device, roomId)).toEqual(["from before", "from now"]);
    expect(device.takingOldKeys).toBe(true);
    expect(await until(() => !device.takingOldKeys, Date.now() + 50_000)).toBe(
      true,
    );
    clearInterval(beat);
    await device.close();
    expect(await storedBeside(who)).toBe(1_001);
    expect(longest).toBeLessThan(1_000);
  }, 60_000);

  it("goes on where it stopped", async () => {
    const { who } = await withHistory(3_000);
    let moments = 0;
    const halfway = Promise.withResolvers<void>();
    const device = await run(who, {
      ...beside(who),
      onCommit: (): void => {
        moments += 1;
        if (moments === 60) halfway.resolve();
      },
    });
    await halfway.promise;
    await device.close();
    const before = await storedBeside(who);
    expect(before).toBeGreaterThan(200);
    expect(before).toBeLessThan(3_000);

    let taken = 0;
    beforeImport((count) => (taken += count));
    const again = await run(who, beside(who));
    await until(() => !again.takingOldKeys, Date.now() + 50_000);
    await again.close();
    expect(await storedBeside(who)).toBe(3_001);
    expect(taken).toBe(3_001 - before);
  }, 60_000);

  it("does not have a room read again for every few keys, only once at the end", async () => {
    const { who } = await withHistory(1_000);
    const device = await run(who, beside(who));
    const updates: RoomUpdate[] = [];
    device.watch("!old0:test", (update) => updates.push(update));
    await until(
      () => device.inSync && !device.takingOldKeys,
      Date.now() + 20_000,
    );
    await Bun.sleep(20);
    // One for the first round with the homeserver, and one for the keys.
    expect(updates).toEqual([{ type: "changed" }, { type: "changed" }]);
  }, 30_000);

  it("leaves out an entry that does not open", async () => {
    const { who, roomId } = await withHistory(8);
    homeserver.addToBackup(ADA, roomId, {
      broken: {
        session_data: { ephemeral: "no", mac: "key", ciphertext: "at all" },
      },
      "of another form": { session_data: null },
    });
    const device = await run(who, beside(who));
    await until(() => !device.takingOldKeys);
    await device.close();
    expect(await storedBeside(who)).toBe(9);
  });

  it("is let go when the person's app replaced the backup meanwhile", async () => {
    const { who } = await withHistory(8);
    homeserver.failing = (request): boolean => {
      if (request === "GET /room_keys/keys") {
        homeserver.failing = undefined;
        homeserver.replaceBackup(ADA, { public_key: "of another app" });
      }
      return false;
    };
    const device = await run(who, beside(who));
    expect(await until(() => !device.takingOldKeys)).toBe(true);
    expect(await until(() => device.inSync)).toBe(true);
  });

  it("stops in order when the device closes right as the last key is in", async () => {
    const { who } = await withHistory(8);
    const closed = Promise.withResolvers<void>();
    let device: PersonDevice | undefined;
    device = await run(who, {
      ...beside(who),
      onCommit: (moment): void => {
        if (moment === "after" && device?.takingOldKeys === false) {
          closed.resolve(device.close());
          device = undefined;
        }
      },
    });
    const { ended } = device;
    await closed.promise;
    expect(await ended).toEqual({ reason: "closed" });
  });

  it("is no news any more once the device was signed out", async () => {
    const { who } = await withHistory(1_000);
    const device = await run(who, beside(who));
    await until(() => device.inSync);
    let ended = false;
    const late: RoomUpdate[] = [];
    device.watch("!old0:test", (update) => {
      if (ended) late.push(update);
    });
    homeserver.signOut(who.accessToken);
    expect(await device.ended).toMatchObject({ reason: "signed-out" });
    ended = true;
    expect(device.takingOldKeys).toBe(true);
    await until(() => !device.takingOldKeys, Date.now() + 20_000);
    await Bun.sleep(20);
    expect(late).toEqual([]);
  }, 30_000);

  it("is asked for again when the homeserver was away", async () => {
    const { who } = await withHistory(8);
    let refused = 0;
    homeserver.failing = (request): boolean =>
      request === "GET /room_keys/keys" && refused++ < 1;
    const device = await run(who, beside(who));
    expect(await until(() => !device.takingOldKeys)).toBe(true);
    await device.close();
    expect(await storedBeside(who)).toBe(9);
  });
});
