import type { InterfaceRuntime } from "@brains/sdk/internal/interface-runtime";
import type { ChatFetch } from "./chat-input-builder";
import type {
  ChatConfig,
  DiscordChatAdapterConfig,
  SlackChatAdapterConfig,
} from "./config";
import type { DiscordConnection } from "./discord-connection";
import { DiscordDoor } from "./discord-door";
import type { ChatSlot, OwnerSlack } from "./owner-chat";
import type { Place, PlacedThread } from "./place-level";
import { SlackDoor } from "./slack-door";

interface ChatDoorsDeps {
  runtime: Pick<InterfaceRuntime, "logger" | "spaces">;
  config: ChatConfig;
  fetchFn: ChatFetch | undefined;
  discord: DiscordConnection;
  slack: ChatSlot<OwnerSlack>;
  placeOf: (thread: PlacedThread) => Promise<Place>;
}

/**
 * The doors to Discord and Slack: a room connected to a channel of another
 * chat app reads and writes it through the bot, which runs here.
 */
export function chatDoors({
  runtime,
  config,
  fetchFn,
  discord,
  slack,
  placeOf,
}: ChatDoorsDeps): { discordDoor: DiscordDoor; slackDoor: SlackDoor } {
  const isTeams = async (id: string, platform: string): Promise<boolean> => {
    const place = await placeOf({
      id,
      channelId: id,
      isDM: false,
      adapter: { name: platform },
    });
    return (
      place.kind === "shared" && place.audience.permissionLevel !== "public"
    );
  };
  const doorDeps = {
    fetch: (
      input: string | URL | Request,
      init?: RequestInit,
    ): Promise<Response> => (fetchFn ?? fetch)(input, init),
    now: Date.now,
    wait: (ms: number): Promise<void> => Bun.sleep(ms),
    failed: (message: string, error: unknown): void =>
      runtime.logger.warn(message, { error }),
  };
  const channelsOf = (
    platform: string,
    bots: Pick<DiscordChatAdapterConfig, "allowedChannels" | "teamChannels">[],
  ): string[] => [
    ...new Set([
      ...bots.flatMap(({ allowedChannels, teamChannels = [] }) => [
        ...allowedChannels,
        ...teamChannels,
      ]),
      ...runtime.spaces.flatMap((space) => {
        const [app, id = "", ...rest] = space.split(":");
        return app === platform && /^\w+$/.test(id) && rest.length === 0
          ? id
          : [];
      }),
    ]),
  ];
  const mayUse = (
    { allowedChannels }: { allowedChannels: string[] },
    channelId: string,
  ): boolean =>
    allowedChannels.length === 0 || allowedChannels.includes(channelId);
  const slackBot = (): SlackChatAdapterConfig | undefined =>
    config.adapters.slack ?? slack.value?.adapter;
  const slackDoor = new SlackDoor({
    ...doorDeps,
    botOf: (channelId): SlackChatAdapterConfig | undefined => {
      const bot = slackBot();
      // Paused, or yet to start: whoever asks can try again.
      if (!bot) throw new Error("The Slack bot does not run");
      return mayUse(bot, channelId) ? bot : undefined;
    },
    channelIds: (): string[] => {
      const bot = slackBot();
      return bot ? channelsOf("slack", [bot]) : [];
    },
    isTeams: (channelId): Promise<boolean> =>
      isTeams(`slack:${channelId}`, "slack"),
  });
  const discordDoor = new DiscordDoor({
    ...doorDeps,
    botOf: (channelId): DiscordChatAdapterConfig | undefined => {
      const operators = config.adapters.discord;
      if (!operators) return discord.botOf(channelId);
      return mayUse(operators, channelId) ? operators : undefined;
    },
    channelIds: (): string[] =>
      channelsOf(
        "discord",
        config.adapters.discord ? [config.adapters.discord] : discord.listening,
      ),
    isTeams: ({ guildId, channelId }): Promise<boolean> =>
      isTeams(`discord:${guildId}:${channelId}`, "discord"),
  });
  return { discordDoor, slackDoor };
}
