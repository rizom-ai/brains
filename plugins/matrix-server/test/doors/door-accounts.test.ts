import { expect, it } from "bun:test";
import type {
  OpenDevice,
  OpenedStatus,
  RunningDeviceStatus,
} from "../../src/devices/protocol";
import {
  channelAccount,
  DoorAccounts,
  writerAccount,
} from "../../src/doors/door-accounts";
import type { PersonState } from "../../src/person-devices";

const ACCOUNT = channelAccount("discord", "1001");

it("takes an account up again after it was let go", async () => {
  const kept = new Map<string, PersonState>();
  const running = new Map<string, RunningDeviceStatus>();
  /** The homeserver keeps an account's keys when its device is removed. */
  const locked = new Map<string, string>();
  let now = 0;
  let signIns = 0;
  const accounts = new DoorAccounts({
    homeserverUrl: "http://homeserver",
    serverName: "brain",
    registrationToken: "secret",
    wanted: async (): Promise<[]> => [],
    now: (): number => now,
    wait: async (ms): Promise<void> => {
      now += ms;
    },
    logger: { info: (): void => undefined, warn: (): void => undefined },
    logout: async (): Promise<void> => undefined,
    fetch: async (): Promise<Response> => {
      signIns += 1;
      return Response.json({
        user_id: accounts.idOf(ACCOUNT),
        access_token: `token${signIns}`,
        device_id: `DEVICE${signIns}`,
      });
    },
    store: {
      get: async (id): Promise<PersonState | null> => kept.get(id) ?? null,
      compareAndSet: async (id, expected, value): Promise<boolean> => {
        if (!Bun.deepEquals(kept.get(id), expected)) return false;
        kept.set(id, value);
        return true;
      },
      setIfNotExists: async (id, value): Promise<boolean> => {
        if (kept.has(id)) return false;
        kept.set(id, value);
        return true;
      },
      delete: async (id): Promise<boolean> => kept.delete(id),
      userIds: async (): Promise<string[]> => [...kept.keys()],
    },
    process: {
      status: async (): Promise<RunningDeviceStatus[]> => [...running.values()],
      open: async (input: OpenDevice): Promise<OpenedStatus> => {
        const { matrixUserId, deviceId, recoveryKey } = input;
        const lock = locked.get(matrixUserId) ?? recoveryKey;
        if (lock !== recoveryKey) return "elsewhere";
        locked.set(matrixUserId, recoveryKey);
        running.set(matrixUserId, { matrixUserId, deviceId, inSync: true });
        return "running";
      },
      close: async (id): Promise<void> => void running.delete(id),
      remove: async (id): Promise<void> => void running.delete(id),
      approve: async (): Promise<boolean> => false,
    },
  });
  const first = await accounts.ready(ACCOUNT, "#team on Discord");
  now += 60_000;
  await accounts.round();
  expect(kept.size).toBe(0);
  expect(await accounts.ready(ACCOUNT, "#team on Discord")).toMatchObject({
    matrixUserId: first.matrixUserId,
  });
  expect(locked.size).toBe(1);
});

it("names Slack's accounts as a homeserver allows", () => {
  expect(channelAccount("slack", "C0TEAM0001")).toBe("_door_slack_cc0team0001");
  expect(writerAccount("slack", "U0INES0001")).toBe("_door_slack_u0ines0001");
});
