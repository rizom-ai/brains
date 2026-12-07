import { describe, expect, it } from "bun:test";
import { BotKeys, type BotKeysState } from "../src/bot-keys";
import type { PersonKeysOutcome } from "../src/person-keys";
import type { PersonSession } from "../src/person-sign-in";

interface Harness {
  keys: BotKeys;
  state: { value: BotKeysState | null };
  devices: Set<string>;
  loggedOut: string[];
  deleted: string[];
  crossSigned: string[];
  setUps: (string | undefined)[];
}

function harness(options: {
  state?: BotKeysState | null;
  outcome?: PersonKeysOutcome;
  devices?: string[];
  /** The state and devices of another process on the same homeserver. */
  sharedWith?: Harness;
  /** Distinguishes this process's device ids from another's. */
  idBase?: number;
}): Harness {
  const state = options.sharedWith?.state ?? { value: options.state ?? null };
  const devices = options.sharedWith?.devices ?? new Set(options.devices ?? []);
  const loggedOut: string[] = [];
  const deleted: string[] = [];
  const crossSigned: string[] = [];
  const setUps: (string | undefined)[] = [];
  let counter = options.idBase ?? 0;
  const keys = new BotKeys({
    store: {
      get: async (): Promise<BotKeysState | null> => state.value,
      set: async (value): Promise<void> => {
        state.value = value;
      },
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
    setUpKeys: async ({
      recoveryKey,
    }): Promise<{
      outcome: PersonKeysOutcome;
      device: { stop(): void; crossSign(deviceId: string): Promise<void> };
    }> => {
      setUps.push(recoveryKey);
      return {
        outcome: options.outcome ?? {
          status: "created",
          recoveryKey: "BOT KEY",
        },
        device: {
          stop: (): void => undefined,
          crossSign: async (deviceId): Promise<void> => {
            crossSigned.push(deviceId);
          },
        },
      };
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
  return { keys, state, devices, loggedOut, deleted, crossSigned, setUps };
}

describe("BotKeys", () => {
  it("sets up the bot's keys once and hands the chat a fresh device with the recovery key", async () => {
    const h = harness({});

    const chat = await h.keys.start();

    expect(chat).toEqual({ deviceId: "brain-chat-1", recoveryKey: "BOT KEY" });
    expect(h.state.value).toEqual({
      keys: "held",
      recoveryKey: "BOT KEY",
      keysAccessToken: "token-brain-keys-2",
      chatDeviceId: "brain-chat-1",
    });
  });

  it("on a later start signs the old keys device out, restores the keys and hands out a new chat device", async () => {
    const h = harness({
      outcome: { status: "restored" },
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
    expect(h.setUps).toEqual(["BOT KEY"]);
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
    const h = harness({ outcome: { status: "elsewhere" } });

    expect(await h.keys.start()).toBeUndefined();
    expect(h.state.value).toEqual({ keys: "elsewhere" });
    expect(h.loggedOut).toEqual(["token-brain-keys-2"]);

    const again = harness({ state: { keys: "elsewhere" } });
    expect(await again.keys.start()).toBeUndefined();
    expect(again.setUps).toEqual([]);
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
