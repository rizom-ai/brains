import { describe, expect, it } from "bun:test";
import { INSTANCE_STALE_MS } from "@brains/utils/live-instances";
import {
  BotKeys,
  type BotInstance,
  type BotKeysState,
  type KeysDevice,
  type KeysOutcome,
  type KeysToSetUp,
} from "../src/bot-keys";
import type { PersonSession } from "../src/person-sign-in";

/** The bot's account, as far as its keys go. */
interface Account {
  /** The recovery key that opens the keys, and the devices that signed them. */
  keys?: { recoveryKey: string; signers: string[] };
}

interface Harness {
  keys: BotKeys;
  account: Account;
  state: { value: BotKeysState | null };
  devices: Set<string>;
  instances: Map<string, BotInstance>;
  clock: { now: number };
  loggedOut: string[];
  deleted: string[];
  crossSigned: string[];
  setUps: KeysToSetUp[];
  waits: number[];
}

function harness(options: {
  state?: BotKeysState | null;
  account?: Account;
  /** Runs once the account has its keys, before the brain hears of it. */
  onPublished?: () => Promise<void>;
  onWait?: () => void;
  devices?: string[];
  /** The state and devices of another process on the same homeserver. */
  sharedWith?: Harness;
  /** Distinguishes this process's device ids from another's. */
  idBase?: number;
}): Harness {
  const state = options.sharedWith?.state ?? { value: options.state ?? null };
  const devices = options.sharedWith?.devices ?? new Set(options.devices ?? []);
  const instances =
    options.sharedWith?.instances ?? new Map<string, BotInstance>();
  const clock = options.sharedWith?.clock ?? { now: 0 };
  const account = options.sharedWith?.account ?? options.account ?? {};
  const waits: number[] = [];
  const loggedOut: string[] = [];
  const deleted: string[] = [];
  const crossSigned: string[] = [];
  const setUps: KeysToSetUp[] = [];
  let counter = options.idBase ?? 0;
  const keys = new BotKeys({
    store: {
      get: async (): Promise<BotKeysState | null> => state.value,
      swap: async (expected, value): Promise<boolean> => {
        if (!Bun.deepEquals(state.value, expected)) return false;
        state.value = value;
        return true;
      },
    },
    instances: {
      set: async (key, value): Promise<void> => {
        instances.set(key, value);
      },
      delete: async (key): Promise<boolean> => instances.delete(key),
      list: async (): Promise<{ key: string; value: BotInstance }[]> =>
        [...instances].map(([key, value]) => ({ key, value })),
    },
    now: (): number => clock.now,
    wait: async (ms): Promise<void> => {
      waits.push(ms);
      clock.now += ms;
      options.onWait?.();
    },
    login: async (deviceId): Promise<PersonSession> => {
      devices.add(deviceId);
      return {
        userId: "@_brain:brain.example.com",
        accessToken: `token-${deviceId}`,
        deviceId,
      };
    },
    logout: async (accessToken): Promise<void> => {
      loggedOut.push(accessToken);
      devices.delete(accessToken.replace("token-", ""));
    },
    identitySigners: async (): Promise<string[]> => account.keys?.signers ?? [],
    setUpKeys: async (
      input,
    ): Promise<{ outcome: KeysOutcome; device: KeysDevice }> => {
      setUps.push(input);
      const { recoveryKey, mayReplace, session } = input;
      const device: KeysDevice = {
        stop: (): void => undefined,
        crossSign: async (deviceId): Promise<void> => {
          crossSigned.push(deviceId);
        },
      };
      if (account.keys?.recoveryKey === recoveryKey)
        return { outcome: { status: "restored" }, device };
      if (account.keys && !mayReplace)
        return { outcome: { status: "elsewhere" }, device };
      account.keys = { recoveryKey, signers: [session.deviceId] };
      await options.onPublished?.();
      return { outcome: { status: "created" }, device };
    },
    listDeviceIds: async (): Promise<string[]> => [...devices],
    deleteDevice: async (deviceId): Promise<void> => {
      deleted.push(deviceId);
      devices.delete(deviceId);
    },
    newDeviceId: (prefix): string => {
      counter += 1;
      return `${prefix}${counter}`;
    },
    logger: { info: (): void => undefined, warn: (): void => undefined },
  });
  return {
    keys,
    account,
    waits,
    state,
    devices,
    instances,
    clock,
    loggedOut,
    deleted,
    crossSigned,
    setUps,
  };
}

const OTHER_APP: Account = {
  keys: { recoveryKey: "THEIR KEY", signers: ["PHONE"] },
};

describe("BotKeys", () => {
  it("sets up the bot's keys once and hands the chat a fresh device with the recovery key", async () => {
    const h = harness({});

    const chat = await h.keys.start();

    const recoveryKey = h.account.keys?.recoveryKey ?? "";
    expect(recoveryKey.split(" ")).toHaveLength(12);
    expect(chat).toEqual({ deviceId: "brain-chat-1", recoveryKey });
    expect(h.state.value).toEqual({
      keys: "held",
      recoveryKey,
      keysAccessToken: "token-brain-keys-2",
      chatDeviceId: "brain-chat-1",
    });
  });

  it("on a later start signs the old keys device out, restores the keys and hands out a new chat device", async () => {
    const h = harness({
      account: {
        keys: { recoveryKey: "BOT KEY", signers: ["brain-keys-old"] },
      },
      state: {
        keys: "held",
        recoveryKey: "BOT KEY",
        keysAccessToken: "token-brain-keys-old",
        chatDeviceId: "brain-chat-old",
      },
      devices: ["brain-keys-old", "brain-chat-old"],
    });

    const chat = await h.keys.start();

    expect(h.loggedOut).toEqual(["token-brain-keys-old"]);
    expect(h.setUps).toMatchObject([
      { recoveryKey: "BOT KEY", isHeld: true, mayReplace: false },
    ]);
    expect(chat).toEqual({ deviceId: "brain-chat-1", recoveryKey: "BOT KEY" });
  });

  it("removes the bot's chat and keys devices from earlier starts, and cross-signs the chat device once it exists", async () => {
    const h = harness({
      devices: [
        "brain-chat-old",
        "brain-keys-older",
        "brain-peer-rooms",
        "XYZ",
      ],
    });
    const chat = await h.keys.start();

    await h.keys.maintain();
    expect(h.deleted.sort()).toEqual(["brain-chat-old", "brain-keys-older"]);
    expect(h.crossSigned).toEqual([]);

    h.devices.add(chat?.deviceId ?? "");
    await h.keys.maintain();
    await h.keys.maintain();
    expect(h.crossSigned).toEqual(["brain-chat-1"]);
    expect([...h.devices].sort()).toEqual([
      "XYZ",
      "brain-chat-1",
      "brain-keys-2",
      "brain-peer-rooms",
    ]);
  });

  it("leaves a bot whose keys another app set up, and runs the chat without encryption", async () => {
    const h = harness({ account: OTHER_APP });

    expect(await h.keys.start()).toBeUndefined();
    expect(h.state.value).toEqual({ keys: "elsewhere" });
    expect(h.loggedOut).toEqual(["token-brain-keys-2"]);

    const again = harness({ state: { keys: "elsewhere" }, account: OTHER_APP });
    expect(await again.keys.start()).toBeUndefined();
    expect(again.setUps).toEqual([]);
  });

  /** A start that stopped once the account had its keys. */
  async function interrupted(): Promise<Harness> {
    const h = harness({
      onPublished: () => Promise.reject(new Error("the brain stopped here")),
    });
    await expect(h.keys.start()).rejects.toThrow("stopped here");
    return h;
  }

  it("keeps the recovery key before the account gets keys, and goes on with them when that was interrupted", async () => {
    const first = await interrupted();
    const recoveryKey = first.account.keys?.recoveryKey ?? "";
    expect(first.state.value).toEqual({
      keys: "setting-up",
      recoveryKey,
      chatDeviceId: "brain-chat-1",
    });

    const next = harness({ sharedWith: first, idBase: 100 });
    expect(await next.keys.start()).toEqual({
      deviceId: "brain-chat-101",
      recoveryKey,
    });
    expect(next.state.value).toMatchObject({ keys: "held", recoveryKey });
    expect(next.waits).toEqual([]);
  });

  it("waits for another start that is making the keys, until it did or is gone", async () => {
    const released = Promise.withResolvers<void>();
    const published = Promise.withResolvers<void>();
    const older = harness({
      onPublished: () => {
        published.resolve();
        return released.promise;
      },
    });
    const making = older.keys.start();
    await published.promise;
    const newer = harness({
      sharedWith: older,
      idBase: 100,
      onWait: () => released.resolve(),
    });
    const [olderChat, newerChat] = await Promise.all([
      making,
      newer.keys.start(),
    ]);
    expect(newer.waits.length).toBeGreaterThan(0);
    expect(newerChat?.recoveryKey).toBe(String(olderChat?.recoveryKey));
    expect(newer.state.value).toMatchObject({
      keys: "held",
      chatDeviceId: newerChat?.deviceId,
    });

    // One that ended without a word is waited for until its record is old.
    const lost = await interrupted();
    lost.instances.set("brain-chat-1", { beatAt: 0, deviceIds: [] });
    const after = harness({ sharedWith: lost, idBase: 100 });
    expect(await after.keys.start()).toBeDefined();
    expect(after.clock.now).toBeGreaterThan(INSTANCE_STALE_MS);
  });

  it("leaves what a newer start keeps alone when it is done later", async () => {
    let takeOver: () => Promise<void> = async () => undefined;
    const older = harness({ onPublished: () => takeOver() });
    const recoveryKey = "BOT KEY";
    takeOver = async (): Promise<void> => {
      older.state.value = {
        keys: "held",
        recoveryKey,
        keysAccessToken: "newer",
        chatDeviceId: "brain-chat-newer",
      };
    };
    await older.keys.start();
    expect(older.state.value).toMatchObject({ keysAccessToken: "newer" });
  });

  it("takes keys an earlier start made and lost for its own, though they were called someone else's", async () => {
    const h = harness({
      state: { keys: "elsewhere" },
      account: {
        keys: { recoveryKey: "LOST KEY", signers: ["brain-keys-gone"] },
      },
    });

    const chat = await h.keys.start();

    expect(h.setUps).toMatchObject([{ isHeld: false, mayReplace: true }]);
    expect(chat?.recoveryKey).toBe(String(h.account.keys?.recoveryKey));
    expect(h.account.keys?.recoveryKey).not.toBe("LOST KEY");
    expect(h.state.value).toMatchObject({ keys: "held" });
  });

  it("an older process leaves a newer start's devices alone while both run during a deploy", async () => {
    const older = harness({});
    await older.keys.start();
    await older.keys.maintain();
    const newer = harness({ sharedWith: older, idBase: 100 });
    const started = await newer.keys.start();
    const newerDevices = [...newer.devices].filter((id) => /-1\d\d$/.test(id));

    // The older process tends its devices once more before it stops.
    await older.keys.maintain();

    expect(newerDevices.length).toBe(1);
    expect(older.deleted).toEqual([]);
    expect([...newer.devices]).toEqual(expect.arrayContaining(newerDevices));
    expect(newer.state.value).toMatchObject({
      chatDeviceId: started?.deviceId,
    });
  });

  /** An older start, chatting, and a newer one beside it, as in a deploy. */
  async function deploy(): Promise<{
    older: Harness;
    newer: Harness;
    olderChat: string;
    newerChat: string;
  }> {
    const older = harness({});
    const olderChat = (await older.keys.start())?.deviceId ?? "";
    older.devices.add(olderChat);
    const newer = harness({ sharedWith: older, idBase: 100 });
    const newerChat = (await newer.keys.start())?.deviceId ?? "";
    newer.devices.add(newerChat);
    return { older, newer, olderChat, newerChat };
  }

  it("a newer start keeps the chat device of an older one that still runs", async () => {
    const { older, newer, olderChat } = await deploy();

    await newer.keys.maintain();
    expect(newer.deleted).toEqual([]);
    newer.clock.now += INSTANCE_STALE_MS;
    // The older one says it runs, though it tends no devices any more.
    await older.keys.maintain();
    await older.keys.beat();
    newer.clock.now += INSTANCE_STALE_MS;
    await newer.keys.maintain();

    expect(newer.deleted).toEqual([]);
    expect(newer.devices).toContain(olderChat);
  });

  it("removes the devices of an older start once it is gone, never its own", async () => {
    const { newer, olderChat, newerChat } = await deploy();
    newer.devices.add("brain-keys-2");

    // The older one ended without a word; the newer has not said it runs
    // for as long.
    newer.clock.now += INSTANCE_STALE_MS + 1;
    await newer.keys.maintain();

    expect(newer.deleted.sort()).toEqual([olderChat, "brain-keys-2"].sort());
    expect([...newer.devices].sort()).toEqual([newerChat, "brain-keys-102"]);
    // What is kept of the older one goes with its devices.
    expect([...newer.instances.keys()]).toEqual([newerChat]);
  });

  it("says which devices it has before it makes one", async () => {
    const h = harness({});
    const recorded: boolean[] = [];
    const originalAdd = h.devices.add.bind(h.devices);
    h.devices.add = (id: string): Set<string> => {
      recorded.push(
        [...h.instances.values()].some(({ deviceIds }) =>
          deviceIds.includes(id),
        ),
      );
      return originalAdd(id);
    };

    await h.keys.start();

    expect(recorded).toEqual([true]);
  });

  it("claims the handover before it creates a device, so an older process that lists devices after it stops", async () => {
    const older = harness({});
    await older.keys.start();
    let claimedBeforeLogin = false;
    const newer = harness({ sharedWith: older, idBase: 100 });
    const originalAdd = newer.devices.add.bind(newer.devices);
    newer.devices.add = (id: string): Set<string> => {
      if (id.endsWith("-101") || id.endsWith("-102")) {
        claimedBeforeLogin =
          newer.state.value?.keys === "held" &&
          newer.state.value.chatDeviceId !== "brain-chat-2";
      }
      return originalAdd(id);
    };

    await newer.keys.start();

    expect(claimedBeforeLogin).toBe(true);
  });
});
