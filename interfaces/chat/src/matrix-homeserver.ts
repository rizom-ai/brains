import {
  matrixBotCredentialsContract,
  matrixEncryptContract,
  type MatrixBotCredentials,
  type MatrixEncryptAnswer,
} from "@brains/contracts";
import type {
  ChannelDeliveryInput,
  ChannelDeliveryResult,
  InterfaceRuntime,
} from "@brains/sdk/internal/interface-runtime";
import type { ChatFetch } from "./chat-input-builder";
import type { MatrixCredentials } from "./chat-sdk";
import { ChatConfigurationError } from "./chat-start-errors";
import type { ChatConfig, MatrixChatAdapterConfig } from "./config";
import { MatrixDelivery, checkMatrixLogin } from "./matrix-delivery";

/**
 * The bot's password from the brain's own homeserver, for a brain whose
 * config names none: the matrix-server plugin writes it with the
 * homeserver's configuration and answers in every process.
 */
async function homeserverBotPassword(
  runtime: Pick<InterfaceRuntime, "request">,
): Promise<string> {
  return (await homeserverBotCredentials(runtime)).password;
}

/** The bot's credentials as the brain's homeserver plugin answers them. */
async function homeserverBotCredentials(
  runtime: Pick<InterfaceRuntime, "request">,
  chat?: { directMessages: boolean },
): Promise<MatrixBotCredentials> {
  const answer = await runtime.request(
    matrixBotCredentialsContract,
    chat ? { purpose: "chat", ...chat } : {},
  );
  if (answer.status === "failed") {
    // A registered homeserver can still be starting up.
    throw new Error("Matrix bot credentials are not available yet");
  }
  if (answer.status === "unavailable") {
    throw new ChatConfigurationError(
      "No Matrix password: set adapters.matrix.password, or add the matrix bundle so the brain's homeserver provides it",
    );
  }
  return answer.data;
}

/** Fills in the Matrix bot's credentials and checks that they log in. */
export async function prepareMatrixBot(
  runtime: Pick<InterfaceRuntime, "request">,
  config: ChatConfig,
  matrixCredentials: MatrixCredentials,
  fetchFn: ChatFetch | undefined,
): Promise<void> {
  const matrix = config.adapters.matrix;
  if (!matrix) return;
  if (matrix.password) {
    matrixCredentials.password = matrix.password;
  } else {
    // The brain's own homeserver: its password, and the device and
    // recovery key of the bot's encryption when it has them.
    const credentials = await homeserverBotCredentials(runtime, {
      directMessages: matrix.allowDMs,
    });
    matrixCredentials.password = credentials.password;
    matrixCredentials.deviceId = credentials.deviceId;
    matrixCredentials.recoveryKey = credentials.recoveryKey;
  }
  await checkMatrixLogin({
    baseUrl: matrix.baseUrl,
    userId: matrix.userId,
    password: matrixCredentials.password,
    fetch: fetchFn,
  });
}

/** Delivery on the matrix channel, available whenever Matrix is configured. */
export function matrixDelivery(
  config: MatrixChatAdapterConfig,
  fetchFn: ChatFetch | undefined,
  runtime: Pick<InterfaceRuntime, "request" | "logger">,
): {
  isAvailable(): Promise<boolean>;
  send(input: ChannelDeliveryInput): Promise<ChannelDeliveryResult>;
} {
  const delivery = new MatrixDelivery({
    baseUrl: config.baseUrl,
    userId: config.userId,
    // A password of its own means a homeserver that is not the brain's, where
    // the bot has no encryption. On the brain's own, the main process holds
    // the bot's crypto and answers a job worker too.
    ...(config.password
      ? { password: config.password }
      : {
          password: (): Promise<string> => homeserverBotPassword(runtime),
          encryption: {
            encrypt: async (
              request,
            ): Promise<MatrixEncryptAnswer | undefined> => {
              const answer = await runtime.request(
                matrixEncryptContract,
                request,
              );
              return answer.status === "answered" ? answer.data : undefined;
            },
          },
        }),
    ...(fetchFn ? { fetch: fetchFn } : {}),
    warn: (message, context): void => runtime.logger.warn(message, context),
  });
  return {
    isAvailable: (): Promise<boolean> => Promise.resolve(true),
    send: (input): Promise<ChannelDeliveryResult> => delivery.send(input),
  };
}
