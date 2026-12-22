import { z } from "@brains/utils/zod";
import type { PersonKeysOutcome } from "./person-keys";
import type { PersonSession } from "./person-sign-in";

/**
 * What the brain keeps for a person's Matrix account: its own device's
 * session and the recovery key, while it holds the keys; or only that
 * another app set them up, so it leaves the account alone.
 */
export const personStateSchema: z.ZodDiscriminatedUnion<
  [
    z.ZodObject<{
      keys: z.ZodLiteral<"held">;
      matrixUserId: z.ZodString;
      deviceId: z.ZodString;
      accessToken: z.ZodString;
      recoveryKey: z.ZodString;
    }>,
    z.ZodObject<{
      keys: z.ZodLiteral<"elsewhere">;
      matrixUserId: z.ZodString;
    }>,
  ]
> = z.discriminatedUnion("keys", [
  z.object({
    keys: z.literal("held"),
    matrixUserId: z.string().min(1),
    deviceId: z.string().min(1),
    accessToken: z.string().min(1),
    recoveryKey: z.string().min(1),
  }),
  z.object({
    keys: z.literal("elsewhere"),
    matrixUserId: z.string().min(1),
  }),
]);

export type PersonState = z.output<typeof personStateSchema>;

/** The brain's device on a person's account, while it runs. */
export interface RunningDevice {
  stop(): void;
}

export interface PersonDevicesDeps {
  /** The brain's people; only active ones get a device. */
  listPeople(): Promise<{ userId: string; status: string }[]>;
  store: {
    get(userId: string): Promise<PersonState | null>;
    set(userId: string, value: PersonState): Promise<void>;
  };
  signIn(userId: string): Promise<PersonSession>;
  setUpKeys(input: {
    session: PersonSession;
    recoveryKey?: string | undefined;
  }): Promise<{ outcome: PersonKeysOutcome; device: RunningDevice }>;
  /** End a device's session; the homeserver removes the device with it. */
  logout(accessToken: string): Promise<void>;
  logger: {
    info(message: string, context?: Record<string, unknown>): void;
    warn(message: string, context?: Record<string, unknown>): void;
  };
  /** Told of each device the brain starts on a person's account. */
  onStarted?:
    | ((userId: string, device: RunningDevice, session: PersonSession) => void)
    | undefined;
}

/**
 * The brain's device on each person's Matrix account. A device lives as
 * long as the brain runs; on the next start the brain signs the old one out
 * and takes its place, restoring the person's keys with the held recovery
 * key, so a person's device list holds one "your brain" at a time.
 */
export class PersonDevices {
  private readonly deps: PersonDevicesDeps;
  private readonly running = new Map<string, RunningDevice>();

  constructor(deps: PersonDevicesDeps) {
    this.deps = deps;
  }

  /** Make sure every active person has the brain's device, in turn. */
  async ensureAll(): Promise<void> {
    const people = await this.deps.listPeople();
    for (const person of people) {
      if (person.status !== "active" || this.running.has(person.userId)) {
        continue;
      }
      try {
        await this.ensure(person.userId);
      } catch (error) {
        // The homeserver may be starting; the next round tries again.
        this.deps.logger.warn("Could not set up Matrix keys for a person", {
          error,
          userId: person.userId,
        });
      }
    }
  }

  private async ensure(userId: string): Promise<void> {
    const held = await this.deps.store.get(userId);
    if (held?.keys === "elsewhere") return;
    if (held) await this.deps.logout(held.accessToken).catch(() => undefined);

    const session = await this.deps.signIn(userId);
    const { outcome, device } = await this.deps.setUpKeys({
      session,
      recoveryKey: held?.recoveryKey,
    });

    if (outcome.status === "elsewhere") {
      device.stop();
      await this.deps.logout(session.accessToken).catch(() => undefined);
      await this.deps.store.set(userId, {
        keys: "elsewhere",
        matrixUserId: session.userId,
      });
      return;
    }

    const recoveryKey =
      outcome.status === "created" ? outcome.recoveryKey : held?.recoveryKey;
    if (!recoveryKey) {
      device.stop();
      throw new Error("Restored keys without a held recovery key");
    }
    await this.deps.store.set(userId, {
      keys: "held",
      matrixUserId: session.userId,
      deviceId: session.deviceId,
      accessToken: session.accessToken,
      recoveryKey,
    });
    this.running.set(userId, device);
    this.deps.onStarted?.(userId, device, session);
    if (outcome.status === "created") {
      this.deps.logger.info("Set up Matrix keys for a person", { userId });
    }
  }
}
