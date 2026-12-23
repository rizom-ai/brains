import {
  DiscordAdapter,
  type DiscordAdapterConfig,
} from "@chat-adapter/discord";
import { z } from "@brains/utils/zod";
import type { EventEmitter } from "node:events";

/** Tells of something in a channel; whether that channel is a room's. */
export type TellDoor = (
  channelId: string,
  changed?: string[],
) => Promise<boolean>;

const newsSchema = z.object({
  t: z.enum([
    "MESSAGE_CREATE",
    "MESSAGE_UPDATE",
    "MESSAGE_DELETE",
    "MESSAGE_DELETE_BULK",
  ]),
  d: z.object({
    channel_id: z.string(),
    guild_id: z.string().optional(),
    id: z.string().optional(),
    ids: z.array(z.string()).optional(),
  }),
});

/**
 * The Discord adapter, but for channels connected to a room: what is said
 * there is answered in the room, so the bot does not answer it here too.
 * Threads under such a channel stay on Discord.
 */
export class DoorDiscordAdapter extends DiscordAdapter {
  private readonly tellDoor: TellDoor;

  constructor(config: DiscordAdapterConfig, tellDoor: TellDoor) {
    super(config);
    this.tellDoor = tellDoor;
  }

  protected override setupLegacyGatewayHandlers(
    client: Parameters<DiscordAdapter["setupLegacyGatewayHandlers"]>[0],
    isShuttingDown: () => boolean,
  ): void {
    super.setupLegacyGatewayHandlers(client, isShuttingDown);
    // As they come in: discord.js keeps edits and deletions of messages it
    // never saw to itself.
    const packets: EventEmitter = client;
    packets.on("raw", (packet: unknown) => {
      const { data: news } = newsSchema.safeParse(packet);
      if (!news?.d.guild_id || isShuttingDown()) return;
      const { channel_id: channelId, id, ids = id ? [id] : [] } = news.d;
      void this.tellDoor(
        channelId,
        news.t === "MESSAGE_CREATE" ? undefined : ids,
      );
    });
  }

  protected override async handleGatewayMessage(
    message: Parameters<DiscordAdapter["handleGatewayMessage"]>[0],
    mentioned: boolean,
  ): Promise<void> {
    if (
      message.guildId &&
      !message.channel.isThread() &&
      (await this.tellDoor(message.channelId))
    )
      return;
    await super.handleGatewayMessage(message, mentioned);
  }
}
