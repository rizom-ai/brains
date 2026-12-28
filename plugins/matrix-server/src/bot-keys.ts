import {
  otherLiveInstances,
  type InstanceRecords,
} from "@brains/utils/live-instances";
import { z } from "@brains/utils/zod";
import type { PersonSession } from "./person-sign-in";

/** Device ids the brain's bot uses for its keys and for chat, per start. */
const KEYS_DEVICE_PREFIX = "brain-keys-";
export const CHAT_DEVICE_PREFIX = "brain-chat-";

/**
 * What the brain keeps for its bot's encryption: the recovery key, the
 * session of its keys device, and the chat device of this start; or only
 * that another app set the bot's keys up, so the chat runs unencrypted.
 */
export const botKeysStateSchema: z.ZodDiscriminatedUnion<
  [
    z.ZodObject<{
      keys: z.ZodLiteral<"held">;
      recoveryKey: z.ZodString;
      keysAccessToken: z.ZodString;
      chatDeviceId: z.ZodString;
    }>,
    z.ZodObject<{ keys: z.ZodLiteral<"elsewhere"> }>,
  ]
> = z.discriminatedUnion("keys", [
  z.object({
    keys: z.literal("held"),
    recoveryKey: z.string().min(1),
    keysAccessToken: z.string().min(1),
    chatDeviceId: z.string().min(1),
  }),
  z.object({ keys: z.literal("elsewhere") }),
]);

export type BotKeysState = z.output<typeof botKeysStateSchema>;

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
 * - `created`: the account had no keys; the brain set up cross-signing,
 *   secret storage and key backup, and returns the new recovery key.
 * - `restored`: the keys exist and the brain holds their recovery key; its
 *   device took the cross-signing keys from secret storage.
 * - `elsewhere`: another app set the keys up; the brain holds nothing.
 */
export type KeysOutcome =
  | { status: "created"; recoveryKey: string }
  | { status: "restored" }
  | { status: "elsewhere" };

/** The bot's keys device: it holds the cross-signing keys while it runs. */
export interface KeysDevice {
  stop(): void;
  crossSign(deviceId: string): Promise<void>;
}

export interface BotKeysDeps {
  store: {
    get(): Promise<BotKeysState | null>;
    set(value: BotKeysState): Promise<void>;
  };
  /** The starts that run, each under its chat device's id. */
  instances: InstanceRecords<BotInstance> & {
    set(key: string, value: BotInstance): Promise<void>;
  };
  now(): number;
  /** Sign the bot in with its password as the given device. */
  login(deviceId: string): Promise<PersonSession>;
  /** End a session; the homeserver removes its device with it. */
  logout(accessToken: string): Promise<void>;
  setUpKeys(input: {
    session: PersonSession;
    recoveryKey?: string | undefined;
  }): Promise<{ outcome: KeysOutcome; device: KeysDevice }>;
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
    const held = await this.deps.store.get();
    if (held?.keys === "elsewhere") return undefined;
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
    if (held) {
      await this.deps.store.set({ ...held, chatDeviceId });
      await this.deps.logout(held.keysAccessToken).catch(() => undefined);
    }

    const session = await this.deps.login(keysDeviceId);
    const { outcome, device } = await this.deps.setUpKeys({
      session,
      recoveryKey: held?.recoveryKey,
    });
    if (outcome.status === "elsewhere") {
      device.stop();
      await this.deps.logout(session.accessToken).catch(() => undefined);
      await this.deps.store.set({ keys: "elsewhere" });
      this.instance = undefined;
      await this.deps.instances.delete(chatDeviceId);
      this.deps.logger.warn(
        "The Matrix bot's keys were set up elsewhere; its chat runs without encryption",
      );
      return undefined;
    }
    const recoveryKey =
      outcome.status === "created" ? outcome.recoveryKey : held?.recoveryKey;
    if (!recoveryKey) {
      device.stop();
      throw new Error("Restored the bot's keys without a held recovery key");
    }
    await this.deps.store.set({
      keys: "held",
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
    const others = await otherLiveInstances(this.deps.instances, {
      ownKey: this.chatDeviceId,
      keyPrefix: CHAT_DEVICE_PREFIX,
      now: this.deps.now(),
    });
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
