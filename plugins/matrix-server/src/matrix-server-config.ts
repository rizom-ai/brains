import { z } from "@brains/utils/zod";
import type { MatrixFetch } from "./bot-account";
import type { KeysDevice, KeysOutcome } from "./bot-keys";
import type { SetUpBotKeysOptions } from "./bot-keys-device";
import type { DeviceProcess } from "./devices/device-client";
import type { ApprovalsLike, OtherKeysLike } from "./matrix-workspace";

export const matrixServerConfigSchema: z.ZodObject<{
  homeserverUrl: z.ZodURL;
  serverName: z.ZodString;
  publicBaseUrl: z.ZodOptional<z.ZodURL>;
  dataDir: z.ZodString;
  devicesSocket: z.ZodOptional<z.ZodString>;
}> = z.strictObject({
  homeserverUrl: z
    .url()
    .describe("Where the brain reaches its homeserver, inside the deploy"),
  serverName: z
    .string()
    .min(1)
    .describe("The Matrix server name: the brain's domain"),
  publicBaseUrl: z
    .url()
    .optional()
    .describe("The brain's public origin; https://<serverName> by default"),
  dataDir: z
    .string()
    .min(1)
    .describe(
      "The directory the brain shares with the homeserver, where the brain writes its configuration",
    ),
  devicesSocket: z
    .string()
    .min(1)
    .optional()
    .describe(
      "Where the process with people's Matrix devices listens; set by the brain's supervisor",
    ),
});

export type MatrixServerConfig = z.output<typeof matrixServerConfigSchema>;

export interface MatrixServerDeps {
  fetch?: MatrixFetch | undefined;
  /** How long to wait before trying the bot's account again. */
  botRetryDelayMs?: number | undefined;
  /** How often to see whether a peer's room can be encrypted by now. */
  peerRoomsRoundMs?: number | undefined;
  /** Replaces the bot's direct message that carries a link. */
  sendMatrixMessage?:
    ((matrixUserId: string, body: string) => Promise<void>) | undefined;
  /** Replaces the device approvals the Matrix workspace reads and settles. */
  approvals?: ApprovalsLike | undefined;
  /** Replaces what is done with keys that another app made. */
  otherKeys?: OtherKeysLike | undefined;
  /** Replaces the set-up of the bot's keys, which needs a real homeserver. */
  setUpBotKeys?:
    | ((input: SetUpBotKeysOptions) => Promise<{
        outcome: KeysOutcome;
        device: KeysDevice;
      }>)
    | undefined;
  /** Replaces the process that runs people's Matrix devices. */
  devices?: DeviceProcess | undefined;
}
