import type { DoorMessage } from "@brains/contracts";
import {
  escapeSlackText,
  markdownBoldToSlackMrkdwn,
  slackMrkdwnToMarkdown,
  unescapeSlackText,
} from "@chat-adapter/slack/format";
import { z } from "@brains/utils/zod";

export interface SlackFile {
  id: string;
  name?: string | null | undefined;
  size?: number | undefined;
  mimetype?: string | undefined;
  url_private_download?: string | undefined;
}
/** A message as Slack's API gives it, as far as a room takes it over. */
export interface SlackMessage {
  ts: string;
  subtype?: string | undefined;
  user?: string | undefined;
  bot_id?: string | undefined;
  username?: string | undefined;
  text: string;
  thread_ts?: string | undefined;
  latest_reply?: string | undefined;
  edited?: { ts: string } | undefined;
  files?: SlackFile[] | undefined;
}

const slackFileSchema: z.ZodType<SlackFile> = z.object({
  id: z.string(),
  name: z.string().nullish(),
  size: z.number().optional(),
  mimetype: z.string().optional(),
  url_private_download: z.string().optional(),
});
export const slackMessageSchema: z.ZodType<SlackMessage> = z.object({
  ts: z.string().regex(/^\d+\.\d+$/),
  subtype: z.string().optional(),
  user: z.string().optional(),
  bot_id: z.string().optional(),
  username: z.string().optional(),
  text: z.string().default(""),
  thread_ts: z.string().optional(),
  latest_reply: z.string().optional(),
  edited: z.object({ ts: z.string() }).optional(),
  files: z.array(slackFileSchema).optional(),
});

/** What people write; the others say that somebody joined, left and such. */
const SAID = [
  undefined,
  "bot_message",
  "file_share",
  "me_message",
  "thread_broadcast",
];
const isSaid = ({ subtype }: SlackMessage): boolean => SAID.includes(subtype);

/** A name, unless there is nothing in it. */
export function given(name: string | null | undefined): string | undefined {
  const trimmed = name?.trim();
  return trimmed === "" ? undefined : trimmed;
}
export const fileName = ({ name }: SlackFile): string => given(name) ?? "file";

const PERSON = /<@([A-Z0-9]+)(?:\|[^>]*)?>/g;

/** The people a message was written by and mentions. */
export function peopleIn(message: SlackMessage): string[] {
  const named = [...message.text.matchAll(PERSON)].map(([, id = ""]) => id);
  return [...new Set([...(message.user ? [message.user] : []), ...named])];
}

export function readSlackMessage(
  message: SlackMessage,
  bot: { userId: string; botId: string },
  names: ReadonlyMap<string, string>,
): DoorMessage {
  const { ts, user, bot_id: botId, username, edited, files = [] } = message;
  const said = isSaid(message);
  const nameOf = (id: string): string => names.get(id) ?? "someone";
  const threadTs = message.thread_ts;
  return {
    id: ts,
    sentAt: Math.round(Number(ts) * 1000),
    author: {
      id: user ?? botId ?? "unknown",
      name: given(username) ?? (user ? nameOf(user) : "An app"),
      isOwn: user === bot.userId || botId === bot.botId,
    },
    text: said ? textOf(message.text, nameOf) : "",
    ...(edited && { edited: edited.ts }),
    ...(threadTs && threadTs !== ts && { replyTo: threadTs }),
    mentions: said
      ? peopleIn({ ...message, user: undefined }).map((id) => ({
          id,
          name: nameOf(id),
          isBrain: id === bot.userId,
        }))
      : [],
    files: said
      ? files.map((file) => ({
          id: file.id,
          name: fileName(file),
          bytes: file.size ?? 0,
          ...(file.mimetype && { mediaType: file.mimetype }),
        }))
      : [],
  };
}

/** Change what is written, and leave code in it as it is. */
function outsideCode(
  text: string,
  change: (text: string) => string,
  code: (text: string) => string,
): string {
  return text
    .split(/(```[\s\S]*?```|`[^`\n]*`)/)
    .map((part, index) => (index % 2 === 0 ? change(part) : code(part)))
    .join("");
}

function textOf(text: string, nameOf: (id: string) => string): string {
  const named = text
    .replace(PERSON, (_, id: string) => `@${nameOf(id)}`)
    .replace(/<#[A-Z0-9]+\|([^>]+)>/g, "#$1")
    .replace(/<#[A-Z0-9]+>/g, "#channel")
    .replace(/<!subteam\^[^>|]+\|@?([^>]+)>/g, "@$1")
    .replace(/<!subteam\^[^>]+>/g, "@group")
    .replace(/<!(here|channel|everyone)(?:\|[^>]*)?>/g, "@$1")
    .replace(/<![^>|]+\|([^>]+)>/g, "$1")
    .replace(/<(?:mailto|tel):[^>|]+\|([^>]+)>/g, "$1");
  return outsideCode(named, slackMrkdwnToMarkdown, unescapeSlackText).trim();
}

/** What a room says, as Slack formats it; its people are marked already. */
export function toSlackText(text: string): string {
  return outsideCode(
    text,
    (part) =>
      markdownBoldToSlackMrkdwn(escapeSlackText(part))
        .replace(/~~(.+?)~~/g, "~$1~")
        .replace(/\[([^\]\n|]+)\]\((https?:\/\/[^\s)|]+)\)/g, "<$2|$1>")
        // The marks for people, which escaping took for ordinary signs.
        .replace(/&lt;@([A-Z0-9]+)&gt;/g, "<@$1>"),
    escapeSlackText,
  );
}
