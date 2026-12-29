import {
  spaceNoticeContentSchema,
  type SpaceNoticeAction,
  type SpaceNoticeContent,
  type SpaceNoticeRequest,
  type SpaceNoticeResult,
} from "@brains/contracts";
import { coerceConversationMetadata } from "@brains/sdk/internal/interface-runtime";
import type { FetchLike } from "@brains/utils/fetch-like";
import type { ActionEvent, CardElement } from "chat";
import { SPACE_NOTICE_ACTION } from "./chat-cards";
import { getChatConversationId } from "./chat-metadata";
import type { ChatSdkApp } from "./chat-sdk-app";
import { addDiscordReaction } from "./discord-message-components";
import { getSpaceThreadId } from "./discord-routing";
import type { Place } from "./place-level";
import { findPostedNotice, type NoticeSearch } from "./posted-notice";

export interface SpaceNoticeDeps {
  app: Pick<ChatSdkApp, "channel"> | undefined;
  /** For reactions; a brain without Discord posts without them. */
  discordBotToken: string | undefined;
  logger: {
    debug: (message: string, context?: Record<string, unknown>) => void;
  };
  fetchFn?: FetchLike | undefined;
}

/** The notice as a card: its lines, then one button per action. */
export function spaceNoticeCard(request: SpaceNoticeContent): CardElement {
  return {
    type: "card",
    title: request.title,
    children: [
      ...request.lines.map((content) => ({ type: "text" as const, content })),
      ...(request.actions.length > 0
        ? [
            {
              type: "actions" as const,
              children: request.actions.map((action) => ({
                type: "button" as const,
                id: SPACE_NOTICE_ACTION,
                label: action.label,
                value: action.value,
              })),
            },
          ]
        : []),
    ],
  };
}

/** The notice where nothing can be pressed: its title over its lines. */
function spaceNoticeText({ title, lines }: SpaceNoticeContent): string {
  return [`**${title}**`, ...lines.map((line) => `- ${line}`)].join("\n");
}

/**
 * Whether a notice about a space's conversation may be posted there. It is
 * made from what was said there lately, so once strangers can read the space
 * it waits, in the poster's hands, until nothing it draws on was the team's.
 */
export function noticeFitsPlace(
  place: Place,
  recent: readonly { metadata?: unknown }[],
  intendedGroup: string | undefined,
): boolean {
  // A queued notice can outlive the messages in the recent history window.
  if (
    intendedGroup !== undefined &&
    (place.kind !== "shared" || place.audience.groupId !== intendedGroup)
  )
    return false;
  if (place.kind === "private") return true;
  const { permissionLevel, groupId } = place.audience;
  return !recent.some(({ metadata }) => {
    const said = coerceConversationMetadata(metadata);
    // What a group said is for that group alone.
    if (said["groupId"] !== undefined && said["groupId"] !== groupId)
      return true;
    const level = said["userPermissionLevel"];
    return (
      permissionLevel !== "trusted" &&
      (level === "trusted" || level === "admin")
    );
  });
}

/**
 * The message an earlier try left in the space, if any. Posting late is better
 * than posting twice: where nobody can tell, it is not posted again unless a
 * person asked for that.
 */
async function alreadyPosted(
  app: Pick<ChatSdkApp, "channel">,
  { channelId, tried }: SpaceNoticeRequest,
): Promise<string | undefined> {
  if (!tried) return undefined;
  const search = await findPostedNotice(app.channel(channelId), tried).catch(
    (error: unknown): NoticeSearch => {
      if (tried.postIfUnsure) return { outcome: "unsure" };
      throw error;
    },
  );
  if (search.outcome === "found") return search.messageId;
  if (search.outcome === "unsure" && !tried.postIfUnsure)
    throw new Error("The notice may be in the space already");
  return undefined;
}

/** Post a space notice and react to the messages it is about. */
export async function postSpaceNotice(
  deps: SpaceNoticeDeps,
  request: SpaceNoticeRequest,
): Promise<SpaceNoticeResult> {
  if (!deps.app) throw new Error("The chat app is not built");
  // Matrix shows neither cards nor buttons, so there it is a message.
  const messageId =
    (await alreadyPosted(deps.app, request)) ??
    (
      await deps.app
        .channel(request.channelId)
        .post(
          request.interfaceType === "matrix"
            ? { markdown: spaceNoticeText(request) }
            : { card: spaceNoticeCard(request) },
        )
    ).id;
  const botToken = deps.discordBotToken;
  if (request.interfaceType === "discord" && botToken) {
    await Promise.all(
      request.reactions.map((reaction) =>
        addDiscordReaction({
          threadId: request.channelId,
          messageId: reaction.messageId,
          emoji: reaction.emoji,
          botToken,
          logger: deps.logger,
          ...(deps.fetchFn ? { fetchFn: deps.fetchFn } : {}),
        }),
      ),
    );
  }
  return { messageId };
}

/** Ask the plugin that posted a notice about a click; its answer, if any. */
export type AskNoticePoster = (action: SpaceNoticeAction) => Promise<unknown>;

/**
 * A click on a space notice's button. The notice's poster decides what it
 * means and answers with the notice's new content, which replaces the notice;
 * without an answer the notice stays as it is.
 */
export async function handleSpaceNoticeAction(
  ask: AskNoticePoster,
  event: Pick<
    ActionEvent,
    "adapter" | "thread" | "threadId" | "messageId" | "value" | "user"
  >,
): Promise<void> {
  if (!event.thread || !event.value) return;
  const answer = await ask({
    conversationId: getChatConversationId(
      event.adapter.name,
      getSpaceThreadId(event.thread),
    ),
    noticeMessageId: event.messageId,
    value: event.value,
    by: event.user.fullName || event.user.userName,
  });
  const content = spaceNoticeContentSchema.safeParse(answer);
  if (!content.success) return;
  await event.adapter.editMessage(event.threadId, event.messageId, {
    card: spaceNoticeCard(content.data),
  });
}
