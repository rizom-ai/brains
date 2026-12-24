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
import { DOOR_PLATFORM_NAMES, ROOM_FILE_MAX_BYTES } from "@brains/contracts";
import { chunkMessage } from "@brains/utils/chunk-message";
import type { FetchLike } from "@brains/utils/fetch-like";
import { z } from "@brains/utils/zod";
import { sendParts, withMentions, type ChannelDoor } from "./channel-door";
import type { SlackChatAdapterConfig } from "./config";
import { DoorGate, type OpenChannel as Entered } from "./door-gate";
import { isSlackError, SlackApi, SlackError } from "./slack-api";
import {
  fileName,
  given,
  peopleIn,
  readSlackMessage,
  slackMessageSchema,
  toSlackText,
  type SlackMessage,
} from "./slack-message";

const PAGE = 200;
/** How much of the end of a channel it looks at again: each thread in it is
 * a request more, and Slack allows some 50 a minute. */
const RECENT = 50;
/** How many pages back it looks for where it was. */
const PAGES = 20;
/** Slack advises to keep a message under 4000; marks and signs take room. */
const MESSAGE_LENGTH = 3500;
/** How long a person's name counts as known. */
const NAME_MS = 60 * 60_000;
/** How many threads a channel keeps in mind that something was said in. */
const THREADS = 50;
/** How often to look for the message a file became, and how long between. */
const LOOKS = 6;
const LOOK_MS = 500;
/** Where Slack keeps what people attach, and takes what the brain does. */
const FILE_HOST = "files.slack.com";

type Bot = Pick<SlackChatAdapterConfig, "botToken">;

export interface SlackDoorDeps {
  /** The bot that may be in this channel; throws while it does not run. */
  botOf(channelId: string): Bot | undefined;
  /** The channels its settings name. */
  channelIds(): string[];
  /** Whether an admin says only the team reads it. */
  isTeams(channelId: string): Promise<boolean>;
  fetch: FetchLike;
  now(): number;
  wait(ms: number): Promise<void>;
  failed(message: string, error: unknown): void;
}

const channelSchema = z.object({
  channel: z.object({
    id: z.string(),
    name: z.string().min(1),
    is_member: z.boolean().optional(),
    is_private: z.boolean().optional(),
    is_archived: z.boolean().optional(),
    is_ext_shared: z.boolean().optional(),
    is_pending_ext_shared: z.boolean().optional(),
  }),
});
type Channel = z.output<typeof channelSchema>["channel"];
const pageSchema = z.object({
  messages: z.array(slackMessageSchema),
  response_metadata: z.object({ next_cursor: z.string().optional() }).nullish(),
});
type Page = z.output<typeof pageSchema>;
const sentSchema = z.object({ ts: z.string() });
const botSchema = z.object({ user_id: z.string(), bot_id: z.string() });
const userSchema = z.object({
  user: z.object({
    name: z.string().optional(),
    real_name: z.string().optional(),
    profile: z
      .object({
        display_name: z.string().optional(),
        real_name: z.string().optional(),
      })
      .optional(),
  }),
});
const uploadSchema = z.object({ upload_url: z.string(), file_id: z.string() });
const sharesSchema = z.record(z.string(), z.array(sentSchema));
const sharedSchema = z.object({
  file: z.object({
    shares: z
      .object({
        public: sharesSchema.optional(),
        private: sharesSchema.optional(),
      })
      .optional(),
  }),
});

/** The bot is not in the channel any more, or the channel is not there. */
const isGone = (error: unknown): boolean =>
  isSlackError(error, "channel_not_found", "not_in_channel", "is_archived");
const isMessageGone = (error: unknown): boolean =>
  isSlackError(error, "message_not_found", "thread_not_found");

type OpenChannel = Entered<Bot, Channel>;

/**
 * The brain's Slack app as a room's door. What people say in the room goes
 * out under their own name, and what the brain says as the app itself.
 *
 * An answer in a Slack thread answers, in the room, the message the thread
 * is about; an answer in the room goes into the thread of what it answers.
 */
export class SlackDoor implements ChannelDoor {
  private readonly deps: SlackDoorDeps;
  private readonly api: SlackApi;
  private readonly gate: DoorGate<Bot, Channel>;
  private readonly bots = new Map<string, z.output<typeof botSchema>>();
  private readonly names = new Map<string, { name: string; at: number }>();
  /** Threads to look in, however old the message they are about. */
  private readonly threads = new Map<string, string[]>();

  constructor(deps: SlackDoorDeps) {
    this.deps = deps;
    this.api = new SlackApi(deps);
    this.gate = new DoorGate({
      ...deps,
      platform: "slack",
      app: DOOR_PLATFORM_NAMES.slack,
      look: (bot, id): Promise<Channel | undefined> => this.look(bot, id),
      // Slack itself says when another organization reads along.
      isTeams: async (channel, channelId): Promise<boolean> =>
        !channel.is_ext_shared &&
        !channel.is_pending_ext_shared &&
        (await deps.isTeams(channelId)),
      isGone,
    });
  }

  /** Something was said in a thread, which may be about an old message. */
  heardIn(channelId: string, threadId: string): void {
    const known = this.threads.get(channelId) ?? [];
    this.threads.set(
      channelId,
      [threadId, ...known.filter((id) => id !== threadId)].slice(0, THREADS),
    );
  }

  channels(): Promise<DoorChannel[]> {
    return this.gate.channels();
  }

  async open(place: DoorPlace): Promise<DoorOpenAnswer> {
    const open = await this.gate.enter(place, true);
    if (!open) return { status: "closed" };
    const { bot, channel } = open;
    const scopes = await this.api.scopes(bot.botToken);
    const needed = [
      "chat:write",
      "chat:write.customize",
      "users:read",
      channel.is_private ? "groups:history" : "channels:history",
    ];
    if (scopes && needed.some((scope) => !scopes.has(scope)))
      return { status: "not-allowed" };
    const newest = (await this.pageOf(open)).at(-1)?.ts;
    return {
      status: "open",
      name: channel.name,
      ...(newest && { newest }),
    };
  }

  read(
    input: DoorReadRequest,
  ): Promise<DoorAnswer<{ messages: DoorMessage[] }>> {
    return this.gate.at(input, async (open) => ({
      messages: await this.readAll(open, await this.pageOf(open, input.after)),
    }));
  }

  find(
    input: DoorPlace & { messageId: string },
  ): Promise<DoorAnswer<{ message?: DoorMessage | undefined }>> {
    return this.gate.at(input, async (open) => {
      const raw = await this.messageOf(open, input.messageId);
      if (!raw) return {};
      const [message] = await this.readAll(open, [raw]);
      return { message };
    });
  }

  file(
    input: DoorPlace & { messageId: string; fileId: string },
  ): Promise<DoorAnswer<{ file?: RoomFile | undefined }>> {
    return this.gate.at(input, async (open) => {
      const message = await this.messageOf(open, input.messageId);
      const file = message?.files?.find(({ id }) => id === input.fileId);
      if (!file?.url_private_download) return {};
      if ((file.size ?? 0) > ROOM_FILE_MAX_BYTES) return {};
      const url = new URL(file.url_private_download);
      if (url.protocol !== "https:" || url.hostname !== FILE_HOST) return {};
      const response = await this.deps.fetch(url.href, {
        headers: { Authorization: `Bearer ${open.bot.botToken}` },
        redirect: "error",
      });
      if (response.status === 404) return {};
      if (!response.ok)
        throw new SlackError("a file", `http_${response.status}`);
      const mediaType = file.mimetype ?? "application/octet-stream";
      // Without the right to files, Slack answers with its sign-in page.
      const isPage = response.headers
        .get("content-type")
        ?.startsWith("text/html");
      if (isPage && mediaType !== "text/html") return {};
      const data = new Uint8Array(await response.arrayBuffer());
      return data.byteLength > ROOM_FILE_MAX_BYTES
        ? {}
        : { file: { name: fileName(file), mediaType, data } };
    });
  }

  write(
    input: DoorPlace & DoorWords & { file?: RoomFile | undefined },
  ): Promise<DoorAnswer<{ messageIds: string[] }>> {
    return this.gate.at(input, async (open) => {
      const { file, answers } = input;
      const threadId =
        answers && (await this.threadOf(open, answers.messageId));
      try {
        return {
          messageIds: file
            ? [await this.sendFile(open, input, file, threadId)]
            : await this.sendAll(open, input, partsOf(input), threadId),
        };
      } catch (error) {
        // Slack will not take it, however often it is asked.
        if (isSlackError(error, "no_text", "msg_too_long", "invalid_arguments"))
          return { messageIds: [] };
        throw error;
      }
    });
  }

  edit(
    input: DoorPlace & DoorWords & { messageIds: string[] },
  ): Promise<DoorAnswer<{ messageIds: string[] }>> {
    return this.gate.at(input, async (open) => {
      const texts = partsOf(input);
      const kept = input.messageIds.slice(0, texts.length);
      for (const [index, ts] of kept.entries()) {
        await this.asBot(open, "chat.update", {
          ts,
          text: texts[index],
        }).catch((error: unknown) => {
          // Somebody deleted it there; there is nothing to change.
          if (!isMessageGone(error)) throw error;
        });
      }
      await this.takeBack(open, input.messageIds.slice(texts.length));
      const more = texts.slice(kept.length);
      const [first] = kept;
      const threadId =
        more.length > 0 && first ? await this.threadOf(open, first) : undefined;
      // Outside a thread, a later part stands on its own.
      const inThread = threadId === first ? undefined : threadId;
      return {
        messageIds: [
          ...kept,
          ...(await this.sendAll(open, input, more, inThread)),
        ],
      };
    });
  }

  delete(
    input: DoorPlace & { as?: string | undefined; messageIds: string[] },
  ): Promise<DoorAnswer<{ messageIds: string[] }>> {
    return this.gate.at(input, async (open) => {
      await this.takeBack(open, input.messageIds);
      return { messageIds: input.messageIds };
    });
  }

  private async look(
    { botToken }: Bot,
    id: string,
  ): Promise<Channel | undefined> {
    try {
      const { channel } = channelSchema.parse(
        await this.api.call(botToken, "conversations.info", { channel: id }),
      );
      return channel.is_member && !channel.is_archived ? channel : undefined;
    } catch (error) {
      if (!isGone(error)) throw error;
      return undefined;
    }
  }

  /**
   * What was said after a message, or lately, oldest first. Slack keeps what
   * is said in threads apart; the message a thread is about says when
   * something last was.
   */
  private async pageOf(
    open: OpenChannel,
    after?: string,
  ): Promise<SlackMessage[]> {
    const channelId = open.channel.id;
    const main = await this.history(open, after);
    const from = after ?? main.at(0)?.ts ?? "0";
    const about = main.flatMap(({ ts, latest_reply: latest }) =>
      latest && isLater(latest, from) ? [ts] : [],
    );
    const heard = after ? (this.threads.get(channelId) ?? []) : [];
    const threads = [...new Set([...about, ...heard])];
    const replies: SlackMessage[] = [];
    for (const threadId of threads)
      replies.push(...(await this.repliesIn(open, threadId, from)));
    // Looked in now; the next thing said there is told again.
    const later = this.threads.get(channelId) ?? [];
    this.threads.set(
      channelId,
      later.filter((id) => !heard.includes(id)),
    );
    const all = new Map([...replies, ...main].map((one) => [one.ts, one]));
    return [...all.values()]
      .filter((one) => !isGoneFrom(one))
      .filter(({ ts }) => after === undefined || isLater(ts, after))
      .sort((a, b) => (isLater(a.ts, b.ts) ? 1 : -1));
  }

  /** The channel's own messages, oldest first, back to one at least. */
  private async history(
    open: OpenChannel,
    after: string | undefined,
    latest?: string,
    pagesLeft = PAGES,
  ): Promise<SlackMessage[]> {
    const limit = after === undefined ? RECENT : PAGE;
    const page = await this.pageAt(open, "conversations.history", {
      ...(latest && { latest }),
      limit: String(limit),
    });
    const messages = [...page.messages].reverse();
    const [oldest] = messages;
    const isEnough =
      after === undefined ||
      !oldest ||
      !isLater(oldest.ts, after) ||
      page.messages.length < PAGE ||
      pagesLeft <= 1;
    if (isEnough) return messages;
    const before = await this.history(open, after, oldest.ts, pagesLeft - 1);
    return [...before, ...messages];
  }

  private async repliesIn(
    open: OpenChannel,
    threadId: string,
    after: string,
    cursor?: string,
  ): Promise<SlackMessage[]> {
    try {
      const page = await this.pageAt(open, "conversations.replies", {
        ts: threadId,
        oldest: after,
        cursor,
      });
      const next = page.response_metadata?.next_cursor;
      const more = next
        ? await this.repliesIn(open, threadId, after, next)
        : [];
      // Slack puts the message a thread is about before its answers.
      return [...page.messages.filter(({ ts }) => ts !== threadId), ...more];
    } catch (error) {
      if (!isMessageGone(error)) throw error;
      return [];
    }
  }

  private async pageAt(
    open: OpenChannel,
    method: string,
    values: Record<string, string | undefined>,
  ): Promise<Page> {
    const body = await this.asBot(open, method, { limit: PAGE, ...values });
    return pageSchema.parse(body);
  }

  private async messageOf(
    open: OpenChannel,
    messageId: string,
  ): Promise<SlackMessage | undefined> {
    try {
      const { messages } = pageSchema.parse(
        await this.asBot(open, "conversations.replies", {
          ts: messageId,
          latest: messageId,
          oldest: messageId,
          inclusive: true,
          limit: 1,
        }),
      );
      const found = messages.find(({ ts }) => ts === messageId);
      return found && isGoneFrom(found) ? undefined : found;
    } catch (error) {
      if (!isMessageGone(error)) throw error;
      return undefined;
    }
  }

  /** The message the thread is about in which an answer to this one goes. */
  private async threadOf(
    open: OpenChannel,
    messageId: string,
  ): Promise<string | undefined> {
    const message = await this.messageOf(open, messageId);
    return message && (message.thread_ts ?? message.ts);
  }

  private async readAll(
    open: OpenChannel,
    messages: SlackMessage[],
  ): Promise<DoorMessage[]> {
    const { user_id: userId, bot_id: botId } = await this.identityOf(open.bot);
    const people = [...new Set(messages.flatMap(peopleIn))];
    const names = new Map<string, string>();
    for (const id of people) names.set(id, await this.nameOf(open.bot, id));
    return messages.map((message) =>
      readSlackMessage(message, { userId, botId }, names),
    );
  }

  private async identityOf({
    botToken,
  }: Bot): Promise<z.output<typeof botSchema>> {
    const known = this.bots.get(botToken);
    if (known) return known;
    const bot = botSchema.parse(await this.api.call(botToken, "auth.test", {}));
    this.bots.set(botToken, bot);
    return bot;
  }

  private async nameOf({ botToken }: Bot, id: string): Promise<string> {
    const known = this.names.get(id);
    if (known && this.deps.now() - known.at < NAME_MS) return known.name;
    try {
      const { user } = userSchema.parse(
        await this.api.call(botToken, "users.info", { user: id }),
      );
      const name =
        [
          user.profile?.display_name,
          user.profile?.real_name,
          user.real_name,
          user.name,
        ]
          .map(given)
          .find((one) => one !== undefined) ?? "Someone";
      this.names.set(id, { name, at: this.deps.now() });
      return name;
    } catch (error) {
      if (!isSlackError(error, "user_not_found", "user_not_visible"))
        throw error;
      return known?.name ?? "Someone";
    }
  }

  private sendAll(
    open: OpenChannel,
    { as }: DoorWords,
    texts: string[],
    threadId: string | undefined,
  ): Promise<string[]> {
    return sendParts(texts, async (text) => {
      const sent = await this.asBot(open, "chat.postMessage", {
        text,
        username: as && nameFor(as),
        thread_ts: threadId,
        unfurl_links: false,
      });
      return sentSchema.parse(sent).ts;
    });
  }

  private async sendFile(
    open: OpenChannel,
    { as }: DoorWords,
    { name, mediaType, data }: RoomFile,
    threadId: string | undefined,
  ): Promise<string> {
    const { bot, channel } = open;
    const { upload_url: href, file_id: fileId } = uploadSchema.parse(
      await this.api.call(bot.botToken, "files.getUploadURLExternal", {
        filename: name,
        length: data.byteLength,
      }),
    );
    const url = new URL(href);
    if (url.protocol !== "https:" || url.hostname !== FILE_HOST)
      throw new Error("Slack gave an unknown place for a file");
    const uploaded = await this.deps.fetch(url.href, {
      method: "POST",
      headers: { "Content-Type": mediaType },
      body: new Blob([data], { type: mediaType }),
      redirect: "error",
    });
    if (!uploaded.ok) throw new SlackError("a file", `http_${uploaded.status}`);
    await this.api.call(bot.botToken, "files.completeUploadExternal", {
      files: JSON.stringify([{ id: fileId, title: name }]),
      channel_id: channel.id,
      thread_ts: threadId,
      username: as && nameFor(as),
    });
    // The file stands for its message where Slack does not say which it is.
    return (await this.sharedAs(open, fileId)) ?? fileId;
  }

  /** Slack makes the message of a file a moment after taking the file. */
  private async sharedAs(
    open: OpenChannel,
    fileId: string,
    looks = LOOKS,
  ): Promise<string | undefined> {
    const { data } = sharedSchema.safeParse(
      await this.api
        .call(open.bot.botToken, "files.info", { file: fileId })
        .catch(() => undefined),
    );
    const { public: inPublic, private: inPrivate } = data?.file.shares ?? {};
    const shares = { ...inPublic, ...inPrivate }[open.channel.id];
    const ts = shares?.[0]?.ts;
    if (ts || looks <= 1) return ts;
    await this.deps.wait(LOOK_MS);
    return this.sharedAs(open, fileId, looks - 1);
  }

  private async takeBack(
    open: OpenChannel,
    messageIds: string[],
  ): Promise<void> {
    for (const id of messageIds) {
      const isFile = !id.includes(".");
      const files = isFile
        ? [id]
        : ((await this.messageOf(open, id))?.files ?? []).map((one) => one.id);
      if (!isFile)
        await this.asBot(open, "chat.delete", { ts: id }).catch(
          (error: unknown) => {
            if (!isMessageGone(error)) throw error;
          },
        );
      // A file outlives its message, for everyone who has its link.
      for (const file of files)
        await this.api
          .call(open.bot.botToken, "files.delete", { file })
          .catch((error: unknown) => {
            if (!isSlackError(error, "file_not_found", "file_deleted"))
              throw error;
          });
    }
  }

  private asBot(
    { bot, channel }: OpenChannel,
    method: string,
    values: Parameters<SlackApi["call"]>[2],
  ): Promise<unknown> {
    return this.api.call(bot.botToken, method, {
      channel: channel.id,
      ...values,
    });
  }
}

/** Of a deleted message with answers, a mark stays where it was. */
const isGoneFrom = ({ subtype }: SlackMessage): boolean =>
  subtype === "tombstone";

/** Slack's ids say when, to the microsecond, in seconds. */
function isLater(one: string, other: string): boolean {
  const [a = "0", aRest = ""] = one.split(".");
  const [b = "0", bRest = ""] = other.split(".");
  return a === b ? aRest > bRest : Number(a) > Number(b);
}

const nameFor = (name: string): string => given(name.slice(0, 80)) ?? "Someone";

/** The words as Slack shows them, in as many messages as they take. */
function partsOf({ text, mentions }: DoorWords): string[] {
  return chunkMessage(withMentions(text, mentions), MESSAGE_LENGTH).map(
    toSlackText,
  );
}
