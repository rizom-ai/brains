import type {
  Sealer,
  ServiceRuntime,
} from "@brains/sdk/internal/service-runtime";
import { INSTANCE_BEAT_MS } from "@brains/utils/live-instances";
import { leaveAdminRoom } from "./admin-room";
import { ensureBotAccount, type MatrixFetch } from "./bot-account";
import {
  BotKeys,
  botInstanceSchema,
  botKeysStateSchema,
  type KeysDevice,
  type KeysOutcome,
} from "./bot-keys";
import { setUpBotKeys } from "./bot-keys-device";
import type { BotSession } from "./bot-session";
import { signInBot } from "./bot-sign-in";
import type { HomeserverSecrets } from "./homeserver-secrets";
import type {
  MatrixServerConfig,
  MatrixServerDeps,
} from "./matrix-server-config";
import type { PersonSession } from "./person-sign-in";
import { sealedFields } from "./sealed-state";
import { storedValue } from "./stored-value";

/** How long to wait before asking a homeserver that is still starting again. */
const BOT_RETRY_DELAY_MS = 15_000;

/** How often the brain tends the bot's devices: old ones out, the new one signed. */
const BOT_DEVICES_ROUND_MS = 15_000;

/** The chat device of this start, with the bot's recovery key. */
export interface ChatEncryption {
  deviceId: string;
  recoveryKey: string;
}

export interface StartBotAccountInput {
  runtime: Pick<ServiceRuntime, "logger">;
  config: Pick<MatrixServerConfig, "homeserverUrl" | "serverName">;
  deps: Pick<MatrixServerDeps, "botRetryDelayMs" | "fetch">;
  held: HomeserverSecrets;
  botUserId: string;
  botSession: Promise<BotSession | undefined>;
  nameBot(): Promise<void>;
  /** Told once the homeserver has the account, and it is no admin there. */
  botExists(): void;
}

/**
 * Try once to make sure the bot's account exists and is not an admin of the
 * homeserver, and keep trying after that.
 */
export async function startBotAccount(
  input: StartBotAccountInput,
): Promise<void> {
  const { runtime, config, deps, held, botUserId, botSession } = input;
  const { nameBot, botExists } = input;
  const ensureBot = async (): Promise<void> => {
    try {
      const outcome = await ensureBotAccount({
        homeserverUrl: config.homeserverUrl,
        userId: botUserId,
        password: held.botPassword,
        registrationToken: held.registrationToken,
        ...(deps.fetch ? { fetch: deps.fetch } : {}),
      });
      if (outcome === "registered") {
        runtime.logger.info("Registered the Matrix bot account", {
          userId: botUserId,
        });
      }
      const bot = await botSession;
      if (bot && (await leaveAdminRoom(bot, config.serverName))) {
        runtime.logger.info(
          "The Matrix bot is no longer an admin of its homeserver, and left the admin room",
          { userId: botUserId },
        );
      }
      void nameBot();
      botExists();
    } catch (error) {
      // The homeserver may still be starting; the chat adapter retries
      // its own login, and this asks again until the bot exists.
      runtime.logger.warn("Matrix bot account not ready yet", {
        error,
      });
      setTimeout(
        () => void ensureBot(),
        deps.botRetryDelayMs ?? BOT_RETRY_DELAY_MS,
      ).unref();
    }
  };
  await ensureBot();
}

export interface StartBotEncryptionInput {
  runtime: Pick<ServiceRuntime, "classRuntimeState" | "logger" | "retries">;
  config: Pick<MatrixServerConfig, "homeserverUrl">;
  deps: Pick<MatrixServerDeps, "setUpBotKeys">;
  held: HomeserverSecrets;
  sealer: Sealer;
  /** The homeserver's client API. */
  homeserverBase: string;
  fetchForBot: MatrixFetch;
  botSession: Promise<BotSession | undefined>;
  /** Settles once the bot's account exists. */
  botAccount: Promise<void>;
  /** Told the chat's device, or nothing where the chat goes without. */
  chatEncryptionReady(value: ChatEncryption | undefined): void;
}

/** Set up the bot's keys, and tend its devices from now on. */
export function startBotEncryption(input: StartBotEncryptionInput): void {
  const {
    runtime,
    config,
    deps,
    held,
    sealer,
    homeserverBase,
    fetchForBot,
    botSession,
    botAccount,
    chatEncryptionReady,
  } = input;
  const botKeysState = sealedFields(
    runtime.classRuntimeState.scoped({
      namespace: "matrix-server.bot",
      schema: botKeysStateSchema,
    }),
    sealer,
    ["recoveryKey", "keysAccessToken"],
    botKeysStateSchema,
  );
  const botKeys = new BotKeys({
    store: storedValue(botKeysState, "bot"),
    login: (deviceId): Promise<PersonSession> =>
      signInBot({
        homeserverUrl: config.homeserverUrl,
        password: held.botPassword,
        deviceId,
        deviceName: "your brain's keys",
        retries: runtime.retries,
        fetch: fetchForBot,
      }),
    logout: async (accessToken): Promise<void> => {
      await fetchForBot(`${homeserverBase}/logout`, {
        method: "POST",
        headers: { authorization: `Bearer ${accessToken}` },
      });
    },
    setUpKeys: async (
      keys,
    ): Promise<{ outcome: KeysOutcome; device: KeysDevice }> =>
      (deps.setUpBotKeys ?? setUpBotKeys)({
        homeserverUrl: config.homeserverUrl,
        password: held.botPassword,
        ...keys,
      }),
    identitySigners: async (): Promise<string[]> =>
      (await botSession)?.identitySigners() ?? [],
    listDeviceIds: async (): Promise<string[]> =>
      (await botSession)?.listDeviceIds() ?? [],
    deleteDevice: async (deviceId): Promise<void> => {
      await (await botSession)?.deleteDevice(deviceId);
    },
    newDeviceId: (prefix): string =>
      `${prefix}${crypto.randomUUID().slice(0, 8)}`,
    instances: runtime.classRuntimeState.scoped({
      namespace: "matrix-server.bot-instances",
      schema: botInstanceSchema,
    }),
    now: Date.now,
    wait: (ms): Promise<void> => Bun.sleep(ms),
    logger: runtime.logger,
  });
  // In the background: the set-up may wait on the homeserver, and the
  // brain must not wait for it to become ready. On a first deploy the
  // homeserver starts after the brain, so this waits for the account:
  // tried too early it would fail, and leave the bot without encryption
  // until the next start.
  const encryption = botAccount.then(() => botKeys.start());
  void encryption.then(chatEncryptionReady, (error: unknown) => {
    runtime.logger.warn(
      "Could not set up the Matrix bot's encryption; its chat runs without it",
      { error },
    );
    chatEncryptionReady(undefined);
  });
  setInterval(
    () =>
      void botKeys
        .beat()
        .catch((error: unknown) =>
          runtime.logger.warn(
            "Could not say that this start uses its Matrix devices",
            { error },
          ),
        ),
    INSTANCE_BEAT_MS,
  ).unref();
  setInterval(
    () =>
      void botKeys.maintain().catch((error: unknown) =>
        runtime.logger.warn("Could not tend the Matrix bot's devices", {
          error,
        }),
      ),
    BOT_DEVICES_ROUND_MS,
  ).unref();
}
