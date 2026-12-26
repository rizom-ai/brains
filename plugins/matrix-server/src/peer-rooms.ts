import { BRAIN_BOT_LOCALPART } from "@brains/contracts";
import { z } from "@brains/utils/zod";
import type { MatrixFetch } from "./bot-account";
import { CHAT_DEVICE_PREFIX } from "./bot-keys";
import { BOT_ROOMS_DEVICE_ID, BotSession } from "./bot-session";
import { ENCRYPTED_ROOM } from "./closed-room";

export interface PeerRoomsOptions {
  homeserverUrl: string;
  serverName: string;
  botUserId: string;
  botPassword: string;
  /** This start's chat device, when the bot chats with encryption. */
  chatDeviceId: () => string | undefined;
  logger: {
    info(message: string, context?: Record<string, unknown>): void;
    warn(message: string, context?: Record<string, unknown>): void;
  };
  fetch?: MatrixFetch;
}

const roomIdSchema = z.object({ room_id: z.string().min(1) });
const memberSchema = z.object({ membership: z.string() });
/** The devices that can read encrypted messages, by user. */
const deviceKeysSchema = z.object({
  device_keys: z
    .record(z.string(), z.record(z.string(), z.unknown()))
    .default({}),
});

/**
 * The room this brain keeps for each peer it trusts: created when the peer
 * is trusted, open over federation only to this server and the peer's, with
 * the peer's bot invited; on a revoke the peer's bot is removed and the room
 * closed to its server, and the history stays.
 *
 * It is encrypted as soon as both brains' bots can read it so. A bot without
 * keys, on a brain without `BRAIN_ENCRYPTION_KEY` or from before bots had
 * them, could neither read nor answer there any more, so until then the room
 * stays as it is.
 *
 * Trusting a peer also joins the room the peer keeps for this brain. The bot
 * accepts a peer's invite only while it trusts that peer, so an invite that
 * arrived before this brain's grant stays pending until this join.
 */
export class PeerRooms {
  private readonly options: PeerRoomsOptions;
  private readonly bot: BotSession;
  /** The peers whose room is known to be encrypted. */
  private readonly encrypted = new Set<string>();
  /** The peers whose room was said to wait for them. */
  private readonly awaited = new Set<string>();

  constructor(options: PeerRoomsOptions) {
    this.options = options;
    this.bot = new BotSession({
      homeserverUrl: options.homeserverUrl,
      botUserId: options.botUserId,
      botPassword: options.botPassword,
      deviceId: BOT_ROOMS_DEVICE_ID,
      fetch: options.fetch,
    });
  }

  async trusted(domain: string): Promise<void> {
    await this.keepRoomFor(domain);
    await this.joinRoomKeptBy(domain);
    await this.encrypt(domain);
  }

  /**
   * Turn encryption on in the peer's room, once, when both bots can read it.
   * What was said before stays readable as it was.
   */
  async encrypt(domain: string): Promise<void> {
    const { chatDeviceId, botUserId, logger } = this.options;
    const ownDevice = chatDeviceId();
    if (!ownDevice || this.encrypted.has(domain)) return;
    const roomId = await this.roomFor(domain);
    if (!roomId) return;
    const state = `/rooms/${encodeURIComponent(roomId)}/state/m.room.encryption/`;
    if (!(await this.request("GET", state, undefined, [404]))) {
      const [own, theirs] = await this.readingDevices([
        botUserId,
        peerBotId(domain),
      ]);
      // This start's own chat comes up in a moment.
      if (!own?.includes(ownDevice)) return;
      if (!theirs?.some((id) => id.startsWith(CHAT_DEVICE_PREFIX))) {
        if (this.awaited.has(domain)) return;
        this.awaited.add(domain);
        logger.warn(
          "The Matrix room for a trusted peer stays unencrypted until the peer's bot is seen to hold encryption keys",
          { domain },
        );
        return;
      }
      await this.request("PUT", state, ENCRYPTED_ROOM);
      logger.info("Turned encryption on in the Matrix room for a peer", {
        domain,
      });
    }
    this.encrypted.add(domain);
  }

  /** Each user's devices that have encryption keys, asked of their servers. */
  private async readingDevices(userIds: string[]): Promise<string[][]> {
    const { device_keys: devices } = deviceKeysSchema.parse(
      await this.request("POST", "/keys/query", {
        device_keys: Object.fromEntries(userIds.map((id) => [id, []])),
      }),
    );
    return userIds.map((id) => Object.keys(devices[id] ?? {}));
  }

  private async keepRoomFor(domain: string): Promise<void> {
    const existing = await this.roomFor(domain);
    const acl = this.serverAcl([this.options.serverName, domain]);
    const peerBot = peerBotId(domain);
    if (!existing) {
      await this.request("POST", "/createRoom", {
        room_alias_name: aliasLocalpart(domain),
        name: domain,
        preset: "private_chat",
        invite: [peerBot],
        initial_state: [
          { type: "m.room.server_acl", state_key: "", content: acl },
          {
            type: "m.room.history_visibility",
            state_key: "",
            content: { history_visibility: "invited" },
          },
        ],
      });
      return;
    }
    await this.request(
      "PUT",
      `/rooms/${encodeURIComponent(existing)}/state/m.room.server_acl/`,
      acl,
    );
    await this.invite(existing, peerBot);
  }

  /**
   * Invites the peer's bot. The homeserver refuses (403) one that is in the
   * room already, which is as good; any other refusal is an error.
   */
  private async invite(roomId: string, peerBot: string): Promise<void> {
    const room = `/rooms/${encodeURIComponent(roomId)}`;
    const invited = await this.request(
      "POST",
      `${room}/invite`,
      { user_id: peerBot },
      [403],
    );
    if (invited) return;
    const member = memberSchema.safeParse(
      await this.request(
        "GET",
        `${room}/state/m.room.member/${encodeURIComponent(peerBot)}`,
        undefined,
        [404],
      ),
    );
    if (member.data?.membership !== "join")
      throw new Error(`The homeserver refused to invite ${peerBot}: 403`);
  }

  /**
   * Joins the peer's room for this brain. The peer has none yet (404), or
   * has not invited this bot (403), until it trusts this brain; its invite
   * then arrives and is accepted, so neither is an error here.
   */
  private async joinRoomKeptBy(domain: string): Promise<void> {
    const alias = `#${aliasLocalpart(this.options.serverName)}:${domain}`;
    await this.request(
      "POST",
      `/join/${encodeURIComponent(alias)}`,
      {},
      [403, 404],
    );
  }

  async revoked(domain: string): Promise<void> {
    const existing = await this.roomFor(domain);
    if (!existing) return;
    await this.request("POST", `/rooms/${encodeURIComponent(existing)}/kick`, {
      user_id: peerBotId(domain),
      reason: "This brain no longer trusts the peer.",
    });
    await this.request(
      "PUT",
      `/rooms/${encodeURIComponent(existing)}/state/m.room.server_acl/`,
      this.serverAcl([this.options.serverName]),
    );
  }

  private serverAcl(allow: string[]): Record<string, unknown> {
    return { allow, deny: [], allow_ip_literals: false };
  }

  private async roomFor(domain: string): Promise<string | undefined> {
    const alias = `#${aliasLocalpart(domain)}:${this.options.serverName}`;
    const found = await this.request(
      "GET",
      `/directory/room/${encodeURIComponent(alias)}`,
      undefined,
      [404],
    );
    return found ? roomIdSchema.parse(found).room_id : undefined;
  }

  /** A JSON request as the bot; undefined when the status is one allowed. */
  private request(
    method: "GET" | "POST" | "PUT",
    path: string,
    body?: unknown,
    allowedStatuses: readonly number[] = [],
  ): Promise<unknown> {
    return this.bot.request(method, path, body, allowedStatuses);
  }
}

function aliasLocalpart(domain: string): string {
  return domain.toLowerCase().replaceAll(".", "-");
}

function peerBotId(domain: string): string {
  return `@${BRAIN_BOT_LOCALPART}:${domain}`;
}
