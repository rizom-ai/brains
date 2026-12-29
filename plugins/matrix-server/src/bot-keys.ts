import {
  otherLiveInstances,
  type InstanceRecords,
} from "@brains/utils/live-instances";
import {
  defineStateMachine,
  type StateMachine,
} from "@brains/utils/state-machine";
import { z } from "@brains/utils/zod";
import type { PersonSession } from "./person-sign-in";
import { writtenRecoveryKey } from "./recovery-key";
import { changeStored, type StoredValue } from "./stored-value";

/** Device ids the brain's bot uses for its keys and for chat, per start. */
const KEYS_DEVICE_PREFIX = "brain-keys-";
export const CHAT_DEVICE_PREFIX = "brain-chat-";

/** How long to wait for another start that is setting the keys up. */
const SETTING_UP_LOOK_MS = 2_000;

const settingUpSchema = z.object({
  keys: z.literal("setting-up"),
  recoveryKey: z.string().min(1),
  chatDeviceId: z.string().min(1),
});

/**
 * What the brain keeps for its bot's encryption:
 * - `setting-up`: the recovery key of keys that are being made, and the chat
 *   device of the start that makes them.
 * - `held`: the recovery key, the session of the bot's keys device, and the
 *   chat device of the newest start.
 * - `elsewhere`: only that another app set the bot's keys up, so the chat
 *   runs unencrypted.
 */
export const botKeysStateSchema: z.ZodDiscriminatedUnion<
  [
    z.ZodObject<{
      keys: z.ZodLiteral<"setting-up">;
      recoveryKey: z.ZodString;
      chatDeviceId: z.ZodString;
    }>,
    z.ZodObject<{
      keys: z.ZodLiteral<"held">;
      recoveryKey: z.ZodString;
      keysAccessToken: z.ZodString;
      chatDeviceId: z.ZodString;
    }>,
    z.ZodObject<{ keys: z.ZodLiteral<"elsewhere"> }>,
  ]
> = z.discriminatedUnion("keys", [
  settingUpSchema,
  z.object({
    keys: z.literal("held"),
    recoveryKey: z.string().min(1),
    keysAccessToken: z.string().min(1),
    chatDeviceId: z.string().min(1),
  }),
  z.object({ keys: z.literal("elsewhere") }),
]);

export type BotKeysState = z.output<typeof botKeysStateSchema>;
type ClaimedKeys = Exclude<BotKeysState, { keys: "elsewhere" }>;

/**
 * Whose the keys of the bot's account are. The recovery key is kept from
 * `setting-up` on, before the account gets keys, so a set-up that is
 * interrupted goes on with the next start. Keys that no recovery key held
 * here opens are `elsewhere`, unless a start of the brain made them.
 */
export const botKeysMachine: StateMachine<
  "none" | BotKeysState["keys"],
  "set-up" | "hold" | "leave"
> = defineStateMachine({
  name: "bot keys",
  initial: ["none"],
  states: ["none", "setting-up", "held", "elsewhere"],
  steps: {
    "set-up": { from: ["none", "elsewhere"], to: "setting-up" },
    hold: { from: ["setting-up", "held"], to: "held" },
    leave: { from: ["setting-up"], to: "elsewhere" },
  },
});

/** A running start of the brain, with the bot's devices it uses. */
export const botInstanceSchema: z.ZodObject<{
  beatAt: z.ZodNumber;
  deviceIds: z.ZodArray<z.ZodString>;
}> = z.object({
  /** When it last said that it runs. */
  beatAt: z.number(),
  deviceIds: z.array(z.string().min(1)),
});

export type BotInstance = z.output<typeof botInstanceSchema>;

/**
 * What the brain found and did on its bot's account:
 * - `created`: the account had no keys to go on with; the brain set up
 *   secret storage, cross-signing and key backup with its recovery key.
 * - `restored`: the recovery key opens the keys that exist; the brain's
 *   device took the cross-signing keys from secret storage.
 * - `elsewhere`: another app set the keys up; the brain holds nothing.
 */
export interface KeysOutcome {
  status: "created" | "restored" | "elsewhere";
}

/** The bot's keys device: it holds the cross-signing keys while it runs. */
export interface KeysDevice {
  stop(): void;
  crossSign(deviceId: string): Promise<void>;
}

export interface KeysToSetUp {
  session: PersonSession;
  /** The recovery key the brain keeps for its bot. */
  recoveryKey: string;
  /** Whether the account is known to have keys that the recovery key opens. */
  isHeld: boolean;
  /** Whether keys that it does not open are to be replaced, not left alone. */
  mayReplace: boolean;
}

export interface BotKeysDeps {
  store: StoredValue<BotKeysState>;
  /** The starts that run, each under its chat device's id. */
  instances: InstanceRecords<BotInstance> & {
    set(key: string, value: BotInstance): Promise<void>;
  };
  now(): number;
  wait(ms: number): Promise<void>;
  /** Sign the bot in with its password as the given device. */
  login(deviceId: string): Promise<PersonSession>;
  /** End a session; the homeserver removes its device with it. */
  logout(accessToken: string): Promise<void>;
  /** The devices that signed the account's cross-signing identity, if any. */
  identitySigners(): Promise<string[]>;
  setUpKeys(input: KeysToSetUp): Promise<{
    outcome: KeysOutcome;
    device: KeysDevice;
  }>;
  listDeviceIds(): Promise<string[]>;
  deleteDevice(deviceId: string): Promise<void>;
  newDeviceId(prefix: string): string;
  logger: {
    info(message: string, context?: Record<string, unknown>): void;
    warn(message: string, context?: Record<string, unknown>): void;
  };
}

/**
 * Encryption for the brain's chat bot. Matrix apps reject a device whose
 * keys change, and the chat's crypto lives in memory, so each start gives
 * the chat a fresh device: the bot's keys device, holding the cross-signing
 * keys restored with the recovery key, signs it once it appears, and the
 * devices of earlier starts are removed once those starts no longer run:
 * in a deploy the older one still answers with its chat device for a while.
 */
export class BotKeys {
  private readonly deps: BotKeysDeps;
  private keysDevice: KeysDevice | undefined;
  private chatDeviceId: string | undefined;
  private keysDeviceId: string | undefined;
  private chatSigned = false;
  /** This start's record among the running ones, from before its devices. */
  private instance: { key: string; deviceIds: string[] } | undefined;

  constructor(deps: BotKeysDeps) {
    this.deps = deps;
  }

  /** Prepare this start's chat device, or undefined to chat unencrypted. */
  async start(): Promise<
    { deviceId: string; recoveryKey: string } | undefined
  > {
    const { store } = this.deps;
    if ((await store.get())?.keys === "elsewhere" && !(await this.madeKeys()))
      return undefined;
    // During a deploy the previous process still runs. Claiming this start
    // in the shared state, before any device exists, tells it to stop
    // removing devices, so it never removes the ones made here.
    const chatDeviceId = this.deps.newDeviceId(CHAT_DEVICE_PREFIX);
    const keysDeviceId = this.deps.newDeviceId(KEYS_DEVICE_PREFIX);
    // Recorded first as well, so that no start ever finds one of these
    // devices without its owner.
    this.instance = {
      key: chatDeviceId,
      deviceIds: [chatDeviceId, keysDeviceId],
    };
    await this.beat();
    try {
      return await this.useKeys({ chatDeviceId, keysDeviceId });
    } catch (error) {
      // Its devices are not used: another start need not wait for this one.
      await this.retire();
      throw error;
    }
  }

  private async useKeys({
    chatDeviceId,
    keysDeviceId,
  }: {
    chatDeviceId: string;
    keysDeviceId: string;
  }): Promise<{ deviceId: string; recoveryKey: string } | undefined> {
    const claimed = await this.claim(chatDeviceId);
    const { recoveryKey } = claimed;
    const isHeld = claimed.keys === "held";
    if (isHeld)
      await this.deps.logout(claimed.keysAccessToken).catch(() => undefined);

    const session = await this.deps.login(keysDeviceId);
    const { outcome, device } = await this.deps.setUpKeys({
      session,
      recoveryKey,
      isHeld,
      mayReplace: !isHeld && (await this.madeKeys()),
    });
    if (outcome.status === "elsewhere") {
      device.stop();
      await this.deps.logout(session.accessToken).catch(() => undefined);
      await this.step(chatDeviceId, "leave");
      await this.retire();
      this.deps.logger.warn(
        "The Matrix bot's keys were set up elsewhere; its chat runs without encryption",
      );
      return undefined;
    }
    await this.step(chatDeviceId, "hold", {
      recoveryKey,
      keysAccessToken: session.accessToken,
      chatDeviceId,
    });
    this.keysDevice = device;
    this.keysDeviceId = session.deviceId;
    this.chatDeviceId = chatDeviceId;
    this.chatSigned = false;
    return { deviceId: chatDeviceId, recoveryKey };
  }

  /**
   * Make this start the one that has the bot's keys in hand. The keys of an
   * account are made by one start at a time: while another that runs is at
   * it, this one waits.
   */
  private async claim(chatDeviceId: string): Promise<ClaimedKeys> {
    const { store, wait } = this.deps;
    const before = await store.get();
    if (
      before?.keys === "setting-up" &&
      (await this.othersRunning(chatDeviceId)).some(
        ({ key }) => key === before.chatDeviceId,
      )
    ) {
      await wait(SETTING_UP_LOOK_MS);
      return this.claim(chatDeviceId);
    }
    const claimed: ClaimedKeys =
      before && before.keys !== "elsewhere"
        ? { ...before, chatDeviceId }
        : settingUpSchema.parse({
            keys: botKeysMachine.take(before?.keys ?? "none", "set-up"),
            recoveryKey: writtenRecoveryKey(),
            chatDeviceId,
          });
    return (await store.swap(before, claimed))
      ? claimed
      : this.claim(chatDeviceId);
  }

  /** Go on with what is kept, unless a newer start took the keys over. */
  private async step(
    chatDeviceId: string,
    step: "hold" | "leave",
    kept: Record<string, string> = {},
  ): Promise<void> {
    await changeStored(this.deps.store, (state) =>
      state.keys !== "elsewhere" && state.chatDeviceId === chatDeviceId
        ? botKeysStateSchema.parse({
            ...kept,
            keys: botKeysMachine.take(state.keys, step),
          })
        : undefined,
    );
  }

  /** Whether the account's keys were made by a start of the brain. */
  private async madeKeys(): Promise<boolean> {
    return (await this.deps.identitySigners()).some((deviceId) =>
      deviceId.startsWith(KEYS_DEVICE_PREFIX),
    );
  }

  private othersRunning(
    ownKey: string,
  ): Promise<{ key: string; value: BotInstance }[]> {
    return otherLiveInstances(this.deps.instances, {
      ownKey,
      keyPrefix: CHAT_DEVICE_PREFIX,
      now: this.deps.now(),
    });
  }

  /** This start uses no devices of the bot after all. */
  private async retire(): Promise<void> {
    const { instance } = this;
    this.instance = undefined;
    if (instance) await this.deps.instances.delete(instance.key);
  }

  /**
   * Say that this start runs and uses its devices. It goes on saying so after
   * a newer start took over, until the process ends.
   */
  async beat(): Promise<void> {
    if (!this.instance) return;
    const { key, deviceIds } = this.instance;
    await this.deps.instances.set(key, { beatAt: this.deps.now(), deviceIds });
  }

  /**
   * Remove the bot's chat and keys devices of starts that no longer run, and
   * sign this start's chat device once the chat has brought it up.
   */
  async maintain(): Promise<void> {
    const device = this.keysDevice;
    if (!device) return;
    // Listed before the state is read: a newer start claims the state before
    // it makes a device, so a device made by it is never in this list.
    const ids = await this.deps.listDeviceIds();
    const stored = await this.deps.store.get();
    if (stored?.keys !== "held" || stored.chatDeviceId !== this.chatDeviceId) {
      device.stop();
      this.keysDevice = undefined;
      this.deps.logger.info(
        "A newer start holds the Matrix bot's devices; this one stops tending them",
      );
      return;
    }
    const others = await this.othersRunning(stored.chatDeviceId);
    const inUse = new Set([
      this.chatDeviceId,
      this.keysDeviceId,
      ...others.flatMap(({ value }) => value.deviceIds),
    ]);
    const unused = ids.filter(
      (id) =>
        (id.startsWith(CHAT_DEVICE_PREFIX) ||
          id.startsWith(KEYS_DEVICE_PREFIX)) &&
        !inUse.has(id),
    );
    for (const id of unused) await this.deps.deleteDevice(id);
    if (
      !this.chatSigned &&
      this.chatDeviceId &&
      ids.includes(this.chatDeviceId)
    ) {
      await device.crossSign(this.chatDeviceId);
      this.chatSigned = true;
      this.deps.logger.info("Signed the Matrix bot's chat device", {
        deviceId: this.chatDeviceId,
      });
    }
  }
}
