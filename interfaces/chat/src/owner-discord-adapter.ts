import type { DiscordAdapter } from "@chat-adapter/discord";
import type { Logger } from "chat";
import type { TellDoor } from "./door-answers";
import { DoorDiscordAdapter } from "./door-discord-adapter";
import type { DiscordChatAdapterConfig } from "./config";

/** The upstream gateway logs part of each message and creates a thread on
 * mentions *before* invoking Chat's handlers. Enforce the delegated scope here
 * as well as in the controller, before either can happen. */
export class OwnerDiscordAdapter extends DoorDiscordAdapter {
  private readonly policy: DiscordChatAdapterConfig;

  constructor(
    policy: DiscordChatAdapterConfig,
    warn: (message: string) => void,
    tellDoor: TellDoor,
  ) {
    const logger: Logger = {
      child: () => logger,
      debug: () => undefined,
      info: () => undefined,
      warn: () => warn("Discord adapter warning"),
      error: () =>
        warn("Discord adapter error. Check the bot, intent and permissions."),
    };
    super(
      {
        botToken: policy.botToken,
        applicationId: policy.applicationId,
        publicKey: policy.publicKey,
        logger,
      },
      tellDoor,
    );
    this.policy = policy;
  }

  protected override async handleGatewayMessage(
    message: Parameters<DiscordAdapter["handleGatewayMessage"]>[0],
    mentioned: boolean,
  ): Promise<void> {
    if (!message.guildId) {
      if (!this.policy.allowDMs) return;
    } else {
      const id = message.channel.isThread()
        ? message.channel.parentId
        : message.channelId;
      if (!id || !this.policy.allowedChannels.includes(id)) return;
    }
    // With automatic threads off, Chat still detects the bot ID in the
    // message itself. Discord DMs never need a new thread.
    await super.handleGatewayMessage(
      message,
      mentioned && this.policy.useThreads && Boolean(message.guildId),
    );
  }

  // This connection owns its gateway. Signed Discord interactions still work,
  // but a second, forwarded gateway would bypass the channel check above.
  protected override handleForwardedGatewayEvent(): Promise<Response> {
    return Promise.resolve(new Response(null, { status: 403 }));
  }
}
