import { describe, expect, it } from "bun:test";
import {
  PersonDevices,
  personStateSchema,
  type PersonState,
} from "../src/person-devices";
import type { PersonSession } from "../src/person-sign-in";
import type {
  OpenDevice,
  OpenedStatus,
  RunningDeviceStatus,
} from "../src/devices/protocol";

interface Person {
  userId: string;
  status: string;
}
type Held = Extract<PersonState, { keys: "held" }>;

/** The device process and the homeserver, as far as this needs them. */
class World {
  people: Person[] = [];
  now = 1_000_000;
  readonly state = new Map<string, PersonState>();
  readonly running = new Map<string, RunningDeviceStatus>();
  readonly events: string[] = [];
  readonly opened: OpenDevice[] = [];
  /** What opening a device answers; `running` unless a test says otherwise. */
  answer: (input: OpenDevice) => OpenedStatus | Error = () => "running";
  processUp = true;
  signInFails = false;
  logoutFails = false;
  private signIns = 0;
  readonly devices: PersonDevices;

  constructor(state: Record<string, PersonState> = {}) {
    for (const [userId, value] of Object.entries(state)) {
      this.state.set(userId, value);
    }
    this.devices = new PersonDevices({
      homeserverUrl: "http://homeserver",
      now: (): number => this.now,
      listPeople: async (): Promise<Person[]> => this.people,
      store: {
        get: async (userId): Promise<PersonState | null> =>
          this.state.get(userId) ?? null,
        compareAndSet: async (userId, expected, value): Promise<boolean> => {
          if (!Bun.deepEquals(this.state.get(userId), expected)) return false;
          this.state.set(userId, personStateSchema.parse(value));
          return true;
        },
        setIfNotExists: async (userId, value): Promise<boolean> => {
          if (this.state.has(userId)) return false;
          this.state.set(userId, personStateSchema.parse(value));
          return true;
        },
        delete: async (userId): Promise<boolean> => this.state.delete(userId),
        userIds: async (): Promise<string[]> => [...this.state.keys()],
      },
      process: {
        status: async (): Promise<RunningDeviceStatus[]> => {
          this.requireProcess();
          return [...this.running.values()];
        },
        open: async (input): Promise<OpenedStatus> => {
          this.requireProcess();
          this.opened.push(input);
          this.events.push(`open ${input.deviceId}`);
          const answer = this.answer(input);
          if (answer instanceof Error) throw answer;
          if (answer === "running") {
            this.running.set(input.matrixUserId, {
              matrixUserId: input.matrixUserId,
              deviceId: input.deviceId,
              inSync: true,
            });
          }
          return answer;
        },
        close: async (matrixUserId): Promise<void> => {
          this.events.push(`close ${matrixUserId}`);
          this.running.delete(matrixUserId);
        },
        remove: async (matrixUserId): Promise<void> => {
          this.requireProcess();
          this.events.push(`remove ${matrixUserId}`);
          this.running.delete(matrixUserId);
        },
        approve: async ({ id, matches }): Promise<boolean> => {
          this.events.push(`approve ${id} ${matches}`);
          return id === "waiting";
        },
      },
      signIn: async (userId): Promise<PersonSession> => {
        if (this.signInFails) throw new Error("homeserver down");
        this.signIns += 1;
        this.events.push(`sign in ${userId}`);
        return {
          userId: `@${userId}:brain`,
          deviceId: `NEW${this.signIns}`,
          accessToken: `token${this.signIns}`,
        };
      },
      logout: async (accessToken): Promise<void> => {
        if (this.logoutFails) throw new Error("homeserver down");
        this.events.push(`log out ${accessToken}`);
      },
      onStarted: (userId, session): void =>
        void this.events.push(`started ${userId} ${session.accessToken}`),
      logger: {
        info: (): void => undefined,
        warn: (): void => undefined,
      },
    });
  }

  held(userId: string): Held {
    const state = this.state.get(userId);
    if (state?.keys !== "held") throw new Error(`Is ${state?.keys}`);
    return state;
  }

  private requireProcess(): void {
    if (!this.processUp) throw new Error("connection refused");
  }
}

const active = (...userIds: string[]): Person[] =>
  userIds.map((userId) => ({ userId, status: "active" }));

/** As the release before this one left it: no store on disk. */
const fromBefore: PersonState = {
  keys: "held",
  matrixUserId: "@ada:brain",
  deviceId: "OLD",
  accessToken: "old token",
  recoveryKey: "ada's recovery key",
};
const inUse: PersonState = {
  ...fromBefore,
  deviceId: "MINE",
  accessToken: "my token",
  storeKey: "c3RvcmUga2V5",
};

describe("the brain's devices on people's accounts", () => {
  it("gives each active person one, with a recovery key and a store key of their own", async () => {
    const world = new World();
    world.people = [
      ...active("ada", "eve"),
      { userId: "bob", status: "suspended" },
    ];
    await world.devices.round();
    await world.devices.round();

    expect([...world.running.keys()].sort()).toEqual([
      "@ada:brain",
      "@eve:brain",
    ]);
    expect(world.opened).toHaveLength(2);
    const [ada, eve] = [world.held("ada"), world.held("eve")];
    expect(ada.recoveryKey).not.toBe(eve.recoveryKey);
    expect(ada.storeKey).not.toBe(eve.storeKey);
    expect(Buffer.from(ada.storeKey ?? "", "base64")).toHaveLength(32);
    expect(
      world.events.filter((event) => event.startsWith("started")),
    ).toHaveLength(2);
  });

  it("starts them together, not one by one", async () => {
    const world = new World();
    world.people = active("ada", "bob", "eve");
    await world.devices.round();
    const firstOpen = world.events.findIndex((event) =>
      event.startsWith("started"),
    );
    const opens = world.events
      .slice(0, firstOpen)
      .filter((event) => event.startsWith("open"));
    expect(opens).toHaveLength(3);
  });

  it("keeps the recovery key before the account gets keys, and shows it only then", async () => {
    const world = new World();
    world.people = active("ada");
    world.answer = (): Error => new Error("crashed halfway");
    await world.devices.round();
    const halfway = world.state.get("ada");
    expect(halfway?.keys).toBe("setting-up");

    world.answer = (): OpenedStatus => "running";
    world.now += 60_000;
    await world.devices.round();
    if (halfway?.keys !== "setting-up") throw new Error("Not kept");
    expect(world.held("ada").recoveryKey).toBe(halfway.recoveryKey);
    expect(world.held("ada").deviceId).toBe(halfway.deviceId);
  });

  it("leaves the device that another process put in place of this one", async () => {
    const world = new World({ ada: inUse });
    world.people = active("ada");
    const theirs: PersonState = {
      ...inUse,
      deviceId: "THEIRS",
      accessToken: "their token",
    };
    world.answer = ({ deviceId }): OpenedStatus => {
      if (deviceId !== "MINE") return "busy";
      world.state.set("ada", theirs);
      return "unusable";
    };
    await world.devices.round();
    expect(world.state.get("ada")).toEqual(theirs);
    // The one signed in for nothing goes again.
    expect(world.events).toContain("log out token1");
    expect(world.opened.at(-1)?.deviceId).toBe("THEIRS");
  });

  it("opens the same device again after a restart, without signing in", async () => {
    const world = new World({ ada: inUse });
    world.people = active("ada");
    await world.devices.round();
    expect(world.events).toEqual(["open MINE", "started ada my token"]);
    expect(world.opened[0]).toMatchObject({
      storeKey: "c3RvcmUga2V5",
      recoveryKey: "ada's recovery key",
    });
  });

  it("replaces the device of the release before, and removes the old one only once the new one runs", async () => {
    const world = new World({ ada: fromBefore });
    world.people = active("ada");
    world.answer = (): Error => new Error("not yet");
    await world.devices.round();
    expect(world.events).not.toContain("log out old token");
    expect(world.held("ada").recoveryKey).toBe("ada's recovery key");

    world.answer = (): OpenedStatus => "running";
    world.now += 60_000;
    await world.devices.round();
    expect(world.events).toEqual([
      "sign in ada",
      "open NEW1",
      "open NEW1",
      "log out old token",
      "started ada token1",
    ]);
    expect(world.held("ada")).toMatchObject({
      deviceId: "NEW1",
      recoveryKey: "ada's recovery key",
    });
    expect(world.held("ada").previousToken).toBeUndefined();
  });

  it("remembers an old device it could not remove, and removes it at the next start", async () => {
    const world = new World({ ada: fromBefore });
    world.people = active("ada");
    world.logoutFails = true;
    await world.devices.round();
    expect(world.running.size).toBe(1);
    expect(world.held("ada").previousToken).toBe("old token");

    const next = new World({ ada: world.held("ada") });
    next.people = active("ada");
    await next.devices.round();
    expect(next.events).toContain("log out old token");
    expect(next.held("ada").previousToken).toBeUndefined();
  });

  for (const lost of ["unusable", "signed-out"] as const) {
    it(`makes a new device with the same recovery key when the old is ${lost}`, async () => {
      const world = new World({ ada: inUse });
      world.people = active("ada");
      world.answer = ({ deviceId }): OpenedStatus =>
        deviceId === "MINE" ? lost : "running";
      await world.devices.round();
      expect(world.held("ada")).toMatchObject({
        deviceId: "NEW1",
        recoveryKey: "ada's recovery key",
      });
      expect(world.held("ada").storeKey).not.toBe("c3RvcmUga2V5");
      expect(world.events).toContain("log out my token");
    });
  }

  it("waits for the brain before it, during a deploy, and takes over when it is gone", async () => {
    const world = new World({ ada: inUse });
    world.people = active("ada");
    world.answer = (): OpenedStatus => "busy";
    await world.devices.round();
    await world.devices.round();
    expect(world.devices.health().status).toBe("healthy");
    expect(world.events).toEqual(["open MINE", "open MINE"]);

    world.answer = (): OpenedStatus => "running";
    await world.devices.round();
    expect(world.events.at(-1)).toBe("started ada my token");
  });

  it("opens everyone again after the process with the devices was restarted", async () => {
    const world = new World({ ada: inUse });
    world.people = active("ada");
    await world.devices.round();
    world.running.clear();
    world.processUp = false;
    await world.devices.round();
    world.processUp = true;
    await world.devices.round();
    expect(world.events).toEqual([
      "open MINE",
      "started ada my token",
      "open MINE",
    ]);
  });

  it("leaves an account whose keys another app set up, and does not come back to it", async () => {
    const world = new World();
    world.people = active("ada");
    world.answer = (): OpenedStatus => "elsewhere";
    await world.devices.round();
    await world.devices.round();
    expect(world.state.get("ada")).toEqual({
      keys: "elsewhere",
      matrixUserId: "@ada:brain",
    });
    expect(world.events).toEqual([
      "sign in ada",
      "open NEW1",
      "log out token1",
    ]);
  });

  it("does not take the place of a person another start is setting up", async () => {
    const world = new World();
    world.people = active("ada");
    const claimed: PersonState = {
      ...inUse,
      keys: "setting-up",
      storeKey: "a2V5",
    };
    // The other start's row appears while this one signs in.
    const { events } = world;
    const push = events.push.bind(events);
    events.push = (...added): number => {
      if (added[0] === "sign in ada") world.state.set("ada", claimed);
      return push(...added);
    };
    await world.devices.round();
    expect(events).toContain("log out token1");
    expect(world.opened.map(({ deviceId }) => deviceId)).toEqual(["MINE"]);
  });

  it("stops a suspended person's device and keeps their keys", async () => {
    const world = new World({ ada: inUse });
    world.people = active("ada");
    await world.devices.round();
    world.people = [{ userId: "ada", status: "suspended" }];
    world.now += 60_000;
    await world.devices.round();
    expect(world.running.size).toBe(0);
    expect(world.held("ada").recoveryKey).toBe("ada's recovery key");

    world.people = active("ada");
    world.now += 60_000;
    await world.devices.round();
    expect(world.running.size).toBe(1);
  });

  it("removes everything of a person who was removed", async () => {
    const world = new World({
      ada: inUse,
      eve: { ...inUse, matrixUserId: "@eve:brain" },
    });
    world.people = active("ada", "eve");
    await world.devices.round();
    world.people = active("eve");
    world.now += 60_000;
    // The homeserver has to be told, so this waits until it is back.
    world.logoutFails = true;
    await world.devices.round();
    expect(world.state.has("ada")).toBe(true);
    world.logoutFails = false;
    world.now += 60_000;
    await world.devices.round();
    expect(world.events).toContain("remove @ada:brain");
    expect(world.events).toContain("log out my token");
    expect([...world.state.keys()]).toEqual(["eve"]);
    expect([...world.running.keys()]).toEqual(["@eve:brain"]);
  });

  it("removes no one when it is told of nobody at all", async () => {
    const world = new World({ ada: inUse });
    world.people = [];
    await world.devices.round();
    expect(world.state.has("ada")).toBe(true);
  });

  it("tries a person it could not start again, ever less often", async () => {
    const world = new World();
    world.people = active("ada");
    world.signInFails = true;
    await world.devices.round();
    world.signInFails = false;
    await world.devices.round();
    expect(world.events).toEqual([]);
    world.now += 60_000;
    await world.devices.round();
    expect(world.running.size).toBe(1);
  });

  it("says at once that someone is held back, and goes on asking for them", async () => {
    const world = new World({ ada: inUse });
    world.people = active("ada", "bob");
    world.answer = ({ matrixUserId }): OpenedStatus =>
      matrixUserId === "@ada:brain" ? "held-back" : "running";
    await world.devices.round();
    expect([...world.running.keys()]).toEqual(["@bob:brain"]);
    expect(world.devices.health()).toEqual({
      status: "degraded",
      message: "1 of people's Matrix devices do not start",
    });
    expect(world.held("ada")).toEqual(inUse);

    world.answer = (): OpenedStatus => "running";
    world.now += 60_000;
    await world.devices.round();
    expect([...world.running.keys()].sort()).toEqual([
      "@ada:brain",
      "@bob:brain",
    ]);
    expect(world.devices.health().status).toBe("healthy");
  });

  it("says when the devices do not run", async () => {
    const world = new World();
    world.people = active("ada");
    world.processUp = false;
    await world.devices.round();
    expect(world.devices.health().status).toBe("healthy");
    world.now += 2 * 60_000;
    await world.devices.round();
    expect(world.devices.health().status).toBe("degraded");

    world.processUp = true;
    world.people = active("ada", "bob");
    world.signInFails = true;
    for (const _ of Array(4)) {
      world.now += 10 * 60_000;
      await world.devices.round();
    }
    expect(world.devices.health()).toEqual({
      status: "degraded",
      message: "2 of people's Matrix devices do not start",
    });
    world.signInFails = false;
    world.now += 10 * 60_000;
    await world.devices.round();
    expect(world.devices.health().status).toBe("healthy");
  });

  it("shows and settles the new device that waits for a person", async () => {
    const world = new World({ ada: inUse });
    world.people = active("ada");
    await world.devices.round();
    expect(world.devices.pending("ada")).toBeUndefined();
    const waiting = {
      id: "waiting",
      deviceId: "PHONE",
      emoji: [{ symbol: "🐟", name: "Fish" }],
    };
    world.running.set("@ada:brain", {
      matrixUserId: "@ada:brain",
      deviceId: "MINE",
      inSync: true,
      pending: waiting,
    });
    await world.devices.round();
    expect(world.devices.pending("ada")).toEqual(waiting);
    expect(world.devices.pending("eve")).toBeUndefined();

    await world.devices.confirm("ada", "waiting");
    expect(world.events).toContain("approve waiting true");
    expect(world.devices.pending("ada")).toBeUndefined();
    await world.devices.decline("ada", "gone").then(
      () => expect.unreachable(),
      () => undefined,
    );
    await world.devices.confirm("eve", "waiting").then(
      () => expect.unreachable(),
      () => undefined,
    );
  });
});
