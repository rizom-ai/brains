import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  connectDevices,
  type DeviceProcess,
} from "../../src/devices/device-client";
import type { OpenDevice } from "../../src/devices/protocol";
import { BLOCKS, BROKEN, CRASHES } from "./crash-prone-child";
import { FakeHomeserver } from "./fake-homeserver";
import { newDevice, until } from "./people";

const ADA = "@ada:test";
const BOB = "@bob:test";

let homeserver: FakeHomeserver;
let directory: string;
let child: Bun.Subprocess | undefined;
let starts: number;
let stopped: boolean;

beforeEach(async () => {
  homeserver = new FakeHomeserver();
  directory = await mkdtemp(join(tmpdir(), "containment-"));
  starts = 0;
  stopped = false;
});

afterEach(async () => {
  stopped = true;
  child?.kill("SIGKILL");
  await child?.exited;
  await homeserver.stop();
  await rm(directory, { recursive: true, force: true });
});

const socketPath = (): string => join(directory, "devices.sock");

/** Starts the process again each time it ends, as the supervisor does. */
function supervise(): DeviceProcess {
  starts += 1;
  child = Bun.spawn(
    [
      "bun",
      join(import.meta.dir, "crash-prone-child.ts"),
      socketPath(),
      join(directory, "stores"),
      "500",
    ],
    { stdout: "ignore", stderr: "ignore" },
  );
  void child.exited.then(() => (stopped ? undefined : supervise()));
  return connectDevices(socketPath());
}

/**
 * One round of the brain's: open whoever does not run, give whoever needs it a
 * new device, and end a silent process.
 */
async function round(
  devices: DeviceProcess,
  people: OpenDevice[],
): Promise<Record<string, string>> {
  const silent = setTimeout(() => child?.kill("SIGKILL"), 4_000);
  const statuses = await Promise.all(
    people.map(async (who) => [
      who.matrixUserId,
      await devices.open(who).catch(() => "away"),
    ]),
  );
  clearTimeout(silent);
  for (const who of people) {
    if (
      statuses.some(([id, is]) => id === who.matrixUserId && is === "unusable")
    ) {
      Object.assign(
        who,
        newDevice(homeserver, who.matrixUserId, who.recoveryKey),
      );
    }
  }
  return Object.fromEntries(statuses);
}

describe("a person whose device ends the process", () => {
  it("gets a new one the second time, and still reads what came before", async () => {
    const [ada, bob] = [newDevice(homeserver, ADA), newDevice(homeserver, BOB)];
    const people = [ada, bob];
    const { deviceId: broken } = ada;
    const devices = supervise();
    await until(async () => {
      const statuses = await round(devices, people);
      return statuses[ADA] === "running" && statuses[BOB] === "running";
    }, Date.now() + 20_000);
    const roomId = homeserver.createRoom([ADA, BOB]);
    const say = (who: string, body: string): Promise<string> =>
      devices.send({
        matrixUserId: who,
        roomId,
        transactionId: body,
        type: "m.room.message",
        content: { msgtype: "m.text", body },
      });
    await say(ADA, "from before");
    await until(() => homeserver.backedUp(ADA).length > 0);

    await writeFile(join(directory, "stores", BROKEN), broken);
    await say(BOB, "the one it cannot take").catch(() => undefined);
    const seen: (string | undefined)[] = [];
    await until(async () => {
      seen.push((await round(devices, people))[ADA]);
      return seen.at(-1) === "running" && ada.deviceId !== broken;
    }, Date.now() + 30_000);
    expect(seen).toContain("held-back");
    expect(seen.filter((status) => status === "unusable")).toHaveLength(1);
    expect(homeserver.isCrossSigned(ADA, ada.deviceId)).toBe(true);

    const read = await until(async () => {
      const { messages } = await devices.read({
        matrixUserId: ADA,
        roomId,
        limit: 10,
      });
      const bodies = messages.map(({ content }) => content?.["body"]);
      return bodies.includes("from before") && bodies;
    });
    expect(read).toContain("from before");
    // The process ended twice, and goes on now.
    await Bun.sleep(1_000);
    expect((await round(devices, people))[ADA]).toBe("running");
    expect(starts).toBe(3);
  }, 90_000);
});

describe("a person whose data ends the process on every device", () => {
  for (const culprit of [CRASHES, BLOCKS]) {
    it(`waits ever longer while everyone else runs (${culprit})`, async () => {
      const [ada, bob] = [
        newDevice(homeserver, ADA),
        newDevice(homeserver, BOB),
      ];
      const third = newDevice(homeserver, culprit);
      const people = [ada, third, bob];
      const { deviceId: firstDevice } = third;
      const devices = supervise();
      const seen: Record<string, string>[] = [];
      // Two crashes, one more on a new device, and then a longer wait.
      await until(async () => {
        seen.push(await round(devices, people));
        return starts === 4 && seen.at(-1)?.[ADA] === "running";
      }, Date.now() + 60_000);
      expect(starts).toBe(4);
      const { deviceId: secondDevice } = third;
      expect(secondDevice).not.toBe(firstDevice);

      const roomId = homeserver.createRoom([ADA, BOB]);
      const calm = Date.now() + 1_000;
      await until(async () => {
        const statuses = await round(devices, people);
        expect(statuses).toEqual({
          [ADA]: "running",
          [culprit]: "held-back",
          [BOB]: "running",
        });
        return Date.now() > calm;
      });
      await devices.send({
        matrixUserId: ADA,
        roomId,
        transactionId: "t",
        type: "m.room.message",
        content: { msgtype: "m.text", body: "still here" },
      });
      const page = await until(async () => {
        const { messages } = await devices.read({
          matrixUserId: BOB,
          roomId,
          limit: 1,
        });
        return messages[0]?.content && messages;
      });
      expect(page && page[0]?.content).toMatchObject({ body: "still here" });
      expect(starts).toBe(4);
      // Nobody else was ever taken for the one at fault.
      const others = seen.flatMap((round) => [round[ADA], round[BOB]]);
      expect(others).not.toContain("held-back");
      expect(others).not.toContain("unusable");

      // It does get another chance, and the wait after it is longer again.
      await until(async () => {
        await round(devices, people);
        return starts === 5;
      }, Date.now() + 40_000);
      expect(starts).toBe(5);
      // One new device was worth a try; another one would not help.
      await round(devices, people);
      expect(third.deviceId).toBe(secondDevice);
    }, 150_000);
  }
});
