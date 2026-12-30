import { KeyedSingleFlight } from "@brains/utils/serial-queue";
import {
  defineStateMachine,
  type StateMachine,
} from "@brains/utils/state-machine";
import { writeStored } from "@brains/utils/write-stored";
import { z } from "@brains/utils/zod";
import type { DeviceProcess } from "./devices/device-client";
import type { PendingApproval, RunningDeviceStatus } from "./devices/protocol";
import type { PersonSession } from "./person-sign-in";
import { writtenRecoveryKey } from "./recovery-key";

interface HeldKeys {
  matrixUserId: string;
  deviceId: string;
  accessToken: string;
  recoveryKey: string;
  /** Opens the device's store. Absent for a device that had none on disk. */
  storeKey?: string | undefined;
  /** The session of the device this one replaced, until it is logged out. */
  previousToken?: string | undefined;
}

/**
 * What the brain keeps for a person's Matrix account:
 * - `setting-up`: a device and the recovery key of keys that are being made.
 * - `held`: the same, once the account has those keys.
 * - `elsewhere`: another app set the keys up, so it leaves the account alone.
 */
export type PersonState =
  | ({ keys: "held" } & HeldKeys)
  | ({ keys: "setting-up" } & HeldKeys)
  | { keys: "elsewhere"; matrixUserId: string };

/**
 * Whose the keys of a person's account are. A device that is replaced takes
 * the recovery key along, so that says nothing new of the keys.
 */
export const personKeysMachine: StateMachine<
  PersonState["keys"],
  "hold" | "leave"
> = defineStateMachine({
  name: "person's Matrix keys",
  initial: ["setting-up"],
  states: ["setting-up", "held", "elsewhere"],
  steps: {
    hold: { from: ["setting-up", "held"], to: "held" },
    /** Another app made keys that the recovery key does not open. */
    leave: { from: ["setting-up", "held"], to: "elsewhere" },
  },
});

const heldKeysShape = {
  matrixUserId: z.string().min(1),
  deviceId: z.string().min(1),
  accessToken: z.string().min(1),
  recoveryKey: z.string().min(1),
  storeKey: z.string().min(1).optional(),
  previousToken: z.string().min(1).optional(),
};
export const personStateSchema: z.ZodType<PersonState, PersonState> =
  z.discriminatedUnion("keys", [
    z.object({ keys: z.literal("held"), ...heldKeysShape }),
    z.object({ keys: z.literal("setting-up"), ...heldKeysShape }),
    z.object({
      keys: z.literal("elsewhere"),
      matrixUserId: z.string().min(1),
    }),
  ]);

/** The fields of a person's state that are sealed at rest. */
export const PERSON_SECRETS: readonly string[] = [
  "recoveryKey",
  "accessToken",
  "storeKey",
  "previousToken",
];

type Device = Exclude<PersonState, { keys: "elsewhere" }> & {
  storeKey: string;
};

export interface PersonStateStore {
  get(userId: string): Promise<PersonState | null>;
  setIfNotExists(userId: string, value: PersonState): Promise<boolean>;
  /** Replace what is kept only while it still equals `expected`. */
  compareAndSet(
    userId: string,
    expected: PersonState,
    value: PersonState,
  ): Promise<boolean>;
  delete(userId: string): Promise<unknown>;
  /** Everyone the brain keeps something for. */
  userIds(): Promise<string[]>;
}

export interface PersonDevicesDeps {
  homeserverUrl: string;
  /** The brain's people; only active ones have a device that runs. */
  listPeople(): Promise<{ userId: string; status: string }[]>;
  /** Whether nobody at all is an answer, and not a failure to list them. */
  mayBeEmpty?: boolean | undefined;
  store: PersonStateStore;
  process: Pick<
    DeviceProcess,
    "status" | "open" | "close" | "remove" | "approve"
  >;
  signIn(userId: string): Promise<PersonSession>;
  /**
   * The recovery key of an account that nobody but the brain holds. It has to
   * be the same every time: such an account is let go and taken up again, and
   * then nobody is there to give the brain its keys. Otherwise a new one.
   */
  recoveryKeyOf?: ((userId: string) => Uint8Array) | undefined;
  /** End a device's session; the homeserver removes the device with it. */
  logout(accessToken: string): Promise<void>;
  now(): number;
  logger: {
    info(message: string, context?: Record<string, unknown>): void;
    warn(message: string, context?: Record<string, unknown>): void;
  };
  /** Told once of each device, when it first runs. */
  onStarted?: ((userId: string, session: PersonSession) => void) | undefined;
}

/** Why someone's device is left alone, for a while or for good. */
type Resting =
  { is: "elsewhere" } | { is: "failing"; count: number; retryAt: number };

class HeldBackError extends Error {
  constructor() {
    super("The crypto library failed on this device's data; it has to wait");
  }
}

/** How often the brain looks for people who came, went or were suspended. */
const PEOPLE_ROUND_MS = 60_000;

const RETRY_MS = 5_000;
const RETRY_CAP_MS = 5 * 60_000;

/** How long the devices may be away before the brain says so. */
const AWAY_LIMIT_MS = 60_000;
/** How often a person's device may fail to start before the brain says so. */
const FAILURE_LIMIT = 3;

/**
 * The brain's device on each person's Matrix account. The devices run in a
 * process of their own; this decides who has one, keeps what opens it, and
 * puts back what is missing, round after round:
 *
 * - a person without a device is signed in as one; the recovery key is kept
 *   before the account gets keys, so it cannot be lost on the way;
 * - a device whose store or session is gone, one that keeps ending the
 *   process, and one from before devices had a store, is replaced by a new
 *   one that takes the person's keys with the recovery key. The old one is
 *   removed once the new one runs;
 * - a store another process holds, as during a deploy, is waited for;
 * - a store of which it cannot be told whether it is still the one in use is
 *   left as it is, and the person counts as failing until that is settled;
 * - a person whose data ended the process is held back there for a while, and
 *   counts as failing until their device runs again.
 */
export class PersonDevices {
  private readonly deps: PersonDevicesDeps;
  private readonly starting = new KeyedSingleFlight<void>();
  private people: { userId: string; status: string }[] = [];
  private peopleListedAt = Number.NEGATIVE_INFINITY;
  private running: RunningDeviceStatus[] = [];
  private answeredAt: number;
  /** The Matrix account of each person whose device was started. */
  private readonly accounts = new Map<string, string>();
  /** The session `onStarted` was last told of, by person. */
  private readonly announced = new Map<string, string>();
  /** Those whose device is not started now, and why. */
  private readonly resting = new Map<string, Resting>();

  constructor(deps: PersonDevicesDeps) {
    this.deps = deps;
    this.answeredAt = deps.now();
  }

  /**
   * Look once at who should have a device and who has one, and see to the
   * difference. Resolves when that is done; the next round need not wait.
   * `anew` asks who there is, also when that was asked a moment ago.
   */
  async round({ anew = false }: { anew?: boolean } = {}): Promise<void> {
    if (anew) this.peopleListedAt = Number.NEGATIVE_INFINITY;
    try {
      this.running = await this.deps.process.status();
      this.answeredAt = this.deps.now();
    } catch {
      // The supervisor starts the process again; health says if it stays away.
      this.running = [];
      return;
    }
    await this.listPeople();
    await Promise.all(this.people.map((person) => this.tend(person)));
  }

  health(): { status: "healthy" | "degraded"; message: string } {
    if (this.deps.now() - this.answeredAt > AWAY_LIMIT_MS) {
      return {
        status: "degraded",
        message: "The process with people's Matrix devices does not answer",
      };
    }
    const failing = [...this.resting.values()].filter(
      (rest) => rest.is === "failing" && rest.count >= FAILURE_LIMIT,
    ).length;
    return failing > 0
      ? {
          status: "degraded",
          message: `${failing} of people's Matrix devices do not start`,
        }
      : {
          status: "healthy",
          message: `${this.running.length} of people's Matrix devices run`,
        };
  }

  /** Whether the brain can read and write as this person now. */
  runs(userId: string): boolean {
    return this.runningOf(userId) !== undefined;
  }

  /** The new device of the person's that waits for them, if one does. */
  pending(userId: string): PendingApproval | undefined {
    return this.runningOf(userId)?.pending;
  }

  /** The person says the emoji match: their new device is trusted. */
  confirm(userId: string, id: string): Promise<void> {
    return this.settle(userId, id, true);
  }

  /** The person says the emoji differ: their new device is refused. */
  decline(userId: string, id: string): Promise<void> {
    return this.settle(userId, id, false);
  }

  private async settle(
    userId: string,
    id: string,
    matches: boolean,
  ): Promise<void> {
    const device = this.runningOf(userId);
    if (device?.pending?.id !== id) throw new Error("No such device approval");
    const { matrixUserId } = device;
    if (!(await this.deps.process.approve({ matrixUserId, id, matches }))) {
      throw new Error("The device no longer waits for approval");
    }
    // Gone from the page at once, not a round later.
    this.running = this.running.map((one) =>
      one.matrixUserId === matrixUserId && one.pending?.id === id
        ? { ...one, pending: undefined }
        : one,
    );
  }

  private runningOf(userId: string): RunningDeviceStatus | undefined {
    const account = this.accounts.get(userId);
    return this.running.find(({ matrixUserId }) => matrixUserId === account);
  }

  private async listPeople(): Promise<void> {
    const now = this.deps.now();
    if (now - this.peopleListedAt < PEOPLE_ROUND_MS) return;
    // Rounds may overlap; only one of them looks at who left.
    this.peopleListedAt = now;
    try {
      this.people = await this.deps.listPeople();
    } catch (error) {
      this.peopleListedAt = Number.NEGATIVE_INFINITY;
      throw error;
    }
    // A brain always has someone; an empty list is no reason to delete keys.
    if (this.people.length === 0 && !this.deps.mayBeEmpty) return;
    const present = new Set(this.people.map(({ userId }) => userId));
    const gone = (await this.deps.store.userIds()).filter(
      (userId) => !present.has(userId),
    );
    await Promise.all(gone.map((userId) => this.forget(userId)));
  }

  private async tend(person: {
    userId: string;
    status: string;
  }): Promise<void> {
    const { userId } = person;
    const device = this.runningOf(userId);
    if (person.status !== "active") {
      if (device) await this.stop(userId, device.matrixUserId);
      return;
    }
    const failure = this.resting.get(userId);
    if (device || failure?.is === "elsewhere") return;
    if (failure && this.deps.now() < failure.retryAt) return;
    await this.starting.run(userId, async () => {
      try {
        await this.start(userId);
        if (this.resting.get(userId)?.is === "failing")
          this.resting.delete(userId);
      } catch (error) {
        const failed = (failure?.count ?? 0) + 1;
        // Whoever is held back has failed often enough to be mentioned.
        const count =
          error instanceof HeldBackError
            ? Math.max(failed, FAILURE_LIMIT)
            : failed;
        const wait = Math.min(RETRY_MS * 2 ** (count - 1), RETRY_CAP_MS);
        this.resting.set(userId, {
          is: "failing",
          count,
          retryAt: this.deps.now() + wait,
        });
        this.deps.logger.warn("Could not start a person's Matrix device", {
          error,
          userId,
        });
      }
    });
  }

  private async start(userId: string): Promise<void> {
    const state = await this.deps.store.get(userId);
    if (state?.keys === "elsewhere") {
      this.resting.set(userId, { is: "elsewhere" });
      return;
    }
    const device =
      state && hasStore(state) ? state : await this.newDevice(userId, state);
    if (!device) return;
    const status = await this.open(device);
    if (status !== "unusable" && status !== "signed-out") {
      return this.opened(userId, device, status);
    }
    this.deps.logger.info("Replacing a person's Matrix device", {
      userId,
      reason: status,
    });
    const replacement = await this.newDevice(userId, device);
    if (!replacement) return;
    const again = await this.open(replacement);
    if (again === "unusable" || again === "signed-out") {
      throw new Error(`The new device is ${again}`);
    }
    await this.opened(userId, replacement, again);
  }

  private open(device: Device): ReturnType<DeviceProcess["open"]> {
    const { matrixUserId, deviceId, accessToken, recoveryKey, storeKey } =
      device;
    return this.deps.process.open({
      homeserverUrl: this.deps.homeserverUrl,
      matrixUserId,
      deviceId,
      accessToken,
      recoveryKey,
      storeKey,
    });
  }

  private async opened(
    userId: string,
    device: Device,
    status: "running" | "busy" | "elsewhere" | "held-back",
  ): Promise<void> {
    if (status === "held-back") throw new HeldBackError();
    const { matrixUserId, deviceId, accessToken, previousToken } = device;
    // The brain before this one still runs it; the next round asks again.
    if (status === "busy") return;
    if (status === "elsewhere") {
      await this.logOut(accessToken);
      if (previousToken) await this.logOut(previousToken);
      await this.changeDevice(userId, device, ({ keys }) => ({
        keys: personKeysMachine.take(keys, "leave"),
        matrixUserId,
      }));
      this.resting.set(userId, { is: "elsewhere" });
      return;
    }
    const previousGone = !previousToken || (await this.logOut(previousToken));
    if (device.keys === "setting-up" || (previousToken && previousGone)) {
      await this.changeDevice(userId, device, (current) => ({
        ...current,
        keys: personKeysMachine.take(current.keys, "hold"),
        previousToken: previousGone ? undefined : previousToken,
      }));
    }
    this.accounts.set(userId, matrixUserId);
    this.running = [
      ...this.running.filter((one) => one.matrixUserId !== matrixUserId),
      { matrixUserId, deviceId, inSync: false },
    ];
    if (this.announced.get(userId) === accessToken) return;
    this.announced.set(userId, accessToken);
    this.deps.onStarted?.(userId, {
      userId: matrixUserId,
      deviceId,
      accessToken,
    });
  }

  /**
   * Sign the person in as a new device and keep what opens it. Nothing when
   * another process did so first; the next round then uses that one.
   */
  private async newDevice(
    userId: string,
    previous: Exclude<PersonState, { keys: "elsewhere" }> | null,
  ): Promise<Device | undefined> {
    const session = await this.deps.signIn(userId);
    const device: Device = {
      keys: previous?.keys ?? "setting-up",
      matrixUserId: session.userId,
      deviceId: session.deviceId,
      accessToken: session.accessToken,
      recoveryKey:
        previous?.recoveryKey ??
        writtenRecoveryKey(this.deps.recoveryKeyOf?.(userId)),
      storeKey: Buffer.from(
        crypto.getRandomValues(new Uint8Array(32)),
      ).toString("base64"),
      previousToken: previous?.accessToken,
    };
    if (previous) {
      // Only the last one is remembered, so one before it goes now.
      if (previous.previousToken) await this.logOut(previous.previousToken);
      if (await this.changeDevice(userId, previous, () => device))
        return device;
    } else if (await this.deps.store.setIfNotExists(userId, device)) {
      return device;
    }
    await this.logOut(session.accessToken);
    const theirs = await this.deps.store.get(userId);
    return theirs && theirs.keys !== "elsewhere" && hasStore(theirs)
      ? theirs
      : undefined;
  }

  /**
   * Change what is kept, while it still is of this device: another process
   * may have replaced it, and a person who is gone does not come back.
   */
  private async changeDevice(
    userId: string,
    { accessToken }: Pick<HeldKeys, "accessToken">,
    change: (current: Exclude<PersonState, { keys: "elsewhere" }>) => unknown,
  ): Promise<boolean> {
    const { outcome } = await writeStored(this.deps.store, userId, (current) =>
      current.keys !== "elsewhere" && current.accessToken === accessToken
        ? personStateSchema.parse(change(current))
        : undefined,
    );
    return outcome === "written";
  }

  private async stop(userId: string, matrixUserId: string): Promise<void> {
    try {
      await this.deps.process.close(matrixUserId);
    } catch (error) {
      this.deps.logger.warn("Could not stop a person's Matrix device", {
        error,
        userId,
      });
    }
  }

  /** The person is gone: so are their device, its store and their keys. */
  private async forget(userId: string): Promise<void> {
    try {
      const state = await this.deps.store.get(userId);
      if (state && state.keys !== "elsewhere") {
        await this.deps.process.remove(state.matrixUserId);
        await this.deps.logout(state.accessToken);
        if (state.previousToken) await this.deps.logout(state.previousToken);
      }
      await this.deps.store.delete(userId);
      this.accounts.delete(userId);
      this.announced.delete(userId);
      this.resting.delete(userId);
      this.deps.logger.info("Removed a former person's Matrix keys", {
        userId,
      });
    } catch (error) {
      // Kept until all of it is gone; the next round tries again.
      this.deps.logger.warn("Could not remove a former person's Matrix keys", {
        error,
        userId,
      });
    }
  }

  private async logOut(accessToken: string): Promise<boolean> {
    try {
      await this.deps.logout(accessToken);
      return true;
    } catch (error) {
      this.deps.logger.warn("Could not log a Matrix device out", { error });
      return false;
    }
  }
}

function hasStore<T extends { storeKey?: string | undefined }>(
  state: T,
): state is T & { storeKey: string } {
  return state.storeKey !== undefined;
}
