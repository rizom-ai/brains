import type {
  MatrixEncryptAnswer,
  MatrixEncryptRequest,
} from "@brains/contracts";
import { z } from "@brains/utils/zod";
import type {
  ChannelDeliveryInput,
  ChannelDeliveryResult,
} from "@brains/sdk/internal/interface-runtime";

/** A full Matrix user id: `@localpart:server`, with an optional port. */
export const MATRIX_USER_ID_PATTERN: RegExp =
  /^@[a-z0-9._=/+-]+:[A-Za-z0-9.-]+(:[0-9]+)?$/;

/**
 * The device delivery logs in on. A fixed id keeps one device for delivery
 * however often the brain restarts, apart from the device the chat adapter
 * syncs on.
 */
const DELIVERY_DEVICE_ID = "brain-delivery";

type MatrixFetch = (
  input: string | URL | Request,
  init?: RequestInit,
) => Promise<Response>;

/** What holds the bot's crypto, which may be another process of the brain. */
export interface MatrixDeliveryEncryption {
  /** The answer, or none while the bot's encryption is not there to ask. */
  encrypt(
    request: MatrixEncryptRequest,
  ): Promise<MatrixEncryptAnswer | undefined>;
}

export interface MatrixDeliveryOptions {
  baseUrl: string;
  /** The bot's full Matrix user id. */
  userId: string;
  /** The bot's password, or how to ask for it when delivery first logs in. */
  password: string | (() => Promise<string>);
  /** Left out for a bot that has no encryption. */
  encryption?: MatrixDeliveryEncryption;
  fetch?: MatrixFetch;
}

const loginResponseSchema = z.object({ access_token: z.string().min(1) });
const matrixErrorSchema = z.object({ errcode: z.string() });
const directRoomsSchema = z.record(z.string(), z.array(z.string()));
const createRoomResponseSchema = z.object({ room_id: z.string().min(1) });
const sendResponseSchema = z.object({ event_id: z.string().min(1) });
const stateSchema = z.array(
  z.object({
    type: z.string(),
    state_key: z.string(),
    content: z.record(z.string(), z.unknown()),
  }),
);

/** m.direct is a bookmark, not proof that a room is still private. */
function privateAudience(
  state: unknown,
  bot: string,
  recipient: string,
): boolean {
  const events = stateSchema.safeParse(state);
  if (!events.success) return false;
  let inviteOnly = false;
  let privateHistory = false;
  let joined = false;
  let addressed = false;
  for (const { type, state_key: key, content } of events.data) {
    if (type === "m.room.join_rules" && key === "")
      inviteOnly = content["join_rule"] === "invite";
    if (type === "m.room.history_visibility" && key === "") {
      const visibility = content["history_visibility"];
      privateHistory =
        visibility === "invited" ||
        visibility === "joined" ||
        visibility === "shared";
    }
    if (type !== "m.room.member") continue;
    const membership = content["membership"];
    if (
      membership === "leave" ||
      membership === "ban" ||
      membership === "knock"
    )
      continue;
    if (membership !== "join" && membership !== "invite") return false;
    if (key === bot) joined = membership === "join";
    else if (key === recipient) addressed = true;
    else return false;
  }
  return inviteOnly && privateHistory && joined && addressed;
}

class MatrixRequestError extends Error {
  readonly status: number;
  readonly errcode: string | undefined;

  constructor(status: number, errcode: string | undefined) {
    super(`Matrix request failed: ${status} ${errcode ?? ""}`.trim());
    this.name = "MatrixRequestError";
    this.status = status;
    this.errcode = errcode;
  }
}

class MatrixLoginError extends MatrixRequestError {}

/** Nothing was sent, for a reason that has its own failure code. */
class UndeliverableError extends Error {
  readonly failureCode: string;

  constructor(failureCode: string) {
    super(`Matrix delivery refused: ${failureCode}`);
    this.name = "UndeliverableError";
    this.failureCode = failureCode;
  }
}

/**
 * Delivery over the Matrix client-server API, for invitations and
 * notifications. It talks to the homeserver directly rather than through the
 * chat adapter, because background jobs deliver from the worker, where no
 * Matrix sync runs. Direct rooms are recorded in the bot's `m.direct` account
 * data, the list the chat adapter's `openDM` reads, so both use one room per
 * person.
 *
 * In an encrypted room the message goes out encrypted or not at all. The
 * bot's crypto is asked for the encrypted form, and delivery sends it from its
 * own device: the homeserver tells repeats apart per device, and this one stays
 * the same across retries and restarts, which the chat's does not.
 */
export class MatrixDelivery {
  private readonly baseUrl: string;
  private readonly userId: string;
  private readonly localpart: string;
  private readonly password: string | (() => Promise<string>);
  private readonly encryption: MatrixDeliveryEncryption | undefined;
  private readonly fetch: MatrixFetch;
  private accessToken: string | undefined;

  constructor(options: MatrixDeliveryOptions) {
    this.baseUrl = options.baseUrl.replace(/\/+$/, "");
    this.userId = options.userId;
    this.localpart = options.userId.slice(1).split(":")[0] ?? "";
    this.password = options.password;
    this.encryption = options.encryption;
    this.fetch = options.fetch ?? fetch;
  }

  async send(input: ChannelDeliveryInput): Promise<ChannelDeliveryResult> {
    if (!MATRIX_USER_ID_PATTERN.test(input.recipient)) {
      return { status: "failed", failureCode: "matrix:invalid-recipient" };
    }
    try {
      const eventId = await this.withSession(async () => {
        const roomId = await this.directRoom(
          input.recipient,
          input.sensitivity === "secret",
        );
        if (!roomId) return null;
        return this.sendMessage(roomId, input.recipient, input.idempotencyKey, {
          msgtype: "m.text",
          body: [input.subject, input.text].filter(Boolean).join("\n\n"),
        });
      });
      if (!eventId)
        return { status: "failed", failureCode: "matrix:unverified-audience" };
      return { status: "sent", providerDeliveryId: eventId };
    } catch (error) {
      if (error instanceof UndeliverableError) {
        return { status: "failed", failureCode: error.failureCode };
      }
      if (error instanceof MatrixLoginError) {
        return {
          status: "failed",
          failureCode: `matrix:login:${error.errcode ?? error.status}`,
        };
      }
      if (error instanceof MatrixRequestError) {
        return {
          status: "failed",
          failureCode: `matrix:${error.errcode ?? error.status}`,
        };
      }
      throw error;
    }
  }

  /** Run with a token, logging in again once if the homeserver forgot it. */
  private async withSession<T>(operation: () => Promise<T>): Promise<T> {
    this.accessToken ??= await this.login();
    try {
      return await operation();
    } catch (error) {
      if (!(error instanceof MatrixRequestError) || error.status !== 401) {
        throw error;
      }
      this.accessToken = await this.login();
      return operation();
    }
  }

  private async login(): Promise<string> {
    const response = await this.fetch(
      `${this.baseUrl}/_matrix/client/v3/login`,
      {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          type: "m.login.password",
          identifier: { type: "m.id.user", user: this.localpart },
          password:
            typeof this.password === "string"
              ? this.password
              : await this.password(),
          device_id: DELIVERY_DEVICE_ID,
          initial_device_display_name: "Brain delivery",
        }),
      },
    );
    if (!response.ok) {
      throw new MatrixLoginError(response.status, await errorCode(response));
    }
    return loginResponseSchema.parse(await response.json()).access_token;
  }

  /**
   * The bot's direct room with this person, creating and recording one if
   * needed. A secret goes only to a room whose audience is verified. When the
   * recorded room no longer qualifies (the person left, or someone else was
   * invited), a fresh private room replaces it rather than failing every later
   * secret. An invited recipient qualifies: nobody else can be in the room,
   * and the message waits until they join.
   */
  private async directRoom(
    recipient: string,
    secret: boolean,
  ): Promise<string | null> {
    const directPath = `/user/${encodeURIComponent(this.userId)}/account_data/m.direct`;
    const direct = await this.request(directPath, "GET", undefined, [404]);
    const rooms = direct ? directRoomsSchema.parse(direct) : {};
    // The chat adapter appends each new direct room, so the last is the newest.
    const existing = rooms[recipient]?.at(-1);
    if (existing && (!secret || (await this.isPrivate(existing, recipient))))
      return existing;

    // Asked before the room exists, so none is left that cannot be written to.
    const encrypted =
      (await this.askEncryption({ recipient })).status === "ready";
    const created = createRoomResponseSchema.parse(
      await this.request("/createRoom", "POST", {
        is_direct: true,
        invite: [recipient],
        preset: "trusted_private_chat",
        // Explicit, so a homeserver default cannot widen a new direct room.
        initial_state: [
          ...(encrypted
            ? [
                {
                  type: "m.room.encryption",
                  state_key: "",
                  content: { algorithm: "m.megolm.v1.aes-sha2" },
                },
              ]
            : []),
          {
            type: "m.room.join_rules",
            state_key: "",
            content: { join_rule: "invite" },
          },
          {
            type: "m.room.history_visibility",
            state_key: "",
            content: { history_visibility: "shared" },
          },
        ],
      }),
    );
    // Recorded last, so the chat adapter's openDM uses the same room.
    await this.request(directPath, "PUT", {
      ...rooms,
      [recipient]: [...(rooms[recipient] ?? []), created.room_id],
    });
    if (secret && !(await this.isPrivate(created.room_id, recipient)))
      return null;
    return created.room_id;
  }

  private async isPrivate(roomId: string, recipient: string): Promise<boolean> {
    const state = await this.request(
      `/rooms/${encodeURIComponent(roomId)}/state`,
      "GET",
    );
    return privateAudience(state, this.userId, recipient);
  }

  private async sendMessage(
    roomId: string,
    recipient: string,
    txnId: string,
    content: Record<string, unknown>,
  ): Promise<string> {
    const room = `/rooms/${encodeURIComponent(roomId)}`;
    // Any other refusal leaves it unknown, and then nothing is sent.
    const encryption = await this.request(
      `${room}/state/m.room.encryption/`,
      "GET",
      undefined,
      [404],
    );
    const event =
      encryption === undefined
        ? { type: "m.room.message", content }
        : {
            type: "m.room.encrypted",
            content: await this.encrypted(roomId, recipient, content),
          };
    return sendResponseSchema.parse(
      await this.request(
        `${room}/send/${event.type}/${encodeURIComponent(txnId)}`,
        "PUT",
        event.content,
      ),
    ).event_id;
  }

  private async encrypted(
    roomId: string,
    recipient: string,
    content: Record<string, unknown>,
  ): Promise<Record<string, unknown>> {
    const answer = await this.askEncryption({
      recipient,
      message: { roomId, content },
    });
    if (answer.status !== "encrypted")
      throw new UndeliverableError("matrix:encrypted-room");
    return answer.content;
  }

  /** The crypto's answer; no answer, or nobody to read it, ends delivery. */
  private async askEncryption(
    request: MatrixEncryptRequest,
  ): Promise<Exclude<MatrixEncryptAnswer, { status: "no-device" }>> {
    if (!this.encryption) return { status: "off" };
    const answer = await this.encryption.encrypt(request);
    // A fault, not a refusal: whoever sent this tries again later.
    if (!answer) throw new Error("The Matrix bot's encryption is not ready");
    if (answer.status === "no-device")
      throw new UndeliverableError("matrix:recipient-no-device");
    return answer;
  }

  /** A JSON request; undefined when the status is one the caller allows. */
  private async request(
    path: string,
    method: "GET" | "POST" | "PUT",
    body?: unknown,
    allowedStatuses: readonly number[] = [],
  ): Promise<unknown> {
    const response = await this.fetch(
      `${this.baseUrl}/_matrix/client/v3${path}`,
      {
        method,
        headers: {
          authorization: `Bearer ${this.accessToken ?? ""}`,
          ...(body === undefined ? {} : { "content-type": "application/json" }),
        },
        ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      },
    );
    if (allowedStatuses.includes(response.status)) return undefined;
    if (!response.ok) {
      throw new MatrixRequestError(response.status, await errorCode(response));
    }
    return response.json();
  }
}

async function errorCode(response: Response): Promise<string | undefined> {
  const parsed = matrixErrorSchema.safeParse(
    await response.json().catch(
      // A body that is not JSON carries no Matrix error code.
      () => undefined,
    ),
  );
  return parsed.success ? parsed.data.errcode : undefined;
}

/**
 * Whether the bot can log in to its homeserver right now, checked on one
 * fixed device. The chat app is started only after this succeeds: the Chat
 * SDK keeps its first initialization, so an adapter that failed to log in
 * while the homeserver was still starting would stay failed.
 */
export async function checkMatrixLogin(options: {
  baseUrl: string;
  userId: string;
  password: string;
  fetch?: MatrixFetch | undefined;
}): Promise<void> {
  const response = await (options.fetch ?? fetch)(
    `${options.baseUrl.replace(/\/+$/, "")}/_matrix/client/v3/login`,
    {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        type: "m.login.password",
        identifier: {
          type: "m.id.user",
          user: options.userId.slice(1).split(":")[0] ?? "",
        },
        password: options.password,
        device_id: "brain-readiness",
        initial_device_display_name: "Brain readiness check",
      }),
    },
  );
  if (!response.ok) {
    throw new Error(
      `The Matrix bot cannot log in yet: ${(await errorCode(response)) ?? response.status}`,
    );
  }
}
