import {
  MATRIX_USER_ID_PATTERN,
  type MatrixEncryptAnswer,
  type MatrixEncryptRequest,
} from "@brains/contracts";
import { SerialQueue, SingleFlight } from "@brains/utils/serial-queue";
import { z } from "@brains/utils/zod";
import { matrixStateSchema, readMatrixRoom } from "./matrix-room";
import type {
  ChannelDeliveryInput,
  ChannelDeliveryResult,
} from "@brains/sdk/internal/interface-runtime";

/**
 * The device delivery logs in on. A fixed id keeps one device for delivery
 * however often the brain restarts, apart from the device the chat adapter
 * syncs on.
 */
const DELIVERY_DEVICE_ID = "brain-delivery";

/**
 * Whom a direct room was made for, in the event that creates it: the one part
 * of a room nobody can change afterwards.
 */
const DIRECT_ROOM_MARK = "ai.rizom.direct";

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
  warn?: (message: string, context: { roomId: string }) => void;
}

const loginResponseSchema = z.object({ access_token: z.string().min(1) });
const matrixErrorSchema = z.object({ errcode: z.string() });
const directRoomsSchema = z.record(z.string(), z.array(z.string()));
const joinedRoomsSchema = z.object({ joined_rooms: z.array(z.string()) });
const createdForSchema = z.object({ [DIRECT_ROOM_MARK]: z.string() });
const createRoomResponseSchema = z.object({ room_id: z.string().min(1) });
const sendResponseSchema = z.object({ event_id: z.string().min(1) });

/** m.direct is a bookmark, not proof that a room is still private. */
function privateAudience(
  state: unknown,
  bot: string,
  recipient: string,
): boolean {
  const room = readMatrixRoom(state, bot);
  return (
    room?.joinRule === "invite" &&
    room.closedHistory &&
    room.others.length === 1 &&
    room.others[0] === recipient
  );
}

function isMadeBy(state: unknown, bot: string): boolean {
  const events = matrixStateSchema.safeParse(state).data ?? [];
  return events.some(
    ({ type, sender }) => type === "m.room.create" && sender === bot,
  );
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
  private readonly warn: MatrixDeliveryOptions["warn"];
  private accessToken: string | undefined;
  /** The device has one token: a login ends the one before it. */
  private readonly logins = new SingleFlight<string>();
  /** One at a time: they share the one list of direct rooms. */
  private readonly rooms = new SerialQueue();

  constructor(options: MatrixDeliveryOptions) {
    this.baseUrl = options.baseUrl.replace(/\/+$/, "");
    this.userId = options.userId;
    this.localpart = options.userId.slice(1).split(":")[0] ?? "";
    this.password = options.password;
    this.encryption = options.encryption;
    this.fetch = options.fetch ?? fetch;
    this.warn = options.warn;
  }

  async send(input: ChannelDeliveryInput): Promise<ChannelDeliveryResult> {
    if (!MATRIX_USER_ID_PATTERN.test(input.recipient)) {
      return { status: "failed", failureCode: "matrix:invalid-recipient" };
    }
    try {
      const roomId = await this.rooms.run(() =>
        this.directRoom(input.recipient, input.sensitivity === "secret"),
      );
      if (!roomId)
        return { status: "failed", failureCode: "matrix:unverified-audience" };
      const eventId = await this.sendMessage(
        roomId,
        input.recipient,
        input.idempotencyKey,
        {
          msgtype: "m.text",
          body: [input.subject, input.text].filter(Boolean).join("\n\n"),
        },
      );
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

  /** The token to ask with, after logging in where there is none. */
  private async session(): Promise<string> {
    return (
      this.accessToken ??
      this.logins.run(async () => {
        const token = await this.login();
        this.accessToken = token;
        return token;
      })
    );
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
   *
   * A room is recorded after it was made, so one that was made and never
   * recorded is looked for before another is.
   */
  private async directRoom(
    recipient: string,
    secret: boolean,
  ): Promise<string | null> {
    const rooms = await this.recordedRooms();
    // The chat adapter appends each new direct room, so the last is the newest.
    const existing = rooms[recipient]?.at(-1);
    if (existing && (!secret || (await this.isPrivate(existing, recipient))))
      return existing;

    // Asked before the room exists, so none is left that cannot be written to.
    const encrypted =
      (await this.askEncryption({ recipient })).status === "ready";
    const roomId =
      (await this.unrecordedRoom(rooms, recipient)) ??
      (await this.createRoom(recipient, encrypted));
    await this.record(roomId, recipient);
    if (secret && !(await this.isPrivate(roomId, recipient))) return null;
    return roomId;
  }

  private get directPath(): string {
    return `/user/${encodeURIComponent(this.userId)}/account_data/m.direct`;
  }

  /** The bot's direct rooms, by person. */
  private async recordedRooms(): Promise<Record<string, string[]>> {
    const direct = await this.request(this.directPath, "GET", undefined, [404]);
    return direct ? directRoomsSchema.parse(direct) : {};
  }

  /**
   * Adds a room to one person's. The list is read again for it: the chat, and
   * what opens people's ready-made rooms, record theirs in it too.
   */
  private async record(roomId: string, recipient: string): Promise<void> {
    const rooms = await this.recordedRooms();
    await this.request(this.directPath, "PUT", {
      ...rooms,
      // Last, so the chat adapter's openDM uses the same room.
      [recipient]: [...(rooms[recipient] ?? []), roomId],
    });
  }

  /**
   * A room this delivery made for the person that the list does not have. It
   * counts only when the bot made it and nobody else can read along; any other
   * is left as it is, whoever may be in it.
   */
  private async unrecordedRoom(
    recorded: Record<string, string[]>,
    recipient: string,
  ): Promise<string | undefined> {
    const known = new Set(Object.values(recorded).flat());
    const { joined_rooms: joined } = joinedRoomsSchema.parse(
      await this.request("/joined_rooms", "GET"),
    );
    for (const roomId of new Set(joined)) {
      if (known.has(roomId)) continue;
      const room = `/rooms/${encodeURIComponent(roomId)}/state`;
      const created = createdForSchema.safeParse(
        await this.request(
          `${room}/m.room.create/`,
          "GET",
          undefined,
          [403, 404],
        ),
      );
      if (created.data?.[DIRECT_ROOM_MARK] !== recipient) continue;
      const state = await this.request(room, "GET");
      if (
        isMadeBy(state, this.userId) &&
        privateAudience(state, this.userId, recipient)
      )
        return roomId;
      this.warn?.(
        "The Matrix bot has a direct room that was never recorded. It is left as it is, since it may not be private",
        { roomId },
      );
    }
    return undefined;
  }

  private async createRoom(
    recipient: string,
    encrypted: boolean,
  ): Promise<string> {
    return createRoomResponseSchema.parse(
      await this.request("/createRoom", "POST", {
        is_direct: true,
        invite: [recipient],
        preset: "trusted_private_chat",
        creation_content: { [DIRECT_ROOM_MARK]: recipient },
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
            content: { history_visibility: "invited" },
          },
        ],
      }),
    ).room_id;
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

  /**
   * A JSON request; undefined when the status is one the caller allows. Asks
   * once more with a new login if the homeserver forgot the token.
   */
  private async request(
    path: string,
    method: "GET" | "POST" | "PUT",
    body?: unknown,
    allowedStatuses: readonly number[] = [],
  ): Promise<unknown> {
    const ask = async (token: string): Promise<Response> =>
      this.fetch(`${this.baseUrl}/_matrix/client/v3${path}`, {
        method,
        headers: {
          authorization: `Bearer ${token}`,
          ...(body === undefined ? {} : { "content-type": "application/json" }),
        },
        ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      });
    const token = await this.session();
    const first = await ask(token);
    // Another request may have logged in since, and that token still works.
    if (first.status === 401 && this.accessToken === token)
      this.accessToken = undefined;
    const response =
      first.status === 401 ? await ask(await this.session()) : first;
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
