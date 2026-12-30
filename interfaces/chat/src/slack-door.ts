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
import { sendParts, withMentions, type ChannelDoor } from "./channel-door";
import type { SlackChatAdapterConfig } from "./config";
import { DoorGate, type OpenChannel as Entered } from "./door-gate";
import {
  isRefusedBySlack,
  isSlackError,
  SlackApi,
  SlackError,
} from "./slack-api";
import {
  fileName,
  given,
  markPerson,
  peopleIn,
  readSlackMessage,
  slackMessageSchema,
  toSlackText,
  withoutMarks,
  type SlackMessage,
} from "./slack-message";

const PAGE = 200;
/** How much of the end of a channel it looks at again: each thread in it is
 * a request more, and Slack allows some 50 a minute. */
const RECENT = 50;
/** How many pages back it looks for where it was. */
const PAGES = 200;
/** How many threads it looks at again, those last written in first. */
const RECENT_THREADS = 15;
/** Whether another organization reads along has to be known soon. */
const CHANNEL_MS = 10_000;
/** Slack advises to keep a message under 4000; marks and signs take room. */
const MESSAGE_LENGTH = 3500;
const SENT_LENGTH = 3900;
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
  has_more: z.boolean().optional(),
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

const UNSAYABLE = [
  "no_text",
  "msg_too_long",
  "msg_blocks_too_long",
  "invalid_arguments",
];
/** The app may do without the right to files. */
const isFileRefused = (error: unknown): boolean =>
  isRefusedBySlack(error) || isSlackError(error, "missing_scope");

type OpenChannel = Entered<Bot, Channel>;

/** A thread something was said in, each time anew. */
interface HeardThread {
  /** The last answer found since: until that was taken over, it is looked for. */
  last?: string | undefined;
}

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
  private readonly threads = new Map<string, Map<string, HeardThread>>();

  constructor(deps: SlackDoorDeps) {
    this.deps = deps;
    this.api = new SlackApi(deps);
    this.gate = new DoorGate({
      ...deps,
      channelMs: CHANNEL_MS,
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
    const known = [...(this.threads.get(channelId) ?? [])].filter(
      ([id]) => id !== threadId,
    );
    this.threads.set(
      channelId,
      new Map([...known.slice(1 - THREADS), [threadId, {}]]),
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
    const missing = needed.filter((scope) => scopes && !scopes.has(scope));
    if (missing.length > 0) return { status: "not-allowed", missing };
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
        // Slack sends whoever may not have it to its sign-in page.
        redirect: "manual",
      });
      if (response.status >= 300 && response.status < 500) return {};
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

  write(input: DoorWriteRequest): Promise<DoorAnswer<DoorWritten>> {
    return this.gate.at(input, async (open) => {
      const { file, answers, sent = 0 } = input;
      const threadId =
        answers && (await this.threadOf(open, answers.messageId));
      const texts = partsOf(input);
      const send = this.partSender(open, input, threadId);
      try {
        if (file && sent === 0) {
          const id = await this.sendFile(
            open,
            input,
            file,
            texts[0] ?? "",
            threadId,
          );
          return { messageIds: [id], isAll: texts.length <= 1 };
        }
        return await sendParts(texts, send, sent);
      } catch (error) {
        // Slack will not take these words. Any other no is about the app or
        // the channel, and would swallow whatever is said after it too.
        if (!isSlackError(error, ...UNSAYABLE)) throw error;
        return { messageIds: [], isAll: true };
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
          // Somebody deleted it there, or Slack lets nobody change it any more.
          if (isGone(error) || !isRefusedBySlack(error)) throw error;
        });
      }
      await this.takeBack(open, input.messageIds.slice(texts.length));
      const [first] = kept;
      const threadId =
        texts.length > kept.length && first
          ? await this.threadOf(open, first)
          : undefined;
      // Outside a thread, a later part stands on its own.
      const inThread = threadId === first ? undefined : threadId;
      const { messageIds } = await sendParts(
        texts,
        this.partSender(open, input, inThread),
        kept.length,
      );
      return { messageIds: [...kept, ...messageIds] };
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
   *
   * Reading takes several requests, and people go on writing. Whatever is
   * passed on moves the reader past everything before it, so once there are
   * answers from threads it is all read again, up to the newest of the first
   * time: nothing from before that can be missing then.
   */
  private async pageOf(
    open: OpenChannel,
    after?: string,
  ): Promise<SlackMessage[]> {
    const first = await this.lookOver(open, after);
    const newest = first.messages.at(-1)?.ts;
    if (!newest || !first.hasAnswers) return first.messages;
    const { messages } = await this.lookOver(open, after);
    return messages.filter(({ ts }) => !isLater(ts, newest));
  }

  private async lookOver(
    open: OpenChannel,
    after: string | undefined,
  ): Promise<{ messages: SlackMessage[]; hasAnswers: boolean }> {
    const main = await this.history(open, after);
    const from = after ?? main.at(0)?.ts ?? "0";
    const about = main
      .flatMap(({ ts, latest_reply: latest }) =>
        latest && isLater(latest, from) ? [{ ts, latest }] : [],
      )
      .sort((a, b) => (isLater(b.latest, a.latest) ? 1 : -1))
      .slice(0, after ? undefined : RECENT_THREADS)
      .map(({ ts }) => ts);
    const heard = after
      ? this.heardSince(open.channel.id, after)
      : new Map<string, HeardThread>();
    const answers: SlackMessage[] = [];
    for (const threadId of new Set([...about, ...heard.keys()])) {
      const found = await this.repliesIn(open, threadId, from);
      answers.push(...found);
      // Hearing of the thread again meanwhile put another in this one's place.
      const thread = heard.get(threadId);
      if (thread)
        thread.last = [thread.last, ...found.map(({ ts }) => ts)]
          .filter((ts) => ts !== undefined)
          .sort(byTime)
          .at(-1);
    }
    const all = new Map([...answers, ...main].map((one) => [one.ts, one]));
    return {
      hasAnswers: answers.length > 0,
      messages: [...all.values()]
        .filter((one) => !isGoneFrom(one))
        .filter(({ ts }) => after === undefined || isLater(ts, after))
        .sort((a, b) => byTime(a.ts, b.ts)),
    };
  }

  /** The threads something may still be in that was not taken over. */
  private heardSince(
    channelId: string,
    after: string,
  ): Map<string, HeardThread> {
    const known = this.threads.get(channelId) ?? new Map<string, HeardThread>();
    for (const [id, { last }] of known)
      if (last !== undefined && !isLater(last, after)) known.delete(id);
    return new Map(known);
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
    // A page can be shorter than asked for and still not be the last.
    const isEnough =
      after === undefined || !oldest || !isLater(oldest.ts, after);
    if (isEnough || !page.has_more) return messages;
    if (pagesLeft <= 1) {
      this.deps.failed(
        "More was said on Slack than can be taken over; the oldest is left out",
        new Error(`Nothing before ${oldest.ts}`),
      );
      return messages;
    }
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

  private partSender(
    open: OpenChannel,
    { as }: DoorWords,
    threadId: string | undefined,
  ): (text: string) => Promise<string> {
    return async (text) => {
      const sent = await this.asBot(open, "chat.postMessage", {
        text,
        username: as && nameFor(as),
        thread_ts: threadId,
        unfurl_links: false,
      });
      return sentSchema.parse(sent).ts;
    };
  }

  /** As a file, or by its name where Slack or its admins refuse it. */
  private async sendFile(
    open: OpenChannel,
    words: DoorWords,
    file: RoomFile,
    caption: string,
    threadId: string | undefined,
  ): Promise<string> {
    try {
      return await this.upload(open, words, file, caption, threadId);
    } catch (error) {
      if (isGone(error) || !isFileRefused(error)) throw error;
      const note = `${file.name} (Slack did not take this file; it is in the room)`;
      const text = [toSlackText(withoutMarks(note)), caption]
        .filter(Boolean)
        .join("\n");
      return this.partSender(open, words, threadId)(text);
    }
  }

  private async upload(
    open: OpenChannel,
    { as }: DoorWords,
    { name, mediaType, data }: RoomFile,
    caption: string,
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
      initial_comment: caption || undefined,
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
            if (isGone(error) || !isRefusedBySlack(error)) throw error;
          },
        );
      // A file outlives its message, for everyone who has its link.
      for (const file of files)
        await this.api
          .call(open.bot.botToken, "files.delete", { file })
          .catch((error: unknown) => {
            if (!isFileRefused(error)) throw error;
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

const byTime = (a: string, b: string): number => (isLater(a, b) ? 1 : -1);

/** Slack's ids say when, to the microsecond, in seconds. */
function isLater(one: string, other: string): boolean {
  const [a = "0", aRest = ""] = one.split(".");
  const [b = "0", bRest = ""] = other.split(".");
  return a === b ? aRest > bRest : Number(a) > Number(b);
}

const nameFor = (name: string): string => given(name.slice(0, 80)) ?? "Someone";

/** The words as Slack shows them, in as many messages as they take. */
function partsOf({ text, mentions }: DoorWords): string[] {
  const marked = withMentions(withoutMarks(text), mentions, markPerson);
  // Escaping makes some texts longer, those with code in them most.
  const cut = (length: number): string[] => {
    const parts = chunkMessage(marked, length).map(toSlackText);
    return length > 500 && parts.some((part) => part.length > SENT_LENGTH)
      ? cut(Math.floor(length / 2))
      : parts;
  };
  return cut(MESSAGE_LENGTH);
}
