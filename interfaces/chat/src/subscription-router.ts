import type { Message } from "chat";
import type { ChatThread } from "./types";
import { isKnownBot } from "./discord-routing";
import type {
  ChatThreadSubscriptionState,
  ChatThreadSubscriptionStore,
} from "./subscription-state";

const MENTION_REQUIRED_NOTICE =
  "I’ll stop auto-replying now that more people joined. Mention me if you need me.";

interface SubscriptionRouterDeps {
  getSubscriptions: (
    platform: string,
  ) => ChatThreadSubscriptionStore | undefined;
  getPlatform: (thread: ChatThread) => string;
  /** Platform-specific: did the bot create this thread? Discord supplies this today. */
  isBotCreatedThread: (thread: ChatThread, message: Message) => boolean;
  logger: {
    debug: (message: string, context?: Record<string, unknown>) => void;
  };
}

/** Shared subscription and mention-required routing policy for chat adapters. */
export class SubscriptionRouter {
  private readonly deps: SubscriptionRouterDeps;

  constructor(deps: SubscriptionRouterDeps) {
    this.deps = deps;
  }

  async subscribeOwnedThread(
    thread: ChatThread,
    message: Message,
  ): Promise<void> {
    if (!this.deps.isBotCreatedThread(thread, message)) return;
    await this.subscribeThread(thread);
  }

  /**
   * Remember a private chat as one where everything is meant for the brain,
   * so that when more people join, it says once that it needs a mention.
   */
  async rememberDirect(thread: ChatThread): Promise<void> {
    const subscription = await this.getSubscriptions(thread)?.get(thread.id);
    if (!subscription || subscription.routingMode === "mention-required")
      await this.subscribeThread(thread);
  }

  async subscribeThread(thread: ChatThread): Promise<void> {
    try {
      await thread.subscribe();
      await this.getSubscriptions(thread)?.set(thread.id, {
        subscribedAt: new Date().toISOString(),
      });
    } catch (error) {
      this.deps.logger.debug("Chat thread subscription failed", {
        error,
        threadId: thread.id,
      });
    }
  }

  /** `isMention`: whether any of the messages that waited together is one. */
  async shouldRouteSubscribedMessage(
    thread: ChatThread,
    isMention: boolean,
  ): Promise<boolean> {
    const subscriptions = this.getSubscriptions(thread);
    if (!subscriptions) return false;
    if (thread.isDM) return true;

    const subscription = await subscriptions.get(thread.id);
    if (!subscription) return false;

    if (subscription.routingMode === "mention-required") {
      if (!isMention && !subscription.mentionRequiredNoticeSent) {
        await this.postMentionRequiredNotice(thread, subscription);
      }
      return isMention;
    }

    const mentionRequired =
      await this.shouldRequireMentionInSubscribedThread(thread);
    if (!mentionRequired) return true;

    const nextSubscription: ChatThreadSubscriptionState = {
      ...subscription,
      routingMode: "mention-required",
    };

    if (!isMention && !subscription.mentionRequiredNoticeSent) {
      await this.postMentionRequiredNotice(thread, nextSubscription);
    } else {
      await subscriptions.set(thread.id, nextSubscription);
    }

    return isMention;
  }

  /**
   * What shouldRouteSubscribedMessage will answer for a message still
   * waiting its turn, without posting or saving anything.
   */
  async wouldRouteSubscribedMessage(
    thread: ChatThread,
    isMention: boolean,
  ): Promise<boolean> {
    const subscriptions = this.getSubscriptions(thread);
    if (!subscriptions) return false;
    if (thread.isDM) return true;
    const subscription = await subscriptions.get(thread.id);
    if (!subscription) return false;
    if (isMention) return true;
    if (subscription.routingMode === "mention-required") return false;
    return !(await this.shouldRequireMentionInSubscribedThread(thread));
  }

  private async postMentionRequiredNotice(
    thread: ChatThread,
    subscription: ChatThreadSubscriptionState,
  ): Promise<void> {
    await thread.post(MENTION_REQUIRED_NOTICE);
    await this.getSubscriptions(thread)?.set(thread.id, {
      ...subscription,
      routingMode: "mention-required",
      mentionRequiredNoticeSent: true,
    });
  }

  private async shouldRequireMentionInSubscribedThread(
    thread: ChatThread,
  ): Promise<boolean> {
    // Matrix says who is in a room, and one that is a chat of two is a DM.
    if (this.deps.getPlatform(thread) === "matrix") return true;
    try {
      const participants = await thread.getParticipants();
      const humanParticipants = participants.filter(
        (participant) => !isKnownBot(participant) && !participant.isMe,
      );
      return humanParticipants.length > 1;
    } catch (error) {
      this.deps.logger.debug("Failed to inspect chat thread participants", {
        error,
        threadId: thread.id,
      });
      return false;
    }
  }

  private getSubscriptions(
    thread: ChatThread,
  ): ChatThreadSubscriptionStore | undefined {
    return this.deps.getSubscriptions(this.deps.getPlatform(thread));
  }
}
