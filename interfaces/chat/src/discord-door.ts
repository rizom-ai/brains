import type {
  DoorAnswer,
  DoorChannel,
  DoorMessage,
  DoorOpenAnswer,
  DoorPlace,
  DoorReadRequest,
  DoorWords,
  RoomFile,
} from "@brains/contracts";
import { ROOM_FILE_MAX_BYTES } from "@brains/contracts";
import { chunkMessage } from "@brains/utils/chunk-message";
import type { FetchLike } from "@brains/utils/fetch-like";
import { z } from "@brains/utils/zod";
import type { DiscordChatAdapterConfig } from "./config";
import { discordMessageSchema, readDiscordMessage } from "./discord-message";

const API = "https://discord.com/api/v10";
/** By which the brain knows its own webhook in a channel. */
const WEBHOOK_NAME = "Brain room";
const MESSAGE_LENGTH = 2000;
const PAGE = 100;
/** How long a channel's name counts as known. */
const CHANNEL_MS = 60_000;
const TRIES = 4;
/** The longest to wait where Discord asks to slow down. */
const SLOW_DOWN_CAP_MS = 5_000;
const EXCERPT_LENGTH = 80;
/** Where Discord keeps what people attach. */
const FILE_HOSTS = ["cdn.discordapp.com", "media.discordapp.net"];

type Bot = Pick<DiscordChatAdapterConfig, "applicationId" | "botToken">;

export interface DiscordDoorDeps {
  /** The bot that may be in this channel; throws while it does not run. */
  botOf(channelId: string): Bot | undefined;
  /** The channels its settings name. */
  channelIds(): string[];
  /** Whether an admin says only the team reads it. */
  isTeams(channel: { guildId: string; channelId: string }): Promise<boolean>;
  fetch: FetchLike;
  now(): number;
  wait(ms: number): Promise<void>;
  failed(message: string, error: unknown): void;
}

const channelSchema = z.object({
  id: z.string(),
  type: z.number(),
  name: z.string().min(1),
  guild_id: z.string(),
  last_message_id: z.string().nullish(),
});
type Channel = z.output<typeof channelSchema>;
/** A text and an announcement channel. */
const TEXT_CHANNELS = [0, 5];
const webhookSchema = z.object({
  id: z.string(),
  name: z.string().nullish(),
  token: z.string().optional(),
  application_id: z.string().nullish(),
});
interface Webhook {
  id: string;
  token: string;
}
const sentSchema = z.object({ id: z.string() });
const slowDownSchema = z.object({ retry_after: z.number() });

class DiscordError extends Error {
  readonly status: number;
  constructor(status: number, method: string) {
    // The path can hold a webhook's token.
    super(`Discord refused a ${method} request (${status})`);
    this.status = status;
  }
}
const isGone = (error: unknown): boolean =>
  error instanceof DiscordError && [403, 404].includes(error.status);

interface OpenChannel {
  bot: Bot;
  channel: Channel;
}

/**
 * The brain's Discord bot as a room's door: it reads and writes one channel
 * for the room. What people say in the room goes out through a webhook under
 * their own name, and what the brain says as the bot itself.
 *
 * Every call looks first whether the channel is still the team's.
 */
export class DiscordDoor {
  private readonly deps: DiscordDoorDeps;
  private readonly channelsKnown = new Map<
    string,
    { channel: Channel; at: number }
  >();
  private readonly webhooks = new Map<string, Webhook>();
  private readonly botUsers = new Map<string, string>();

  constructor(deps: DiscordDoorDeps) {
    this.deps = deps;
  }

  async channels(): Promise<DoorChannel[]> {
    const found = await Promise.all(
      this.deps.channelIds().map(async (id): Promise<DoorChannel[]> => {
        try {
          const bot = this.deps.botOf(id);
          const channel = bot && (await this.channelOf(bot, id));
          return channel
            ? [
                {
                  platform: "discord",
                  channelId: id,
                  name: channel.name,
                  isTeams: await this.isTeams(channel),
                },
              ]
            : [];
        } catch (error) {
          // Its bot is not running or not answering; the others may be.
          this.deps.failed("Could not look at a Discord channel", error);
          return [];
        }
      }),
    );
    return found.flat();
  }

  async open(place: DoorPlace): Promise<DoorOpenAnswer> {
    const open = await this.enter(place, true);
    if (!open) return { status: "closed" };
    try {
      await this.webhookOf(open);
    } catch (error) {
      if (isGone(error)) return { status: "not-allowed" };
      throw error;
    }
    const newest = open.channel.last_message_id;
    return {
      status: "open",
      name: open.channel.name,
      ...(newest && { newest }),
    };
  }

  read(
    input: DoorReadRequest,
  ): Promise<DoorAnswer<{ messages: DoorMessage[] }>> {
    return this.at(input, async (open) => {
      const query = new URLSearchParams({
        limit: String(PAGE),
        ...(input.after && { after: input.after }),
      });
      const page = z
        .array(discordMessageSchema)
        .parse(
          await this.asBot(
            open.bot,
            "GET",
            `/channels/${open.channel.id}/messages?${query}`,
          ),
        );
      const botUser = await this.botUserOf(open.bot);
      return {
        messages: page
          .map((message) =>
            readDiscordMessage(message, { ...open.bot, userId: botUser }),
          )
          .sort((a, b) => (BigInt(a.id) < BigInt(b.id) ? -1 : 1)),
      };
    });
  }

  find(
    input: DoorPlace & { messageId: string },
  ): Promise<DoorAnswer<{ message?: DoorMessage | undefined }>> {
    return this.at(input, async (open) => {
      const raw = await this.messageOf(open, input.messageId);
      if (!raw) return {};
      const userId = await this.botUserOf(open.bot);
      return { message: readDiscordMessage(raw, { ...open.bot, userId }) };
    });
  }

  file(
    input: DoorPlace & { messageId: string; fileId: string },
  ): Promise<DoorAnswer<{ file?: RoomFile | undefined }>> {
    return this.at(input, async (open) => {
      const message = await this.messageOf(open, input.messageId);
      const attachment = message?.attachments.find(
        ({ id }) => id === input.fileId,
      );
      if (!attachment || attachment.size > ROOM_FILE_MAX_BYTES) return {};
      const url = new URL(attachment.url);
      if (url.protocol !== "https:" || !FILE_HOSTS.includes(url.hostname))
        return {};
      const response = await this.deps.fetch(url.href, { redirect: "error" });
      if (response.status === 404) return {};
      if (!response.ok) throw new DiscordError(response.status, "GET");
      const data = new Uint8Array(await response.arrayBuffer());
      if (data.byteLength > ROOM_FILE_MAX_BYTES) return {};
      return {
        file: {
          name: attachment.filename,
          mediaType: attachment.content_type ?? "application/octet-stream",
          data,
        },
      };
    });
  }

  write(
    input: DoorPlace & DoorWords & { file?: RoomFile | undefined },
  ): Promise<DoorAnswer<{ messageIds: string[] }>> {
    return this.at(input, async (open) => {
      const { file } = input;
      try {
        if (file)
          return { messageIds: [await this.sendFile(open, input, file)] };
        const texts = wordsOf(input, open.channel);
        return { messageIds: await this.sendAll(open, input, texts) };
      } catch (error) {
        // Discord will not take it, however often it is asked.
        if (error instanceof DiscordError && error.status === 400)
          return { messageIds: [] };
        throw error;
      }
    });
  }

  edit(
    input: DoorPlace & DoorWords & { messageIds: string[] },
  ): Promise<DoorAnswer<{ messageIds: string[] }>> {
    return this.at(input, async (open) => {
      const texts = wordsOf(input, open.channel);
      const kept = input.messageIds.slice(0, texts.length);
      for (const [index, id] of kept.entries()) {
        await this.onWritten(open, input.as, "PATCH", id, {
          content: texts[index],
          allowed_mentions: { parse: [] },
        }).catch((error: unknown) => {
          // Somebody deleted it there; there is nothing to change.
          if (!(error instanceof DiscordError) || error.status !== 404)
            throw error;
        });
      }
      await this.takeBack(open, input.as, input.messageIds.slice(texts.length));
      const more = texts.slice(kept.length);
      return {
        messageIds: [...kept, ...(await this.sendAll(open, input, more))],
      };
    });
  }

  delete(
    input: DoorPlace & { as?: string | undefined; messageIds: string[] },
  ): Promise<DoorAnswer<{ messageIds: string[] }>> {
    return this.at(input, async (open) => {
      await this.takeBack(open, input.as, input.messageIds);
      return { messageIds: input.messageIds };
    });
  }

  /** Do something in a channel that is still the team's to read. */
  private async at<T extends object>(
    place: DoorPlace,
    work: (open: OpenChannel) => Promise<T>,
  ): Promise<DoorAnswer<T>> {
    const open = await this.enter(place);
    if (!open) return { status: "closed" };
    try {
      return { status: "open", ...(await work(open)) };
    } catch (error) {
      if (!isGone(error)) throw error;
      // The channel, or the bot's place in it, may be what is gone.
      this.webhooks.delete(place.channelId);
      if (!(await this.enter(place, true))) return { status: "closed" };
      throw error;
    }
  }

  private async enter(
    { channelId }: DoorPlace,
    anew = false,
  ): Promise<OpenChannel | undefined> {
    const bot = this.deps.botOf(channelId);
    if (!bot) return undefined;
    const channel = await this.channelOf(bot, channelId, anew);
    return channel && (await this.isTeams(channel))
      ? { bot, channel }
      : undefined;
  }

  private isTeams({ id, guild_id: guildId }: Channel): Promise<boolean> {
    return this.deps.isTeams({ guildId, channelId: id });
  }

  private async channelOf(
    bot: Bot,
    id: string,
    anew = false,
  ): Promise<Channel | undefined> {
    const known = this.channelsKnown.get(id);
    if (known && !anew && this.deps.now() - known.at < CHANNEL_MS)
      return known.channel;
    try {
      const { data: channel } = channelSchema.safeParse(
        await this.asBot(bot, "GET", `/channels/${id}`),
      );
      if (!channel || !TEXT_CHANNELS.includes(channel.type)) return undefined;
      this.channelsKnown.set(id, { channel, at: this.deps.now() });
      return channel;
    } catch (error) {
      if (!isGone(error)) throw error;
      this.channelsKnown.delete(id);
      return undefined;
    }
  }

  private async messageOf(
    { bot, channel }: OpenChannel,
    messageId: string,
  ): Promise<z.output<typeof discordMessageSchema> | undefined> {
    try {
      return discordMessageSchema.parse(
        await this.asBot(
          bot,
          "GET",
          `/channels/${channel.id}/messages/${encodeURIComponent(messageId)}`,
        ),
      );
    } catch (error) {
      if (error instanceof DiscordError && error.status === 404)
        return undefined;
      throw error;
    }
  }

  private async botUserOf(bot: Bot): Promise<string> {
    const known = this.botUsers.get(bot.applicationId);
    if (known) return known;
    const { id } = sentSchema.parse(await this.asBot(bot, "GET", "/users/@me"));
    this.botUsers.set(bot.applicationId, id);
    return id;
  }

  private async webhookOf({ bot, channel }: OpenChannel): Promise<Webhook> {
    const known = this.webhooks.get(channel.id);
    if (known) return known;
    const path = `/channels/${channel.id}/webhooks`;
    const existing = z
      .array(webhookSchema)
      .parse(await this.asBot(bot, "GET", path))
      .find(
        (one) =>
          one.application_id === bot.applicationId &&
          one.name === WEBHOOK_NAME &&
          one.token,
      );
    const { id, token = "" } =
      existing ??
      webhookSchema.parse(
        await this.asBot(bot, "POST", path, { name: WEBHOOK_NAME }),
      );
    const webhook = { id, token };
    this.webhooks.set(channel.id, webhook);
    return webhook;
  }

  /**
   * One after the other. What was sent stays sent when a later part fails:
   * saying it all again would say the first part twice.
   */
  private async sendAll(
    open: OpenChannel,
    words: DoorWords,
    texts: string[],
  ): Promise<string[]> {
    return texts.reduce<Promise<string[]>>(async (before, content, index) => {
      const sent = await before;
      if (sent.length < index) return sent;
      try {
        return [
          ...sent,
          await this.send(open, words, { content }, index === 0),
        ];
      } catch (error) {
        if (index === 0) throw error;
        return sent;
      }
    }, Promise.resolve([]));
  }

  private async send(
    open: OpenChannel,
    { as, answers, mentions }: DoorWords,
    message: { content: string },
    isFirst: boolean,
    file?: RoomFile,
  ): Promise<string> {
    const allowed_mentions = {
      // Nobody in the room can call everyone in the channel.
      parse: [],
      users: isFirst ? [...new Set(mentions.map(({ id }) => id))] : [],
      replied_user: true,
    };
    const body = {
      ...message,
      allowed_mentions,
      ...(as && { username: webhookName(as) }),
      ...(!as &&
        answers &&
        isFirst && {
          message_reference: {
            message_id: answers.messageId,
            fail_if_not_exists: false,
          },
        }),
    };
    const payload = file ? withFile(body, file) : body;
    if (!as) {
      const path = `/channels/${open.channel.id}/messages`;
      return sentSchema.parse(await this.asBot(open.bot, "POST", path, payload))
        .id;
    }
    const attempt = async (): Promise<string> => {
      const { id, token } = await this.webhookOf(open);
      const path = `/webhooks/${id}/${token}?wait=true`;
      return sentSchema.parse(await this.request("POST", path, {}, payload)).id;
    };
    try {
      return await attempt();
    } catch (error) {
      if (!(error instanceof DiscordError) || error.status !== 404) throw error;
      // Somebody deleted the webhook; a new one does as well.
      this.webhooks.delete(open.channel.id);
      return attempt();
    }
  }

  private async sendFile(
    open: OpenChannel,
    words: DoorWords,
    file: RoomFile,
  ): Promise<string> {
    try {
      return await this.send(open, words, { content: "" }, true, file);
    } catch (error) {
      if (!(error instanceof DiscordError) || error.status !== 413) throw error;
      const content = `${file.name} (too large for Discord; it is in the room)`;
      return this.send(open, words, { content }, true);
    }
  }

  private async takeBack(
    open: OpenChannel,
    as: string | undefined,
    messageIds: string[],
  ): Promise<void> {
    for (const id of messageIds) {
      try {
        await this.onWritten(open, as, "DELETE", id);
      } catch (error) {
        if (!(error instanceof DiscordError) || error.status !== 404)
          throw error;
        // Gone, or written through a webhook that somebody deleted since.
        if (as)
          await this.onWritten(open, undefined, "DELETE", id).catch(
            (again: unknown) => {
              if (!isGone(again)) throw again;
            },
          );
      }
    }
  }

  /** Change what the webhook or the bot wrote, as the one that wrote it. */
  private async onWritten(
    open: OpenChannel,
    as: string | undefined,
    method: "PATCH" | "DELETE",
    messageId: string,
    body?: unknown,
  ): Promise<void> {
    const message = `messages/${encodeURIComponent(messageId)}`;
    if (as) {
      const { id, token } = await this.webhookOf(open);
      await this.request(
        method,
        `/webhooks/${id}/${token}/${message}`,
        {},
        body,
      );
      return;
    }
    const path = `/channels/${open.channel.id}/${message}`;
    await this.asBot(open.bot, method, path, body);
  }

  private asBot(
    bot: Bot,
    method: "GET" | "POST" | "PATCH" | "DELETE",
    path: string,
    body?: unknown,
  ): Promise<unknown> {
    return this.request(
      method,
      path,
      { Authorization: `Bot ${bot.botToken}` },
      body,
    );
  }

  private async request(
    method: string,
    path: string,
    headers: Record<string, string>,
    body?: unknown,
    triesLeft = TRIES,
  ): Promise<unknown> {
    const isForm = body instanceof FormData;
    const response = await this.deps.fetch(`${API}${path}`, {
      method,
      headers: {
        ...headers,
        ...(body !== undefined && !isForm
          ? { "Content-Type": "application/json" }
          : {}),
      },
      ...(body !== undefined && { body: isForm ? body : JSON.stringify(body) }),
      redirect: "error",
    });
    if (response.status === 429 && triesLeft > 1) {
      const { data } = slowDownSchema.safeParse(
        await response.json().catch(() => undefined),
      );
      const asked = (data?.retry_after ?? 1) * 1000;
      await this.deps.wait(Math.min(asked, SLOW_DOWN_CAP_MS));
      return this.request(method, path, headers, body, triesLeft - 1);
    }
    if (!response.ok) throw new DiscordError(response.status, method);
    return response.status === 204 ? undefined : response.json();
  }
}

/** Discord refuses its own name in a webhook's, and an empty or long one. */
function webhookName(name: string): string {
  return (
    name
      .replace(
        /discord/gi,
        (word) => `${word.slice(0, 4)}\u200b${word.slice(4)}`,
      )
      .replace(/clyde/gi, (word) => `${word.slice(0, 2)}\u200b${word.slice(2)}`)
      .trim()
      .slice(0, 80) || "Someone"
  );
}

function withFile(
  body: unknown,
  { name, mediaType, data }: RoomFile,
): FormData {
  const form = new FormData();
  form.set("payload_json", JSON.stringify(body));
  form.set("files[0]", new Blob([data], { type: mediaType }), name);
  return form;
}

/** The words as Discord shows them, in as many messages as they take. */
function wordsOf(
  { as, text, answers, mentions }: DoorWords,
  { id, guild_id: guildId }: Channel,
): string[] {
  const named = [...mentions]
    .sort((a, b) => b.name.length - a.name.length)
    .reduce(
      (said, one) => said.replaceAll(`@${one.name}`, `<@${one.id}>`),
      text,
    );
  // A webhook cannot answer a message, so it says which one it is about.
  const about =
    as && answers
      ? `-# ↪ [${plain(`${answers.name}: ${answers.text}`)}](https://discord.com/channels/${guildId}/${id}/${answers.messageId})\n`
      : "";
  return chunkMessage(`${about}${named}`, MESSAGE_LENGTH);
}

function plain(text: string): string {
  const line = text.replace(/\s+/g, " ").replace(/[[\]()<>*_`~|\\]/g, "");
  const characters = [...line];
  return characters.length > EXCERPT_LENGTH
    ? `${characters.slice(0, EXCERPT_LENGTH).join("")}…`
    : line;
}
