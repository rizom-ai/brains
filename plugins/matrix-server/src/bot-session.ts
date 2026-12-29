import { z } from "@brains/utils/zod";
import type { MatrixFetch } from "./bot-account";

export interface BotSessionOptions {
  homeserverUrl: string;
  /** The bot's full Matrix user id. */
  botUserId: string;
  botPassword: string;
  /** The device the session logs in as, so the bot keeps one device. */
  deviceId?: string | undefined;
  fetch?: MatrixFetch | undefined;
}

const loginSchema = z.object({ access_token: z.string().min(1) });
const devicesSchema = z.object({
  devices: z.array(z.object({ device_id: z.string() })),
});
const identitiesSchema = z.object({
  master_keys: z
    .record(
      z.string(),
      z.object({
        signatures: z
          .record(z.string(), z.record(z.string(), z.string()))
          .default({}),
      }),
    )
    .default({}),
});
const interactiveAuthSchema = z.object({ session: z.string() });

/** The device the brain's own room work logs in as. */
export const BOT_ROOMS_DEVICE_ID = "brain-peer-rooms";

/**
 * The brain's bot, signed in to its homeserver for the brain's own room
 * work: logs in with its password on first use, and again when the
 * homeserver has forgotten the session.
 */
export class BotSession {
  private readonly base: string;
  private readonly options: BotSessionOptions;
  private readonly fetch: MatrixFetch;
  private accessToken: string | undefined;

  constructor(options: BotSessionOptions) {
    this.base = `${options.homeserverUrl.replace(/\/+$/, "")}/_matrix/client/v3`;
    this.options = options;
    this.fetch = options.fetch ?? fetch;
  }

  /** A JSON request as the bot; undefined when the status is one allowed. */
  async request(
    method: "GET" | "POST" | "PUT",
    path: string,
    body?: unknown,
    allowedStatuses: readonly number[] = [],
  ): Promise<unknown> {
    this.accessToken ??= await this.login();
    const response = await this.fetch(`${this.base}${path}`, {
      method,
      headers: {
        authorization: `Bearer ${this.accessToken}`,
        ...(body === undefined ? {} : { "content-type": "application/json" }),
      },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
    if (allowedStatuses.includes(response.status)) return undefined;
    if (response.status === 401) {
      // The homeserver forgot the session; the next request logs in again.
      this.accessToken = undefined;
    }
    if (!response.ok) {
      throw new Error(`Matrix ${method} ${path} failed: ${response.status}`);
    }
    return response.json();
  }

  /** The ids of the bot's devices. */
  async listDeviceIds(): Promise<string[]> {
    return devicesSchema
      .parse(await this.request("GET", "/devices"))
      .devices.map((device) => device.device_id);
  }

  /**
   * The devices that signed the bot's cross-signing identity: the one that
   * made it does so, and is named there also when it is gone.
   */
  async identitySigners(): Promise<string[]> {
    const { botUserId } = this.options;
    const { master_keys: identities } = identitiesSchema.parse(
      await this.request("POST", "/keys/query", {
        device_keys: { [botUserId]: [] },
      }),
    );
    return Object.keys(identities[botUserId]?.signatures[botUserId] ?? {}).map(
      (keyId) => keyId.replace(/^ed25519:/, ""),
    );
  }

  /** Remove one of the bot's devices, confirming with its password. */
  async deleteDevice(deviceId: string): Promise<void> {
    this.accessToken ??= await this.login();
    const url = `${this.base}/devices/${encodeURIComponent(deviceId)}`;
    const remove = (body: unknown): Promise<Response> =>
      this.fetch(url, {
        method: "DELETE",
        headers: {
          authorization: `Bearer ${this.accessToken ?? ""}`,
          "content-type": "application/json",
        },
        body: JSON.stringify(body),
      });
    const first = await remove({});
    if (first.ok || first.status === 404) return;
    if (first.status !== 401) {
      throw new Error(`Matrix DELETE device failed: ${first.status}`);
    }
    // The homeserver asks for the password before removing a device.
    const { session } = interactiveAuthSchema.parse(await first.json());
    const confirmed = await remove({
      auth: {
        type: "m.login.password",
        identifier: { type: "m.id.user", user: this.localpart() },
        password: this.options.botPassword,
        session,
      },
    });
    if (!confirmed.ok && confirmed.status !== 404) {
      throw new Error(`Matrix DELETE device failed: ${confirmed.status}`);
    }
  }

  private localpart(): string {
    return this.options.botUserId.slice(1).split(":")[0] ?? "";
  }

  private async login(): Promise<string> {
    const response = await this.fetch(`${this.base}/login`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        type: "m.login.password",
        identifier: {
          type: "m.id.user",
          user: this.options.botUserId.slice(1).split(":")[0] ?? "",
        },
        password: this.options.botPassword,
        device_id: this.options.deviceId ?? BOT_ROOMS_DEVICE_ID,
      }),
    });
    if (!response.ok) {
      throw new Error(`Matrix bot login failed: ${response.status}`);
    }
    return loginSchema.parse(await response.json()).access_token;
  }
}
