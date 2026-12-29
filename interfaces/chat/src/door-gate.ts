import type {
  DoorAnswer,
  DoorChannel,
  DoorPlace,
  DoorPlatform,
} from "@brains/contracts";

/** How long what is known of a channel counts, unless its app says other. */
const CHANNEL_MS = 60_000;

export interface DoorGateDeps<Bot, Channel extends { name: string }> {
  platform: DoorPlatform;
  /** What people call the app, for the log. */
  app: string;
  /** The bot that may be in this channel; throws while it does not run. */
  botOf(channelId: string): Bot | undefined;
  /** The channels its settings name. */
  channelIds(): string[];
  /** The channel as the app has it; nothing where the bot cannot be. */
  look(bot: Bot, channelId: string): Promise<Channel | undefined>;
  /** Whether an admin says only the team reads it. */
  isTeams(channel: Channel, channelId: string): Promise<boolean>;
  /** Whether a failure means that the bot may no longer be there. */
  isGone(error: unknown): boolean;
  now(): number;
  channelMs?: number | undefined;
  failed(message: string, error: unknown): void;
}

export interface OpenChannel<Bot, Channel> {
  bot: Bot;
  channel: Channel;
}

/** Lets the brain into a channel for as long as it is the team's to read. */
export class DoorGate<Bot, Channel extends { name: string }> {
  private readonly deps: DoorGateDeps<Bot, Channel>;
  private readonly known = new Map<string, { channel: Channel; at: number }>();

  constructor(deps: DoorGateDeps<Bot, Channel>) {
    this.deps = deps;
  }

  /** The channels the bots are in. */
  async channels(): Promise<DoorChannel[]> {
    const { deps } = this;
    const found = await Promise.all(
      deps.channelIds().map(async (channelId): Promise<DoorChannel[]> => {
        try {
          const bot = deps.botOf(channelId);
          const channel = bot && (await this.channelOf(bot, channelId));
          if (!channel) return [];
          const isTeams = await deps.isTeams(channel, channelId);
          const { platform } = deps;
          return [{ platform, channelId, name: channel.name, isTeams }];
        } catch (error) {
          // Its bot is not running or not answering; the others may be.
          deps.failed(`Could not look at a ${deps.app} channel`, error);
          return [];
        }
      }),
    );
    return found.flat();
  }

  /** The channel, if it is the team's; `anew` looks at it again. */
  async enter(
    { channelId }: DoorPlace,
    anew = false,
  ): Promise<OpenChannel<Bot, Channel> | undefined> {
    const bot = this.deps.botOf(channelId);
    if (!bot) return undefined;
    const channel = await this.channelOf(bot, channelId, anew);
    return channel && (await this.deps.isTeams(channel, channelId))
      ? { bot, channel }
      : undefined;
  }

  /** Do something in a channel that is still the team's to read. */
  async at<T extends object>(
    place: DoorPlace,
    work: (open: OpenChannel<Bot, Channel>) => Promise<T>,
  ): Promise<DoorAnswer<T>> {
    const open = await this.enter(place);
    if (!open) return { status: "closed" };
    try {
      return { status: "open", ...(await work(open)) };
    } catch (error) {
      if (!this.deps.isGone(error)) throw error;
      // The channel, or the bot's place in it, may be what is gone.
      if (!(await this.enter(place, true))) return { status: "closed" };
      throw error;
    }
  }

  private async channelOf(
    bot: Bot,
    channelId: string,
    anew = false,
  ): Promise<Channel | undefined> {
    const known = this.known.get(channelId);
    if (
      known &&
      !anew &&
      this.deps.now() - known.at < (this.deps.channelMs ?? CHANNEL_MS)
    )
      return known.channel;
    const channel = await this.deps.look(bot, channelId);
    if (channel) this.known.set(channelId, { channel, at: this.deps.now() });
    else this.known.delete(channelId);
    return channel;
  }
}
