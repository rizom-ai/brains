import { z } from "@brains/utils/zod";
import type { PersonKeysOutcome } from "./person-keys";
import type { PersonSession } from "./person-sign-in";

/** Device ids the brain's bot uses for its keys and for chat, per start. */
const KEYS_DEVICE_PREFIX = "brain-keys-";
const CHAT_DEVICE_PREFIX = "brain-chat-";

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
  /** Sign the bot in with its password as the given device. */
  login(deviceId: string): Promise<PersonSession>;
  /** End a session; the homeserver removes its device with it. */
  logout(accessToken: string): Promise<void>;
  setUpKeys(input: {
    session: PersonSession;
    recoveryKey?: string | undefined;
  }): Promise<{ outcome: PersonKeysOutcome; device: KeysDevice }>;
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
 * devices of earlier starts are removed.
 */
export class BotKeys {
  private readonly deps: BotKeysDeps;
  private keysDevice: KeysDevice | undefined;
  private chatDeviceId: string | undefined;
  private keysDeviceId: string | undefined;
  private chatSigned = false;

  constructor(deps: BotKeysDeps) {
    this.deps = deps;
  }

  /** Prepare this start's chat device, or undefined to chat unencrypted. */
  async start(): Promise<
    { deviceId: string; recoveryKey: string } | undefined
  > {
    const held = await this.deps.store.get();
    if (held?.keys === "elsewhere") return undefined;
    if (held) {
      await this.deps.logout(held.keysAccessToken).catch(() => undefined);
    }

    const session = await this.deps.login(
      this.deps.newDeviceId(KEYS_DEVICE_PREFIX),
    );
    const { outcome, device } = await this.deps.setUpKeys({
      session,
      recoveryKey: held?.recoveryKey,
    });
    if (outcome.status === "elsewhere") {
      device.stop();
      await this.deps.logout(session.accessToken).catch(() => undefined);
      await this.deps.store.set({ keys: "elsewhere" });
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
    const chatDeviceId = this.deps.newDeviceId(CHAT_DEVICE_PREFIX);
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
   * Remove the bot's chat and keys devices from earlier starts, and sign
   * this start's chat device once the chat has brought it up.
   */
  async maintain(): Promise<void> {
    const device = this.keysDevice;
    if (!device) return;
    const ids = await this.deps.listDeviceIds();
    for (const id of ids) {
      const stale =
        (id.startsWith(CHAT_DEVICE_PREFIX) && id !== this.chatDeviceId) ||
        (id.startsWith(KEYS_DEVICE_PREFIX) && id !== this.keysDeviceId);
      if (stale) await this.deps.deleteDevice(id);
    }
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
