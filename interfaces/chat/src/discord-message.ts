import type { DoorMessage } from "@brains/contracts";
import { z } from "@brains/utils/zod";

interface DiscordUser {
  id: string;
  username: string;
  global_name?: string | null | undefined;
}
interface DiscordAttachment {
  id: string;
  filename: string;
  size: number;
  url: string;
  content_type?: string | null | undefined;
}
/** A message as Discord's API gives it, as far as a room takes it over. */
export interface DiscordMessage {
  id: string;
  type: number;
  content: string;
  timestamp: string;
  edited_timestamp?: string | null | undefined;
  author: DiscordUser;
  webhook_id?: string | undefined;
  application_id?: string | undefined;
  mentions: DiscordUser[];
  attachments: DiscordAttachment[];
  sticker_items?: { name: string }[] | undefined;
  embeds?:
    | { title?: string | undefined; description?: string | undefined }[]
    | undefined;
  message_reference?: { message_id?: string | undefined } | null | undefined;
  message_snapshots?:
    { message: { content?: string | undefined } }[] | undefined;
}

const user = z.object({
  id: z.string(),
  username: z.string(),
  global_name: z.string().nullish(),
});
export const discordMessageSchema: z.ZodType<DiscordMessage> = z.object({
  id: z.string().regex(/^\d+$/),
  type: z.number(),
  content: z.string().default(""),
  timestamp: z.string(),
  edited_timestamp: z.string().nullish(),
  author: user,
  webhook_id: z.string().optional(),
  application_id: z.string().optional(),
  mentions: z.array(user).default([]),
  attachments: z
    .array(
      z.object({
        id: z.string(),
        filename: z.string().min(1),
        size: z.number(),
        url: z.url(),
        content_type: z.string().nullish(),
      }),
    )
    .default([]),
  sticker_items: z.array(z.object({ name: z.string() })).optional(),
  embeds: z
    .array(
      z.object({
        title: z.string().optional(),
        description: z.string().optional(),
      }),
    )
    .optional(),
  message_reference: z.object({ message_id: z.string().optional() }).nullish(),
  message_snapshots: z
    .array(z.object({ message: z.object({ content: z.string().optional() }) }))
    .optional(),
});

const REPLY = 19;
/** What people write; the others say that somebody joined, pinned and such. */
const SAID = [0, REPLY];

const nameOf = ({ global_name: name, username }: DiscordUser): string => {
  const chosen = name?.trim() ?? "";
  return chosen === "" ? username : chosen;
};

export function readDiscordMessage(
  message: DiscordMessage,
  bot: { applicationId: string; userId: string },
): DoorMessage {
  const { author, mentions, edited_timestamp: edited } = message;
  const isSaid = SAID.includes(message.type);
  const isOwn =
    author.id === bot.userId ||
    (message.webhook_id !== undefined &&
      message.application_id === bot.applicationId);
  const replyTo =
    message.type === REPLY ? message.message_reference?.message_id : undefined;
  return {
    id: message.id,
    sentAt: Date.parse(message.timestamp),
    author: { id: author.id, name: nameOf(author), isOwn },
    text: isSaid ? textOf(message) : "",
    ...(edited && { edited }),
    ...(replyTo && { replyTo }),
    mentions: mentions.map((one) => ({
      id: one.id,
      name: nameOf(one),
      isBrain: one.id === bot.userId,
    })),
    files: isSaid
      ? message.attachments.map(
          ({ id, filename, size, content_type: type }) => ({
            id,
            name: filename,
            bytes: size,
            ...(type && { mediaType: type }),
          }),
        )
      : [],
  };
}

function textOf(message: DiscordMessage): string {
  const forwarded = message.message_snapshots
    ?.map(({ message: one }) => one.content?.trim())
    .filter(Boolean)
    .map((content) => `Forwarded: ${content}`);
  const said = [
    message.content,
    ...(forwarded ?? []),
    ...(message.sticker_items ?? []).map(({ name }) => `[sticker: ${name}]`),
  ].filter(Boolean);
  // Other bots often say everything in a card.
  const cards = (message.embeds ?? []).flatMap(({ title, description }) =>
    [title, description].filter(Boolean),
  );
  const text = (
    said.length > 0 || message.attachments.length > 0 ? said : cards
  ).join("\n");
  const names = new Map(message.mentions.map((one) => [one.id, nameOf(one)]));
  return text
    .replace(/<@!?(\d+)>/g, (_, id: string) => `@${names.get(id) ?? "someone"}`)
    .replace(/<@&\d+>/g, "@role")
    .replace(/<#\d+>/g, "#channel")
    .replace(/<a?(:\w+:)\d+>/g, "$1");
}
