import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { PersonDevice } from "../../src/devices/person-device";
import { installIndexedDb } from "../../src/devices/store/indexed-db";
import { reportSchema, type Errand } from "./crash-child";
import { FakeHomeserver } from "./fake-homeserver";
import { addOldKeys, keysInStore } from "./old-keys";
import { newDevice } from "./people";

/**
 * Kills a device right before and after its commits, one place per round,
 * and starts it again: nothing may be lost, unreadable or sent twice.
 *
 * The tests try some of the places. Try them all whenever the crypto library
 * is upgraded: `bun run crash-sweep` in this package.
 */

export interface SweepResult {
  crashes: number;
  /** What went wrong, by place. */
  failures: string[];
}

const ADA = "@ada:test";
const BOB = "@bob:test";

/** More commits than any errand makes. */
const PAST_THE_END = 10_000;

function newErrand(homeserver: FakeHomeserver, matrixUserId: string): Errand {
  return {
    ...newDevice(homeserver, matrixUserId),
    directory: "",
    crashAt: PAST_THE_END,
  };
}

async function runErrand(
  errand: Errand,
): Promise<{ crashed: boolean; status: string; messages: (string | null)[] }> {
  const child = Bun.spawn(
    ["bun", join(import.meta.dir, "crash-child.ts"), JSON.stringify(errand)],
    { stdout: "pipe", stderr: "inherit" },
  );
  const output = await new Response(child.stdout).text();
  await child.exited;
  if (child.signalCode === "SIGKILL") {
    return { crashed: true, status: "crashed", messages: [] };
  }
  const line = output.trim().split("\n").at(-1) ?? "";
  if (!line) return { crashed: false, status: "failed", messages: [] };
  return { crashed: false, ...reportSchema.parse(JSON.parse(line)) };
}

async function inDirectory<T>(work: (path: string) => Promise<T>): Promise<T> {
  const path = await mkdtemp(join(tmpdir(), "crash-sweep-"));
  try {
    return await work(path);
  } finally {
    await rm(path, { recursive: true, force: true });
  }
}

/** Each place, from the first in steps, until an errand ends without one. */
async function sweepPlaces(
  options: { first: number; step: number },
  round: (crashAt: number) => Promise<{ crashed: boolean; failures: string[] }>,
): Promise<SweepResult> {
  const result: SweepResult = { crashes: 0, failures: [] };
  let crashAt = options.first;
  let crashed = true;
  while (crashed) {
    const tried = await round(crashAt);
    ({ crashed } = tried);
    if (crashed) result.crashes += 1;
    result.failures.push(
      ...tried.failures.map((failure) => `commit ${crashAt}: ${failure}`),
    );
    crashAt += options.step;
  }
  return result;
}

/** Kill the first start of a new person's device, a new person per place. */
export async function sweepSetUp(options: {
  first: number;
  step: number;
}): Promise<SweepResult> {
  const homeserver = new FakeHomeserver();
  const result = await sweepPlaces(options, (crashAt) =>
    inDirectory(async (directory) => {
      const person = {
        ...newErrand(homeserver, `@person${crashAt}:test`),
        directory,
      };
      const { crashed } = await runErrand({ ...person, crashAt });
      const { status } = await runErrand(person);
      const trusted = homeserver.isCrossSigned(
        person.matrixUserId,
        person.deviceId,
      );
      return {
        crashed,
        failures: [
          ...(status === "running" ? [] : [`the device is ${status}`]),
          ...(trusted ? [] : ["the device is not trusted"]),
        ],
      };
    }),
  );
  result.failures.push(...homeserver.problems);
  await homeserver.stop();
  return result;
}

/** Kill a new device while the account's older room keys come in. */
export async function sweepHistory(options: {
  first: number;
  step: number;
}): Promise<SweepResult> {
  const oldKeys = 120;
  const homeserver = new FakeHomeserver();
  const ada = newErrand(homeserver, ADA);
  await inDirectory((directory) => runErrand({ ...ada, directory }));
  await addOldKeys(homeserver, ADA, oldKeys);
  const result = await sweepPlaces(options, (crashAt) =>
    inDirectory(async (directory) => {
      const device = {
        ...newDevice(homeserver, ADA, ada.recoveryKey),
        directory,
        crashAt: PAST_THE_END,
      };
      const { crashed } = await runErrand({ ...device, crashAt });
      const { status } = await runErrand(device);
      const kept = await keysInStore(join(directory, "store.sqlite"));
      return {
        crashed,
        failures: [
          ...(status === "running" ? [] : [`the device is ${status}`]),
          ...(kept === oldKeys ? [] : [`${kept} of ${oldKeys} keys came in`]),
        ],
      };
    }),
  );
  result.failures.push(...homeserver.problems);
  await homeserver.stop();
  return result;
}

/** Kill a device in use while messages reach it and it sends its own. */
export function sweepInUse(options: {
  first: number;
  step: number;
}): Promise<SweepResult> {
  return inDirectory(async (directory) => {
    const homeserver = new FakeHomeserver();
    const ada = { ...newErrand(homeserver, ADA), directory };
    const bobErrand = newErrand(homeserver, BOB);
    const opened = await PersonDevice.open({
      ...bobErrand,
      storeKey: new Uint8Array(Buffer.from(bobErrand.storeKey, "base64")),
      factory: installIndexedDb(),
      store: { path: join(directory, "bob.sqlite") },
      logger: { warn: (): void => undefined },
    });
    if (opened.status !== "running") throw new Error("Bob's device is not up");
    const bob = opened.device;
    await runErrand(ada);

    const result = await sweepPlaces(options, async (crashAt) => {
      // A room of its own, so each place meets keys it has not seen.
      const roomId = homeserver.createRoom([ADA, BOB]);
      const say = (body: string): Promise<string> =>
        bob.send({
          roomId,
          transactionId: body,
          type: "m.room.message",
          content: { msgtype: "m.text", body },
        });
      const errand = { ...ada, roomId, message: "from ada" };
      await say("first");
      const { crashed } = await runErrand({ ...errand, crashAt });
      await say("second");
      const after = await runErrand(errand);
      const read = await bob.readRoom({ roomId, limit: 100 });
      const bobReads = read.messages.map(({ content }) => content?.["body"]);
      const expected = ["first", "from ada", "second"];
      return {
        crashed,
        failures: [
          ...(after.status === "running" ? [] : [`is ${after.status}`]),
          ...(sameWords(after.messages, expected)
            ? []
            : [`ada reads ${JSON.stringify(after.messages)}`]),
          ...(sameWords(bobReads, expected)
            ? []
            : [`bob reads ${JSON.stringify(bobReads)}`]),
        ],
      };
    });
    await bob.close();
    result.failures.push(...homeserver.problems);
    await homeserver.stop();
    return result;
  });
}

function sameWords(read: unknown[], expected: string[]): boolean {
  return JSON.stringify([...read].sort()) === JSON.stringify(expected);
}

if (import.meta.main) {
  const everywhere = { first: 1, step: 1 };
  const results = {
    setUp: await sweepSetUp(everywhere),
    history: await sweepHistory(everywhere),
    inUse: await sweepInUse(everywhere),
  };
  console.log(JSON.stringify(results, null, 2));
  const failed = Object.values(results).some(
    ({ failures, crashes }) => failures.length > 0 || crashes === 0,
  );
  process.exit(failed ? 1 : 0);
}
