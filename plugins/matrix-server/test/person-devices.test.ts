import { describe, expect, it } from "bun:test";
import { PersonDevices, type PersonState } from "../src/person-devices";
import type { PersonKeysOutcome } from "../src/person-keys";
import type { PersonSession } from "../src/person-sign-in";

interface Harness {
  devices: PersonDevices;
  state: Map<string, PersonState>;
  signedIn: string[];
  setUps: { userId: string; recoveryKey: string | undefined }[];
  loggedOut: string[];
  stopped: string[];
  warnings: string[];
}

function harness(options: {
  people: { userId: string; status: string }[];
  state?: Record<string, PersonState>;
  outcome?: (userId: string) => PersonKeysOutcome;
  failFor?: string;
}): Harness {
  const state = new Map(Object.entries(options.state ?? {}));
  const signedIn: string[] = [];
  const setUps: Harness["setUps"] = [];
  const loggedOut: string[] = [];
  const stopped: string[] = [];
  const warnings: string[] = [];
  let counter = 0;
  const devices = new PersonDevices({
    listPeople: async (): Promise<{ userId: string; status: string }[]> =>
      options.people,
    store: {
      get: async (key): Promise<PersonState | null> => state.get(key) ?? null,
      set: async (key, value): Promise<void> => {
        state.set(key, value);
      },
    },
    signIn: async (userId): Promise<PersonSession> => {
      if (userId === options.failFor) throw new Error("homeserver down");
      signedIn.push(userId);
      counter += 1;
      return {
        userId: `@${userId}:brain.example.com`,
        accessToken: `token-${userId}-${counter}`,
        deviceId: `DEV${counter}`,
      };
    },
    setUpKeys: async ({
      session,
      recoveryKey,
    }): Promise<{ outcome: PersonKeysOutcome; device: { stop(): void } }> => {
      const userId = session.userId.slice(1).split(":")[0] ?? "";
      setUps.push({ userId, recoveryKey });
      return {
        outcome: options.outcome?.(userId) ?? {
          status: "created",
          recoveryKey: `key-${userId}`,
        },
        device: { stop: (): void => void stopped.push(session.accessToken) },
      };
    },
    logout: async (accessToken): Promise<void> => {
      loggedOut.push(accessToken);
    },
    logger: {
      info: (): void => undefined,
      warn: (message): void => void warnings.push(message),
    },
  });
  return { devices, state, signedIn, setUps, loggedOut, stopped, warnings };
}

describe("PersonDevices", () => {
  it("sets up each active person once and keeps their recovery key", async () => {
    const h = harness({
      people: [
        { userId: "ada", status: "active" },
        { userId: "bob", status: "suspended" },
      ],
    });

    await h.devices.ensureAll();
    await h.devices.ensureAll();

    expect(h.signedIn).toEqual(["ada"]);
    expect(h.state.get("ada")).toEqual({
      matrixUserId: "@ada:brain.example.com",
      deviceId: "DEV1",
      accessToken: "token-ada-1",
      keys: "held",
      recoveryKey: "key-ada",
    });
  });

  it("after a restart, signs the previous device out and restores with the held key", async () => {
    const h = harness({
      people: [{ userId: "ada", status: "active" }],
      outcome: () => ({ status: "restored" }),
      state: {
        ada: {
          matrixUserId: "@ada:brain.example.com",
          deviceId: "OLD",
          accessToken: "old-token",
          keys: "held",
          recoveryKey: "key-ada",
        },
      },
    });

    await h.devices.ensureAll();

    expect(h.loggedOut).toEqual(["old-token"]);
    expect(h.setUps).toEqual([{ userId: "ada", recoveryKey: "key-ada" }]);
    expect(h.state.get("ada")).toMatchObject({
      deviceId: "DEV1",
      accessToken: "token-ada-1",
      recoveryKey: "key-ada",
    });
  });

  it("leaves an account whose keys another app set up, and does not come back to it", async () => {
    const h = harness({
      people: [{ userId: "ada", status: "active" }],
      outcome: () => ({ status: "elsewhere" }),
    });

    await h.devices.ensureAll();

    expect(h.stopped).toEqual(["token-ada-1"]);
    expect(h.loggedOut).toEqual(["token-ada-1"]);
    expect(h.state.get("ada")).toEqual({
      matrixUserId: "@ada:brain.example.com",
      keys: "elsewhere",
    });

    const restarted = harness({
      people: [{ userId: "ada", status: "active" }],
      state: {
        ada: h.state.get("ada") ?? { matrixUserId: "", keys: "elsewhere" },
      },
    });
    await restarted.devices.ensureAll();
    expect(restarted.signedIn).toEqual([]);
  });

  it("keeps going for others when one person's set-up fails, and tries again later", async () => {
    const h = harness({
      people: [
        { userId: "ada", status: "active" },
        { userId: "bob", status: "active" },
      ],
      failFor: "ada",
    });

    await h.devices.ensureAll();

    expect(h.signedIn).toEqual(["bob"]);
    expect(h.warnings).toEqual(["Could not set up Matrix keys for a person"]);
    expect(h.state.has("ada")).toBe(false);
  });
});
