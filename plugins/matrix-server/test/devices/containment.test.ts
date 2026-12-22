import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  connectDevices,
  type DeviceProcess,
} from "../../src/devices/device-client";
import type { OpenDevice } from "../../src/devices/protocol";
import { BLOCKS, CRASHES } from "./crash-prone-child";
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
      "2000",
    ],
    { stdout: "ignore", stderr: "ignore" },
  );
  void child.exited.then(() => (stopped ? undefined : supervise()));
  return connectDevices(socketPath());
}

/** One round of the brain's: open whoever does not run, and end a silent one. */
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
  return Object.fromEntries(statuses);
}

describe("a person whose data ends the process every time", () => {
  for (const culprit of [CRASHES, BLOCKS]) {
    it(`waits ever longer while everyone else runs (${culprit})`, async () => {
      const [ada, bob] = [
        newDevice(homeserver, ADA),
        newDevice(homeserver, BOB),
      ];
      const people = [ada, newDevice(homeserver, culprit), bob];
      const devices = supervise();
      const seen: Record<string, string>[] = [];
      // Two crashes, and then a wait of four times the first.
      await until(async () => {
        seen.push(await round(devices, people));
        return starts === 3 && seen.at(-1)?.[ADA] === "running";
      }, Date.now() + 60_000);
      expect(starts).toBe(3);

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
      expect(starts).toBe(3);
      // Nobody else was ever taken for the one at fault.
      const others = seen.flatMap((round) => [round[ADA], round[BOB]]);
      expect(others).not.toContain("held-back");

      // It does get another chance, and the wait after it is longer again.
      await until(async () => {
        await round(devices, people);
        return starts === 4;
      }, Date.now() + 40_000);
      expect(starts).toBe(4);
    }, 150_000);
  }
});
