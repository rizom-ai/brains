import { SlackAdapter, type SlackAdapterConfig } from "@chat-adapter/slack";
import { z } from "@brains/utils/zod";

/** As {@link TellDoor}, with the thread it was said in. */
export type TellSlackDoor = (
  channelId: string,
  changed?: string[],
  threadId?: string,
) => Promise<boolean>;

const newsSchema = z.object({
  type: z.enum(["message", "app_mention"]),
  // Not a direct message, which leads to no room.
  channel: z.string().regex(/^[CG]/),
  subtype: z.string().optional(),
  thread_ts: z.string().optional(),
  deleted_ts: z.string().optional(),
  message: z.object({ ts: z.string() }).optional(),
});
type News = z.output<typeof newsSchema>;

function changedIn({ subtype, message, deleted_ts: gone }: News): string[] {
  const id =
    subtype === "message_changed"
      ? message?.ts
      : subtype === "message_deleted"
        ? gone
        : undefined;
  return id ? [id] : [];
}

/**
 * The Slack adapter, but for channels connected to a room: what is said
 * there is answered in the room, so the bot does not answer it here too.
 */
export class DoorSlackAdapter extends SlackAdapter {
  private readonly tellDoor: TellSlackDoor;

  constructor(config: SlackAdapterConfig, tellDoor: TellSlackDoor) {
    super(config);
    this.tellDoor = tellDoor;
  }

  /** Where webhooks and Socket Mode come together. */
  protected override processEventPayload(
    ...[payload, options]: Parameters<SlackAdapter["processEventPayload"]>
  ): void {
    const { data: news } = newsSchema.safeParse(payload.event);
    if (!news) {
      super.processEventPayload(payload, options);
      return;
    }
    const changed = changedIn(news);
    const passed = this.tellDoor(
      news.channel,
      changed.length > 0 ? changed : undefined,
      news.thread_ts,
    ).then((isRooms) => {
      if (!isRooms) super.processEventPayload(payload, options);
    });
    options?.waitUntil?.(passed);
  }
}
