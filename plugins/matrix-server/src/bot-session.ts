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
