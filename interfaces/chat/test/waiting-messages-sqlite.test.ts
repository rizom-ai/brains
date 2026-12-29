import { RuntimeStateService } from "@brains/runtime-state";
import { migrateRuntimeState } from "@brains/runtime-state/migrate";
import { INSTANCE_STALE_MS } from "@brains/utils/live-instances";
import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import type { QueueEntry } from "chat";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  WaitingMessages,
  createWaitingMessageStores,
} from "../src/waiting-messages";

const THREAD = "discord:guild:channel:thread";
const IDS = Array.from({ length: 25 }, (_, index) => `message-${index}`);

/**
 * The containers of a deploy each open the same runtime-state file, so every
 * instance here has a connection of its own to one.
 */
describe("waiting messages over one SQLite file", () => {
  let directory: string;
  let services: RuntimeStateService[];
  let clock: number;
  /** Who was told, by which instance. */
  let told: string[];

  beforeEach(async () => {
    directory = await mkdtemp(join(tmpdir(), "brains-chat-waiting-"));
    await migrateRuntimeState({ url: `file:${join(directory, "state.db")}` });
    services = [];
    clock = 1;
    told = [];
  });

  afterEach(async () => {
    services.forEach((service) => service.close());
    await rm(directory, { recursive: true, force: true });
  });

  async function start(instance: string): Promise<WaitingMessages> {
    const service = RuntimeStateService.createFresh({
      url: `file:${join(directory, "state.db")}`,
    });
    services.push(service);
    await service.initialize();
    const waiting = new WaitingMessages({
      stores: createWaitingMessageStores(service),
      instance,
      bots: { discord: "discord:1" },
      actions: {
        addReaction: (): Promise<undefined> => Promise.resolve(undefined),
        removeReaction: (): Promise<void> => Promise.resolve(),
        reply: async ({ messageId }): Promise<void> => {
          told.push(messageId);
        },
      },
      expectsTurn: (): Promise<boolean> => Promise.resolve(true),
      now: (): number => clock,
      wait: (ms): Promise<void> => Bun.sleep(ms),
      every: (): (() => void) => (): void => {},
      warn: (message, { error }): void => {
        throw new Error(message, { cause: error });
      },
    });
    await waiting.start();
    return waiting;
  }

  const claimAll = (waiting: WaitingMessages): Promise<boolean[]> =>
    Promise.all(IDS.map((id) => waiting.claim("discord", id, 60_000)));

  it("gives each new message to the newest instance", async () => {
    const old = await start("z-old");
    clock += 1;
    const next = await start("a-next");
    const [older, newer] = await Promise.all([claimAll(old), claimAll(next)]);
    expect(newer).toEqual(IDS.map(() => true));
    expect(older).toEqual(IDS.map(() => false));
  });

  it("has one taker for each message when the older one saw no other", async () => {
    const old = await start("old");
    const claims = claimAll(old);
    clock += 1;
    const next = await start("next");
    const [older, newer] = await Promise.all([claims, claimAll(next)]);
    expect(older.map((taken, index) => taken !== newer[index])).toEqual(
      IDS.map(() => true),
    );
  });

  it("has one of two instances send each notice of a third that crashed", async () => {
    const crashed = await start("crashed");
    await IDS.slice(0, 5).reduce<Promise<unknown>>(
      (previous, id) =>
        previous.then(() =>
          crashed.enqueue(
            THREAD,
            {
              enqueuedAt: clock,
              expiresAt: clock + 1_000,
              // eslint-disable-next-line @typescript-eslint/consistent-type-assertions -- the queue reads no more of a message than this
              message: {
                id,
                threadId: THREAD,
                text: id,
              } as QueueEntry["message"],
            },
            5,
          ),
        ),
      Promise.resolve(),
    );
    await Bun.sleep(100);
    clock += INSTANCE_STALE_MS + 1;
    const successors = [await start("next"), await start("third")];
    await Promise.all(successors.map((waiting) => waiting.answerLeftWaiting()));
    await Bun.sleep(200);
    expect(told.sort()).toEqual(IDS.slice(0, 5));
  });
});
