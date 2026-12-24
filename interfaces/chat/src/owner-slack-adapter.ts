import type { SlackAdapter } from "@chat-adapter/slack";
import { z } from "@brains/utils/zod";
import { DoorSlackAdapter, type TellSlackDoor } from "./door-slack-adapter";
import type { OwnerSlack } from "./owner-chat";
import type { Logger } from "chat";

/** Never log raw SDK arguments; Slack includes credentials and message contents. */
export function privateChatLogger(warn: (message: string) => void): Logger {
  const logger: Logger = {
    child: () => logger,
    debug: () => undefined,
    info: () => undefined,
    warn: () => warn("Chat adapter warning"),
    error: () =>
      warn("Chat adapter failed. Check credentials and permissions."),
  };
  return logger;
}

export class OwnerSlackAdapter extends DoorSlackAdapter {
  private readonly identity: OwnerSlack;
  constructor(value: OwnerSlack, logger: Logger, tellDoor: TellSlackDoor) {
    if (!value.adapter.appToken) throw new Error("Missing app token");
    super(
      {
        mode: "socket",
        botToken: value.adapter.botToken,
        appToken: value.adapter.appToken,
        botUserId: value.botUserId,
        logger,
      },
      tellDoor,
    );
    this.identity = value;
  }
  /** initialize() opens an unsupervised socket by default. Only SlackSocketLoop owns one. */
  protected override async startSocketMode(): Promise<void> {}
  protected override async routeSocketEvent(
    ...args: Parameters<SlackAdapter["routeSocketEvent"]>
  ): Promise<void> {
    const [body, , ack] = args;
    const team = z.object({ id: z.string() }).safeParse(body["team"]);
    const id = team.success ? team.data.id : body["team_id"];
    // An app token may see installations other than the bot token's workspace.
    if (
      id !== this.identity.teamId ||
      body["api_app_id"] !== this.identity.appId
    ) {
      await ack();
      return;
    }
    const event = z.object({ channel: z.string() }).safeParse(body["event"]);
    if (event.success) {
      const channel = event.data.channel;
      const allowed = channel.startsWith("D")
        ? this.identity.adapter.allowDMs
        : this.identity.adapter.allowedChannels.includes(channel);
      if (!allowed) {
        await ack();
        return;
      }
    }
    await super.routeSocketEvent(...args);
  }
}
