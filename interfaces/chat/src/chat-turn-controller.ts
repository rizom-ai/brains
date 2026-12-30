import type { ChatHost } from "./chat-host";
import {
  isDoorAccount,
  spaceNoticeActionContract,
  type DoorSpeaker,
} from "@brains/contracts";
import {
  captureUrlViaAgent,
  matchSpaceSelector,
} from "@brains/sdk/internal/interface-runtime";
import type { ActionEvent, Message, MessageContext } from "chat";
import type {
  ChatConfig,
  DiscordChatAdapterConfig,
  MatrixChatAdapterConfig,
  SlackChatAdapterConfig,
} from "./config";
import { answeringTo } from "./answering";
import type { ChatInputBuilder } from "./chat-input-builder";
import { roomEntryAttachment, type ReadEntry } from "./room-entry";
import { isOfTeam, resolveOwnIdentity, resolveSpeaker } from "./chat-identity";
import type {
  ChatIdentityAccess,
  ChatIdentityResolution,
} from "./chat-identity";
import { postBudgetRefusal, withPublicChatBudget } from "./public-chat-budget";
import {
  APPROVAL_CANCEL_ACTION,
  APPROVAL_CONFIRM_ACTION,
  APPROVAL_PLAYBOOK_ACTION,
  PROMPT_ACTION,
  SPACE_NOTICE_ACTION,
} from "./chat-cards";
import {
  buildChatActionEventMetadata,
  buildChatCoalescedAgentInput,
  buildChatSpaceMessageMetadata,
  buildChatUserMessageMetadata,
  getChatConversationId,
} from "./chat-metadata";
import {
  formatChatErrorPayload,
  formatChatNoticePayload,
  toPlatformPostOutput,
} from "./chat-output";
import {
  chunkForChannel,
  ownsChatPlatform,
  toPlatformText,
} from "./chat-platform";
import type { ChatResponseCoordinator } from "./chat-response-coordinator";
import type { ChatSdkApp } from "./chat-sdk-app";
import type { ChatUploadCoordinator } from "./chat-upload-coordinator";
import {
  getPermissionContext,
  getSpaceId,
  getSpaceThreadId,
  isAllowedChannel,
  isKnownBot,
  isMentionOf,
  nativeChannelId,
  shouldHandleChatAction,
  shouldRouteChatMessage,
} from "./discord-routing";
import {
  audienceFor,
  readersFor,
  contentLevel,
  onlyTeamReads,
  type Asker,
  type Place,
  type PlacedThread,
} from "./place-level";
import { matrixClientOf } from "./matrix-client";
import type { PromptActionStore } from "./prompt-action-store";
import { handleSpaceNoticeAction } from "./space-notice";
import type { ChannelNames } from "./channel-names";
import type { SubscriptionRouter } from "./subscription-router";
import type { ThreadRegistry } from "./thread-registry";
import type { ChatPlatform, ChatThread } from "./types";

const URL_PATTERN = /https?:\/\/\S+/i;
const ANY_MESSAGE_PATTERN = /[\s\S]+/;

interface ChatTurnHost {
  context: ChatHost;
  startProcessingInput: (channelId: string) => void;
  endProcessingInput: (
    channelId: string,
    conversationId: string,
  ) => Promise<void>;
  extractCaptureableUrls: (
    content: string,
    blockedDomains: string[],
  ) => string[];
}

interface ChatTurnControllerDeps {
  config: ChatConfig;
  host: ChatTurnHost;
  promptActions: PromptActionStore;
  threadRegistry: ThreadRegistry;
  owner?: string;
  subscriptionRouter: SubscriptionRouter;
  chatInputBuilder: ChatInputBuilder;
  uploadCoordinator: ChatUploadCoordinator;
  responseCoordinator: ChatResponseCoordinator;
  /** Resolved per call so production reads the auth service mounted at boot. */
  identityAccess: () => ChatIdentityAccess | undefined;
  /** Whether a message was removed for good, and may not be stored again. */
  isForgotten: (messageId: string) => Promise<boolean>;
  /** Whether the brain proposes comments from rooms about an entry. */
  readsEntryRooms: () => Promise<boolean>;
  /** Who speaks through a connected channel's account in a room. */
  doorSpeaker: (
    roomId: string,
    account: string,
  ) => Promise<DoorSpeaker | undefined>;
  channelNames: ChannelNames;
  /** Whether someone on Matrix is of the team, wherever they write. */
  isMatrixTeammate: (userId: string) => Promise<boolean>;
  /** Who can read along, read anew for every answer. */
  placeOf: (thread: PlacedThread) => Promise<Place>;
  readEntry: ReadEntry;
  logger: {
    debug: (message: string, context?: Record<string, unknown>) => void;
    error: (message: string, context?: Record<string, unknown>) => void;
  };
}

/**
 * What a turn answers of the messages that waited together, with the others as
 * context, and whether any that the brain may answer mentions it. The turn
 * runs as the author of the message it answers. Where the brain needs a
 * mention, that is whoever mentioned it last, not someone who spoke after
 * them: their last message from that mention on. Elsewhere every message is
 * meant for the brain, and the last is answered. A message it ignores, such as
 * another bot's, does not hide the ones that waited before it.
 */
function batchToAnswer(
  thread: ChatThread,
  latest: Message,
  context: MessageContext | undefined,
  policy: Parameters<typeof shouldRouteChatMessage>[2],
  needsMention: boolean,
):
  | {
      message: Message;
      context: MessageContext | undefined;
      isMention: boolean;
    }
  | undefined {
  const waited = [...(context?.skipped ?? []), latest];
  const routed = waited.filter((message) =>
    shouldRouteChatMessage(thread, message, policy),
  );
  const mention = routed.filter((candidate) => candidate.isMention).at(-1);
  const asker = needsMention ? mention?.author.userId : undefined;
  const message = routed
    .filter(({ author }) => asker === undefined || author.userId === asker)
    .at(-1);
  if (!message) return undefined;
  return {
    message,
    context: context && {
      ...context,
      skipped: [
        ...waited.slice(0, waited.lastIndexOf(message)),
        ...routed.slice(routed.lastIndexOf(message) + 1),
      ],
    },
    isMention: mention !== undefined,
  };
}

/**
 * Owns inbound Chat SDK handler registration and agent-turn routing. Daemon,
 * outbound-message, progress, and tool-status lifecycle stays in the chat interface.
 */
export class ChatTurnController {
  private readonly deps: ChatTurnControllerDeps;

  constructor(deps: ChatTurnControllerDeps) {
    this.deps = deps;
  }

  registerHandlers(app: ChatSdkApp): void {
    app.onDirectMessage(async (thread, message, _channel, context) => {
      const policy = this.getPlatformConfig(thread);
      // A private Matrix chat can gain members and stay the same room.
      if (
        this.getPlatform(thread) === "matrix" &&
        policy?.requireMention &&
        batchToAnswer(thread, message, context, policy, false)
      )
        await this.deps.subscriptionRouter.rememberDirect(thread);
      await this.handleRoutedMessage(thread, message, context, false);
    });

    app.onNewMention(async (thread, message, context) => {
      const platformConfig = this.getPlatformConfig(thread);
      const platform = this.getPlatform(thread);
      const needsMention = platformConfig?.requireMention ?? true;
      const batch =
        platformConfig &&
        batchToAnswer(thread, message, context, platformConfig, needsMention);
      if (
        platform === "discord" &&
        this.deps.config.adapters.discord &&
        batch &&
        !thread.isDM &&
        this.deps.config.adapters.discord.useThreads
      ) {
        await this.deps.subscriptionRouter.subscribeOwnedThread(
          thread,
          batch.message,
        );
      } else if (platform === "slack" && batch && !thread.isDM) {
        await this.deps.subscriptionRouter.subscribeThread(thread);
      }
      await this.handleRoutedMessage(thread, message, context, needsMention);
    });

    app.onSubscribedMessage(async (thread, message, context) => {
      // A saved subscription can outlive channel access. The router itself may
      // post a mention notice, so check policy before looking up participants.
      const policy = this.getPlatformConfig(thread);
      const batch =
        policy && batchToAnswer(thread, message, context, policy, true);
      if (!batch) return;
      const { subscriptionRouter } = this.deps;
      if (
        !(await subscriptionRouter.shouldRouteSubscribedMessage(
          thread,
          batch.isMention,
        ))
      )
        return;
      const needsMention =
        batch.isMention &&
        !(await subscriptionRouter.wouldRouteSubscribedMessage(thread, false));
      await this.handleRoutedMessage(thread, message, context, needsMention);
    });

    app.onNewMessage(URL_PATTERN, async (thread, message) => {
      await this.handlePassiveUrlCapture(thread, message);
    });

    app.onNewMessage(ANY_MESSAGE_PATTERN, async (thread, message, context) => {
      const platformConfig = this.getPlatformConfig(thread);
      if (platformConfig && !platformConfig.requireMention) {
        await this.handleRoutedMessage(thread, message, context, false);
      }
      await this.capturePassiveSpaceMessage(thread, message).catch(
        (error: unknown) =>
          this.deps.logger.error("Passive space capture failed", {
            error,
            channelId: thread.channelId,
          }),
      );
    });

    app.onAction(
      [
        APPROVAL_CONFIRM_ACTION,
        APPROVAL_PLAYBOOK_ACTION,
        APPROVAL_CANCEL_ACTION,
      ],
      async (event) => {
        await this.handleApprovalAction(event);
      },
    );

    app.onAction(PROMPT_ACTION, async (event) => {
      await this.handlePromptAction(event);
    });

    app.onAction(async (event) => {
      if (!event.actionId.startsWith(`${PROMPT_ACTION}:`)) return;
      await this.handlePromptAction(event);
    });

    app.onAction(SPACE_NOTICE_ACTION, async (event) => {
      const { context } = this.deps.host;
      if (!event.thread || !event.value) return;
      const platform = event.adapter.name;
      if (!isEnabledChatPlatform(this.deps.config, platform)) return;
      const platformConfig = this.getPlatformConfig(event.thread);
      if (!shouldHandleChatAction(event.thread, platformConfig)) return;
      // A configured space trusts whoever writes there, guests too. Undo asks
      // for the clicker's own level, wherever they click.
      const clicker = await resolveOwnIdentity(
        context.permissions,
        platform,
        event.user.userId,
        this.deps.identityAccess(),
      );
      if (!isOfTeam(clicker)) {
        await event.thread.post(
          formatChatNoticePayload(
            "Only team members can undo a record.",
            "Undo not available",
          ),
        );
        return;
      }
      // Every plugin hears the click; only the notice's poster answers.
      await handleSpaceNoticeAction(async (action) => {
        const gathered = await context.gather(
          spaceNoticeActionContract,
          action,
        );
        return gathered.status === "answered"
          ? gathered.answers.find((answer) => answer !== null)
          : undefined;
      }, event);
    });
  }

  /**
   * Whether a message waiting behind a running turn is one the brain will
   * answer, as the handlers above decide it, or one it only listens to.
   */
  async expectsTurn(thread: ChatThread, message: Message): Promise<boolean> {
    const platformConfig = this.getPlatformConfig(thread);
    if (!platformConfig) return false;
    const { author, raw } = message;
    const isMention = isMentionOf(thread.adapter, message);
    if (
      !shouldRouteChatMessage(
        thread,
        { author, raw, isMention },
        platformConfig,
      )
    )
      return false;
    if (!message.text.trim() && message.attachments.length === 0) return false;
    if (thread.isDM) return true;
    if (await thread.isSubscribed()) {
      return this.deps.subscriptionRouter.wouldRouteSubscribedMessage(
        thread,
        isMention,
      );
    }
    return isMention || !platformConfig.requireMention;
  }

  /**
   * Where a clicked button is, and what it carries, when the bot may act
   * there. What the click runs answers through the thread registry, which has
   * forgotten a thread idle for an hour and every thread at a restart, so the
   * click's own thread is remembered before anything runs.
   */
  private clicked(
    event: ActionEvent,
  ): { platform: ChatPlatform; thread: ChatThread; value: string } | undefined {
    const { thread, value } = event;
    if (!thread || !value) return undefined;
    const platform = event.adapter.name;
    if (!isEnabledChatPlatform(this.deps.config, platform)) return undefined;
    if (!shouldHandleChatAction(thread, this.getPlatformConfig(thread)))
      return undefined;
    this.deps.threadRegistry.set(thread, this.deps.owner);
    return { platform, thread, value };
  }

  private async handlePromptAction(event: ActionEvent): Promise<void> {
    const click = this.clicked(event);
    if (!click) return;
    const { platform, thread, value } = click;

    const action = this.deps.promptActions.get(value);
    if (action?.threadId !== thread.id) {
      await thread.post(
        formatChatNoticePayload(
          "That suggested action is no longer available.",
          "Action unavailable",
        ),
      );
      return;
    }
    this.deps.promptActions.consume(value);

    const identity = await this.identityOf(platform, thread, event.user);
    const { permissionLevel: userPermissionLevel, isAnchor } = identity;
    const conversationId = getChatConversationId(platform, thread.id);
    const channelId = thread.id;
    const channelName = await this.deps.channelNames.nameOf(thread);
    const asker: Asker = {
      userId: event.user.userId,
      permissionLevel: userPermissionLevel,
    };
    const place = await this.deps.placeOf(thread);

    await this.runAgentTurn({
      thread,
      channelId,
      conversationId,
      messageId: event.messageId,
      logLabel: "Error handling chat prompt action",
      body: async () => {
        const attachments =
          await this.deps.uploadCoordinator.selectPriorUploads({
            platform,
            conversationId,
            currentAttachments: [],
            canRestore: contentLevel(place, asker) !== "public",
          });
        await this.answer(
          { thread, identity, asker, place },
          action.prompt,
          conversationId,
          {
            userPermissionLevel,
            isAnchor,
            interfaceType: platform,
            channelId,
            channelName,
            ...buildChatActionEventMetadata(
              platform,
              thread,
              channelName,
              event,
              await this.fromTeam(platform, thread, place, [event.user]),
              identity.principal,
            ),
            ...(attachments.length > 0 ? { attachments } : {}),
          },
        );
      },
    });
  }

  private async answer(
    turn: {
      thread: ChatThread;
      identity: ChatIdentityResolution;
      asker: Asker;
      place: Place;
    },
    message: string,
    conversationId: string,
    context: NonNullable<Parameters<ChatHost["agent"]["chat"]>[2]>,
  ): Promise<void> {
    const { thread, identity, asker, place } = turn;
    const host = this.deps.host.context;
    const response = await withPublicChatBudget(host, identity, () =>
      host.agent.chat(message, conversationId, {
        ...context,
        ...readersFor(place, asker.userId),
      }),
    );
    if (!response) return postBudgetRefusal(thread);
    await this.deps.responseCoordinator.renderAgentResponse({
      thread,
      channelId: thread.id,
      conversationId,
      response,
      asker,
      place,
    });
  }

  private async handleApprovalAction(event: ActionEvent): Promise<void> {
    const click = this.clicked(event);
    if (!click) return;
    const { platform, thread, value } = click;

    const conversationId = getChatConversationId(platform, thread.id);
    const approvalIds =
      await this.deps.responseCoordinator.getPendingApprovalIds(conversationId);
    if (!approvalIds.has(value)) {
      await thread.post(
        formatChatNoticePayload("That approval is no longer pending."),
      );
      return;
    }

    const identity = await this.identityOf(platform, thread, event.user);
    const place = await this.deps.placeOf(thread);

    await this.deps.responseCoordinator.confirmApproval({
      thread,
      conversationId,
      approvalId: value,
      confirmed:
        event.actionId === APPROVAL_CONFIRM_ACTION ||
        event.actionId === APPROVAL_PLAYBOOK_ACTION,
      ...(event.actionId === APPROVAL_PLAYBOOK_ACTION
        ? { forPlaybook: true }
        : {}),
      asker: {
        userId: event.user.userId,
        permissionLevel: identity.permissionLevel,
      },
      place,
      isAnchor: identity.isAnchor,
      metadata: buildChatActionEventMetadata(
        platform,
        thread,
        await this.deps.channelNames.nameOf(thread),
        event,
        await this.fromTeam(platform, thread, place, [event.user]),
        identity.principal,
      ),
    });
  }

  /** Those nobody had removed while they waited for their turn. */
  private async notForgotten(messages: Message[]): Promise<Message[]> {
    const gone = await Promise.all(
      messages.map(({ id }) => this.deps.isForgotten(id)),
    );
    return messages.filter((_, index) => !gone[index]);
  }

  private async handleRoutedMessage(
    thread: ChatThread,
    message: Message,
    context: MessageContext | undefined,
    needsMention: boolean,
  ): Promise<void> {
    const platform = this.getPlatform(thread);
    if (!isEnabledChatPlatform(this.deps.config, platform)) return;

    const platformConfig = this.getPlatformConfig(thread);
    if (!platformConfig) return;
    const waited = await this.notForgotten([
      ...(context?.skipped ?? []),
      message,
    ]);
    const latest = waited.at(-1);
    if (!latest) return;
    const batch = batchToAnswer(
      thread,
      latest,
      context && { ...context, skipped: waited.slice(0, -1) },
      platformConfig,
      needsMention,
    );
    // The mention may have been removed while it waited.
    if (!batch || (needsMention && !batch.isMention)) return;

    await this.routeToAgent(platform, thread, batch.message, batch.context);
  }

  private async runAgentTurn(input: {
    thread: ChatThread;
    channelId: string;
    conversationId: string;
    messageId: string;
    logLabel: string;
    body: () => Promise<void>;
  }): Promise<void> {
    this.deps.host.startProcessingInput(input.channelId);
    const endTurn = this.deps.threadRegistry.beginTurn(input.channelId);
    try {
      if (this.getPlatformConfig(input.thread)?.showTypingIndicator) {
        await input.thread.startTyping().catch((error: unknown) =>
          this.deps.logger.debug("Typing indicator failed", {
            error,
            channelId: input.channelId,
          }),
        );
      }
      await input.body();
    } catch (error: unknown) {
      this.deps.logger.error(input.logLabel, {
        error,
        channelId: input.channelId,
        conversationId: input.conversationId,
        messageId: input.messageId,
      });
      await this.postTurnError(input.thread, input.channelId);
    } finally {
      endTurn();
      await this.deps.host.endProcessingInput(
        input.channelId,
        input.conversationId,
      );
      await this.stopTyping(input.thread);
    }
  }

  /** Matrix keeps showing it for a while after the answer; others do not. */
  /** Who speaks, and what they may do in the place they speak from. */
  private identityOf(
    platform: ChatPlatform,
    thread: ChatThread,
    author: Pick<Message["author"], "userId" | "isMe" | "isBot">,
  ): Promise<ChatIdentityResolution> {
    return resolveSpeaker(
      {
        permissions: this.deps.host.context.permissions,
        identityAccess: this.deps.identityAccess(),
        doorSpeaker: (account) =>
          this.deps.doorSpeaker(nativeChannelId(thread.id) ?? "", account),
      },
      platform,
      author.userId,
      getPermissionContext(thread, { author }),
    );
  }

  /**
   * Whether everything these people wrote there counts as the team's words.
   * Where only the team reads, all of it does. Where guests read too, it goes
   * by each one's own level, not by what the space lets anyone there do.
   */
  private async fromTeam(
    platform: ChatPlatform,
    thread: ChatThread,
    place: Place,
    authors: Pick<Message["author"], "userId">[],
  ): Promise<boolean> {
    if (onlyTeamReads(place)) return true;
    const known = await Promise.all(
      authors.map(({ userId }) => this.isTeammate(platform, thread, userId)),
    );
    return known.every(Boolean);
  }

  private async isTeammate(
    platform: ChatPlatform,
    thread: ChatThread,
    userId: string,
  ): Promise<boolean> {
    if (platform === "matrix" && !isDoorAccount(userId))
      return this.deps.isMatrixTeammate(userId);
    // Through a connected channel, someone is who they are in that channel.
    const speaker =
      platform === "matrix"
        ? await this.deps.doorSpeaker(nativeChannelId(thread.id) ?? "", userId)
        : { platform, person: userId };
    if (!speaker) return false;
    return isOfTeam(
      await resolveOwnIdentity(
        this.deps.host.context.permissions,
        speaker.platform,
        speaker.person,
        this.deps.identityAccess(),
      ),
    );
  }

  private async stopTyping(thread: ChatThread): Promise<void> {
    if (!this.getPlatformConfig(thread)?.showTypingIndicator) return;
    const roomId = nativeChannelId(thread.id);
    const client =
      this.getPlatform(thread) === "matrix"
        ? matrixClientOf(thread.adapter)
        : undefined;
    if (!client || !roomId) return;
    await client.sendTyping(roomId, false, 0).catch((error: unknown) =>
      this.deps.logger.debug("Typing indicator could not be stopped", {
        error,
        channelId: thread.id,
      }),
    );
  }

  private async postTurnError(
    thread: ChatThread,
    channelId: string,
  ): Promise<void> {
    const payload = formatChatErrorPayload();
    const postOutput = toPlatformPostOutput(channelId, payload);
    if (postOutput !== undefined) {
      await thread.post(postOutput);
      return;
    }
    const text = typeof payload === "string" ? payload : "Message failed.";
    for (const chunk of chunkForChannel(channelId, text)) {
      await thread.post(toPlatformText(channelId, chunk));
    }
  }

  private routeToAgent(
    platform: ChatPlatform,
    thread: ChatThread,
    message: Message,
    context?: MessageContext,
  ): Promise<void> {
    return answeringTo(message.id, () =>
      this.takeTurn(platform, thread, message, context),
    );
  }

  private async takeTurn(
    platform: ChatPlatform,
    thread: ChatThread,
    message: Message,
    context?: MessageContext,
  ): Promise<void> {
    this.deps.threadRegistry.set(thread, this.deps.owner);
    const conversationId = getChatConversationId(platform, thread.id);
    const channelId = thread.id;
    const channelName = await this.deps.channelNames.nameOf(thread);
    const identity = await this.identityOf(platform, thread, message.author);
    const { permissionLevel: userPermissionLevel, isAnchor } = identity;
    const asker: Asker = {
      userId: message.author.userId,
      permissionLevel: userPermissionLevel,
    };
    const place = await this.deps.placeOf(thread);
    const fromTeam = await this.fromTeam(platform, thread, place, [
      message.author,
      ...(context?.skipped ?? []).map(({ author }) => author),
    ]);
    const agentInput = await this.deps.chatInputBuilder.build(
      platform,
      thread,
      message,
      userPermissionLevel,
    );
    const sameTurnUploads = [...agentInput.attachments];
    await this.deps.uploadCoordinator.attachPriorUploads(
      platform,
      conversationId,
      agentInput,
      contentLevel(place, asker),
    );
    await this.postUploadNotices(thread, agentInput.notices);
    if (!agentInput.message && agentInput.attachments.length === 0) return;
    this.deps.uploadCoordinator.remember(
      platform,
      conversationId,
      sameTurnUploads,
    );

    await this.runAgentTurn({
      thread,
      channelId,
      conversationId,
      messageId: message.id,
      logLabel: "Error handling chat message",
      body: async () => {
        const pendingApprovalIds =
          await this.deps.responseCoordinator.getPendingApprovalIds(
            conversationId,
          );
        if (pendingApprovalIds.size > 0) {
          const handledConfirmation =
            await this.deps.responseCoordinator.handleConfirmationResponse({
              message: agentInput.message,
              conversationId,
              thread,
              approvalIds: pendingApprovalIds,
              asker,
              place,
              isAnchor,
              metadata: buildChatUserMessageMetadata(
                platform,
                thread,
                channelName,
                message,
                fromTeam,
                undefined,
                identity.principal,
              ),
            });
          if (handledConfirmation) return;
        }

        const entry = await roomEntryAttachment(
          place,
          asker,
          this.deps.readEntry,
        );
        const attachments = [
          ...(entry ? [entry] : []),
          ...agentInput.attachments,
        ];
        const coalescedInput = buildChatCoalescedAgentInput(
          agentInput.message,
          context,
        );
        await this.answer(
          { thread, identity, asker, place },
          coalescedInput.message,
          conversationId,
          {
            userPermissionLevel,
            isAnchor,
            interfaceType: platform,
            channelId,
            channelName,
            ...buildChatUserMessageMetadata(
              platform,
              thread,
              channelName,
              message,
              fromTeam,
              coalescedInput.metadata,
              identity.principal,
            ),
            ...(attachments.length > 0 ? { attachments } : {}),
          },
        );
      },
    });
  }

  /**
   * Record a channel's traffic into its space conversation without spending an
   * agent turn on it. Only messages the agent turn will not already write are
   * captured: a reply that stays in the channel uses the space conversation
   * itself, so capturing there would duplicate every message.
   */
  private async capturePassiveSpaceMessage(
    thread: ChatThread,
    message: Message,
  ): Promise<void> {
    const { context } = this.deps.host;
    const platform = this.getPlatform(thread);
    if (!isEnabledChatPlatform(this.deps.config, platform)) return;
    const platformConfig = this.getPlatformConfig(thread);
    if (!platformConfig) return;
    if (thread.isDM) return;
    if (message.author.isMe || isKnownBot(message.author)) return;
    if (!isAllowedChannel(thread, platformConfig)) return;
    if (await this.deps.isForgotten(message.id)) return;

    const spaceId = getSpaceId(platform, thread);
    const place = await this.deps.placeOf(thread);
    const kept = place.kind === "shared" && place.kept === true;
    const recorded =
      kept ||
      context.spaces.some((selector) => matchSpaceSelector(selector, spaceId));
    // A room about an entry is read for comments on it and for nothing else.
    const commentsFor = recorded ? undefined : await this.commentReaders(place);
    if (!recorded && !commentsFor) return;

    const spaceThreadId = getSpaceThreadId(thread);
    const routesToAgent =
      shouldRouteChatMessage(thread, message, platformConfig) &&
      (!platformConfig.requireMention || message.isMention);
    if (spaceThreadId === thread.id && routesToAgent) return;

    const content = message.text.trim();
    if (!content) return;

    const conversationId = getChatConversationId(platform, spaceThreadId);
    const identity = await this.identityOf(platform, thread, message.author);
    const channelName = await this.deps.channelNames.nameOf(thread);

    await context.conversations.start({
      sessionId: conversationId,
      interfaceType: platform,
      channelId: spaceThreadId,
      metadata: {
        channelName,
        interfaceType: platform,
        channelId: spaceThreadId,
      },
    });
    await context.conversations.addMessage({
      conversationId,
      role: "user",
      content,
      metadata: buildChatSpaceMessageMetadata(
        platform,
        thread,
        channelName,
        spaceThreadId,
        message,
        await this.fromTeam(platform, thread, place, [message.author]),
        identity.principal,
        contentLevel(place, {
          userId: message.author.userId,
          permissionLevel: identity.permissionLevel,
        }),
        {
          kept,
          about: place.about,
          commentsFor,
          projectPickupId:
            place.kind === "shared" ? place.projectPickupId : undefined,
          groupId: place.kind === "shared" ? place.audience.groupId : undefined,
        },
      ),
    });
  }

  /**
   * Who a room's talk may be proposed to as comments: everyone in a room
   * about an entry, when they are all people of the brain and the brain
   * proposes comments.
   */
  private async commentReaders(place: Place): Promise<string[] | undefined> {
    if (place.kind !== "shared" || !place.about || !place.readers)
      return undefined;
    return (await this.deps.readsEntryRooms()) ? place.readers : undefined;
  }

  private async handlePassiveUrlCapture(
    thread: ChatThread,
    message: Message,
  ): Promise<void> {
    const platform = this.getPlatform(thread);
    if (!isEnabledChatPlatform(this.deps.config, platform)) return;
    const platformConfig = this.getPlatformConfig(thread);
    if (!platformConfig?.captureUrls) return;
    if (thread.isDM && !platformConfig.allowDMs) return;
    if (!platformConfig.requireMention) return;
    if (!isAllowedChannel(thread, platformConfig)) return;
    if (message.author.isMe) return;
    if (isKnownBot(message.author)) return;
    if (message.isMention) return;

    const urls = this.deps.host.extractCaptureableUrls(
      message.text,
      platformConfig.blockedUrlDomains,
    );
    if (urls.length === 0) return;

    this.deps.threadRegistry.set(thread, this.deps.owner);
    const host = this.deps.host.context;
    const identity = await this.identityOf(platform, thread, message.author);
    const audience = audienceFor(
      await this.deps.placeOf(thread),
      message.author.userId,
    );
    // Passive capture is silent, but each link still starts a paid agent turn.
    for (const url of urls) {
      const result = await withPublicChatBudget(host, identity, () =>
        captureUrlViaAgent(
          {
            agent: host.agent,
            permissions: {
              getUserLevel: (): ChatIdentityResolution["permissionLevel"] =>
                identity.permissionLevel,
            },
          },
          url,
          thread.id,
          message.author.userId,
          platform,
          { audience },
        ),
      ).catch((error: unknown) =>
        this.deps.logger.error("URL capture failed", { error, url }),
      );
      if (result === null) return;
    }
  }

  private async postUploadNotices(
    thread: ChatThread,
    notices: string[],
  ): Promise<void> {
    const uniqueNotices = [...new Set(notices)];
    if (uniqueNotices.length === 0) return;
    await thread.post(
      [
        "Some uploads were skipped:",
        ...uniqueNotices.map((notice) => `- ${notice}`),
      ].join("\n"),
    );
  }

  private getPlatform(thread: ChatThread): string {
    return thread.adapter.name;
  }

  private getPlatformConfig(
    thread: ChatThread,
  ):
    | DiscordChatAdapterConfig
    | SlackChatAdapterConfig
    | MatrixChatAdapterConfig
    | undefined {
    const platform = this.getPlatform(thread);
    if (platform === "discord") return this.deps.config.adapters.discord;
    if (platform === "slack") return this.deps.config.adapters.slack;
    if (platform === "matrix") return this.deps.config.adapters.matrix;
    return undefined;
  }
}

export function isEnabledChatPlatform(
  config: ChatConfig,
  interfaceType: string,
): interfaceType is ChatPlatform {
  const enabledPlatforms = new Set<ChatPlatform>();
  if (config.adapters.discord) enabledPlatforms.add("discord");
  if (config.adapters.slack) enabledPlatforms.add("slack");
  if (config.adapters.matrix) enabledPlatforms.add("matrix");
  return ownsChatPlatform(interfaceType, enabledPlatforms);
}
