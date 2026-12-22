import { BRAIN_BOT_LOCALPART } from "@brains/contracts";
import { z } from "@brains/utils/zod";
import type { MatrixFetch } from "./bot-account";
import { BOT_ROOMS_DEVICE_ID, BotSession } from "./bot-session";

export interface PeerRoomsOptions {
  homeserverUrl: string;
  serverName: string;
  botUserId: string;
  botPassword: string;
  fetch?: MatrixFetch;
}

const roomIdSchema = z.object({ room_id: z.string().min(1) });

/**
 * The room this brain keeps for each peer it trusts: created when the peer
 * is trusted, open over federation only to this server and the peer's, with
 * the peer's bot invited; on a revoke the peer's bot is removed and the room
 * closed to its server, and the history stays.
 *
 * Trusting a peer also joins the room the peer keeps for this brain. The bot
 * accepts a peer's invite only while it trusts that peer, so an invite that
 * arrived before this brain's grant stays pending until this join.
 */
export class PeerRooms {
  private readonly options: PeerRoomsOptions;
  private readonly bot: BotSession;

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
    await this.request(
      "POST",
      `/rooms/${encodeURIComponent(existing)}/invite`,
      {
        user_id: peerBot,
      },
    );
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
