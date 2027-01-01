import { z } from "@brains/utils/zod";
import type { MatrixFetch } from "./bot-account";

export interface BotSessionOptions {
  homeserverUrl: string;
  /** The bot's full Matrix user id. */
  botUserId: string;
  botPassword: string;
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

/** The device the brain's own room work logs in as, so the bot keeps one. */
const BOT_ROOMS_DEVICE_ID = "brain-peer-rooms";

/**
 * The brain's bot, signed in to its homeserver for the brain's own room
 * work: logs in with its password on first use, and again when the
 * homeserver has ended the session. A login ends the session its device had,
 * so everything the brain does as this device shares one of these.
 */
export class BotSession {
  private readonly base: string;
  private readonly options: BotSessionOptions;
  private readonly fetch: MatrixFetch;
  private session: Promise<string> | undefined;

  constructor(options: BotSessionOptions) {
    this.base = `${options.homeserverUrl.replace(/\/+$/, "")}/_matrix/client/v3`;
    this.options = options;
    this.fetch = options.fetch ?? fetch;
  }

  /** A JSON request as the bot; undefined when the status is one allowed. */
  async request(
    method: "GET" | "POST" | "PUT" | "DELETE",
    path: string,
    body?: unknown,
    allowedStatuses: readonly number[] = [],
  ): Promise<unknown> {
    const response = await this.send(method, path, body);
    if (allowedStatuses.includes(response.status)) return undefined;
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
    const remove = (body: unknown): Promise<Response> =>
      this.send("DELETE", `/devices/${encodeURIComponent(deviceId)}`, body);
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

  /** A request as the bot, made again once when its session was ended. */
  private async send(
    method: "GET" | "POST" | "PUT" | "DELETE",
    path: string,
    body: unknown,
  ): Promise<Response> {
    const session = this.signedIn();
    const call = async (accessToken: string): Promise<Response> =>
      this.fetch(`${this.base}${path}`, {
        method,
        headers: {
          authorization: `Bearer ${accessToken}`,
          ...(body === undefined ? {} : { "content-type": "application/json" }),
        },
        ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      });
    const response = await call(await session);
    if (!(await endedSession(response))) return response;
    // Another request may have logged in again by now.
    if (this.session === session) this.session = undefined;
    return call(await this.signedIn());
  }

  /** The session's token, from the login under way when there is one. */
  private signedIn(): Promise<string> {
    if (this.session) return this.session;
    const session = this.login();
    this.session = session;
    session.catch(() => {
      if (this.session === session) this.session = undefined;
    });
    return session;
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
          user: this.localpart(),
        },
        password: this.options.botPassword,
        device_id: BOT_ROOMS_DEVICE_ID,
      }),
    });
    if (!response.ok) {
      throw new Error(`Matrix bot login failed: ${response.status}`);
    }
    return loginSchema.parse(await response.json()).access_token;
  }
}

/**
 * Whether the homeserver refused a request because its session is over. It
 * answers 401 too when it asks for the password before a change; that answer
 * names a session of its own.
 */
async function endedSession(response: Response): Promise<boolean> {
  if (response.status !== 401) return false;
  const answer: unknown = await response
    .clone()
    .json()
    .catch(() => undefined);
  return !interactiveAuthSchema.safeParse(answer).success;
}
