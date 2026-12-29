import type {
  DoorAnswer,
  DoorChannel,
  DoorMessage,
  DoorOpenAnswer,
  DoorPlace,
  DoorReadRequest,
  DoorWords,
  DoorWriteRequest,
  DoorWritten,
  RoomFile,
} from "@brains/contracts";
import { DOOR_PLATFORM_NAMES, ROOM_FILE_MAX_BYTES } from "@brains/contracts";
import { chunkMessage } from "@brains/utils/chunk-message";
import type { FetchLike } from "@brains/utils/fetch-like";
import { z } from "@brains/utils/zod";
import {
  excerpt,
  sendParts,
  withMentions,
  type ChannelDoor,
} from "./channel-door";
import type { DiscordChatAdapterConfig } from "./config";
import { discordMessageSchema, readDiscordMessage } from "./discord-message";
import { DoorGate, type OpenChannel as Entered } from "./door-gate";

const API = "https://discord.com/api/v10";
/** By which the brain knows its own webhook in a channel. */
const WEBHOOK_NAME = "Brain room";
const MESSAGE_LENGTH = 2000;
const PAGE = 100;
const TRIES = 4;
/** The longest to wait where Discord asks to slow down. */
const SLOW_DOWN_CAP_MS = 5_000;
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
const postedSchema = z.object({
  id: z.string(),
  channel_id: z.string().optional(),
});
const slowDownSchema = z.object({ retry_after: z.number() });

class DiscordError extends Error {
  readonly status: number;
  /** Discord's own number for what is wrong. */
  readonly code: number | undefined;
  constructor(status: number, method: string, code?: number) {
    // The path can hold a webhook's token.
    super(`Discord refused a ${method} request (${status})`);
    this.status = status;
    this.code = code;
  }
}
const refusalSchema = z.object({ code: z.number() });
/** The server asks two-factor sign-in of whoever may change things there. */
const NEEDS_TWO_FACTOR = 60003;
const isMissing = (error: unknown): boolean =>
  error instanceof DiscordError && error.status === 404;
/** Discord says no to what it is asked, and will again. */
const isRefused = (error: unknown): boolean =>
  error instanceof DiscordError && error.status === 400;
const isGone = (error: unknown): boolean =>
  error instanceof DiscordError && [403, 404].includes(error.status);

type OpenChannel = Entered<Bot, Channel>;

/**
 * The brain's Discord bot as a room's door: it reads and writes one channel
 * for the room. What people say in the room goes out through a webhook under
 * their own name, and what the brain says as the bot itself.
 *
 * Every call looks first whether the channel is still the team's.
 */
export class DiscordDoor implements ChannelDoor {
  private readonly deps: DiscordDoorDeps;
  private readonly gate: DoorGate<Bot, Channel>;
  private readonly webhooks = new Map<string, Webhook>();
  private readonly botUsers = new Map<string, string>();

  constructor(deps: DiscordDoorDeps) {
    this.deps = deps;
    this.gate = new DoorGate({
      ...deps,
      platform: "discord",
      app: DOOR_PLATFORM_NAMES.discord,
      look: (bot, id): Promise<Channel | undefined> => this.look(bot, id),
      isTeams: ({ guild_id: guildId }, channelId): Promise<boolean> =>
        deps.isTeams({ guildId, channelId }),
      isGone: (error): boolean => {
        // The channel may still be there, and its webhook gone.
        if (isGone(error)) this.webhooks.clear();
        return isGone(error);
      },
    });
  }

  channels(): Promise<DoorChannel[]> {
    return this.gate.channels();
  }

  async open(place: DoorPlace): Promise<DoorOpenAnswer> {
    const open = await this.gate.enter(place, true);
    if (!open) return { status: "closed" };
    const missing: string[] = [];
    try {
      await this.webhookOf(open);
    } catch (error) {
      if (!isGone(error)) throw error;
      missing.push(
        error instanceof DiscordError && error.code === NEEDS_TWO_FACTOR
          ? "two-factor authentication for the bot’s owner"
          : "Manage Webhooks",
      );
    }
    const newest = open.channel.last_message_id;
    // Without the right to read back, Discord answers that there is nothing.
    if (newest && !(await this.canRead(open)))
      missing.push("Read Message History");
    if (missing.length > 0) return { status: "not-allowed", missing };
    return {
      status: "open",
      name: open.channel.name,
      ...(newest && { newest }),
    };
  }

  private async canRead({ bot, channel }: OpenChannel): Promise<boolean> {
    const page = await this.asBot(
      bot,
      "GET",
      `/channels/${channel.id}/messages?limit=1`,
    );
    if (z.array(z.unknown()).parse(page).length > 0) return true;
    // Or everything in it was deleted, where the right itself tells.
    return this.isReadable({ bot, channel });
  }

  /** Whether the bot's own look at a message there says it is not there. */
  private async isReadable({ bot, channel }: OpenChannel): Promise<boolean> {
    try {
      await this.asBot(
        bot,
        "GET",
        `/channels/${channel.id}/messages/${channel.last_message_id}`,
      );
      return true;
    } catch (error) {
      if (!(error instanceof DiscordError)) throw error;
      return error.status === 404;
    }
  }

  read(
    input: DoorReadRequest,
  ): Promise<DoorAnswer<{ messages: DoorMessage[] }>> {
    return this.gate.at(input, async (open) => {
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
    return this.gate.at(input, async (open) => {
      const raw = await this.messageOf(open, input.messageId);
      if (!raw) return {};
      const userId = await this.botUserOf(open.bot);
      return { message: readDiscordMessage(raw, { ...open.bot, userId }) };
    });
  }

  file(
    input: DoorPlace & { messageId: string; fileId: string },
  ): Promise<DoorAnswer<{ file?: RoomFile | undefined }>> {
    return this.gate.at(input, async (open) => {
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

  write(input: DoorWriteRequest): Promise<DoorAnswer<DoorWritten>> {
    return this.gate.at(input, async (open) => {
      const { file, sent = 0 } = input;
      const texts = wordsOf(input, open.channel);
      try {
        if (file && sent === 0) {
          const id = await this.sendFile(open, input, file, texts[0] ?? "");
          return { messageIds: [id], isAll: texts.length <= 1 };
        }
        return await sendParts(texts, this.partSender(open, input), sent);
      } catch (error) {
        // Discord will not take it, however often it is asked.
        if (isRefused(error)) return { messageIds: [], isAll: true };
        throw error;
      }
    });
  }

  edit(
    input: DoorPlace & DoorWords & { messageIds: string[] },
  ): Promise<DoorAnswer<{ messageIds: string[] }>> {
    return this.gate.at(input, async (open) => {
      const texts = wordsOf(input, open.channel);
      const kept = input.messageIds.slice(0, texts.length);
      for (const [index, id] of kept.entries()) {
        await this.onWritten(open, input.as, "PATCH", id, {
          content: texts[index],
          allowed_mentions: { parse: [] },
        }).catch((error: unknown) => {
          // Somebody deleted it there, or it cannot say this: it stays.
          if (!isMissing(error) && !isRefused(error)) throw error;
        });
      }
      await this.takeBack(open, input.as, input.messageIds.slice(texts.length));
      const { messageIds } = await sendParts(
        texts,
        this.partSender(open, input),
        kept.length,
      );
      return { messageIds: [...kept, ...messageIds] };
    });
  }

  delete(
    input: DoorPlace & { as?: string | undefined; messageIds: string[] },
  ): Promise<DoorAnswer<{ messageIds: string[] }>> {
    return this.gate.at(input, async (open) => {
      await this.takeBack(open, input.as, input.messageIds);
      return { messageIds: input.messageIds };
    });
  }

  private async look(bot: Bot, id: string): Promise<Channel | undefined> {
    try {
      const { data: channel } = channelSchema.safeParse(
        await this.asBot(bot, "GET", `/channels/${id}`),
      );
      return channel && TEXT_CHANNELS.includes(channel.type)
        ? channel
        : undefined;
    } catch (error) {
      if (!isGone(error)) throw error;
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

  private partSender(
    open: OpenChannel,
    words: DoorWords,
  ): Parameters<typeof sendParts>[1] {
    return (content, isFirst) => this.send(open, words, { content }, isFirst);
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
      const posted = postedSchema.parse(
        await this.request("POST", path, {}, payload),
      );
      if (!posted.channel_id || posted.channel_id === open.channel.id)
        return posted.id;
      // Somebody moved the webhook: nothing may stay in that other channel.
      this.webhooks.delete(open.channel.id);
      await this.request(
        "DELETE",
        `/webhooks/${id}/${token}/messages/${posted.id}`,
        {},
      );
      throw new DiscordError(404, "POST");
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
    caption: string,
  ): Promise<string> {
    try {
      return await this.send(open, words, { content: caption }, true, file);
    } catch (error) {
      if (!(error instanceof DiscordError) || error.status !== 413) throw error;
      const note = `${file.name} (too large for Discord; it is in the room)`;
      const content = [note, caption].filter(Boolean).join("\n");
      return this.send(
        open,
        words,
        { content: content.slice(0, MESSAGE_LENGTH) },
        true,
      );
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
    if (!response.ok) {
      const refusal = refusalSchema.safeParse(
        await response.json().catch(() => undefined),
      );
      throw new DiscordError(response.status, method, refusal.data?.code);
    }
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
  const named = withMentions(text, mentions);
  // A webhook cannot answer a message, so it says which one it is about.
  const about =
    as && answers
      ? `-# ↪ [${excerpt(`${answers.name}: ${answers.text}`)}](https://discord.com/channels/${guildId}/${id}/${answers.messageId})\n`
      : "";
  return chunkMessage(`${about}${named}`, MESSAGE_LENGTH);
}
