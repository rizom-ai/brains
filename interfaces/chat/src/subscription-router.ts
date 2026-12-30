import { writeStored } from "@brains/utils/write-stored";
import type { Message } from "chat";
import type { ChatThread } from "./types";
import { isKnownBot } from "./discord-routing";
import { followedThreadState, steppedThread } from "./followed-thread-machine";
import type { ChatThreadSubscriptionStore } from "./subscription-state";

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
    const subscriptions = this.getSubscriptions(thread);
    if (!subscriptions) return;
    try {
      const { outcome } = await writeStored(
        subscriptions,
        thread.id,
        (stored) => steppedThread(stored, "be-alone"),
      );
      if (outcome === "gone") await this.subscribeThread(thread);
    } catch (error) {
      this.subscriptionFailed(thread, error);
    }
  }

  async subscribeThread(thread: ChatThread): Promise<void> {
    try {
      await thread.subscribe();
      await this.getSubscriptions(thread)?.setIfNotExists(thread.id, {
        subscribedAt: new Date().toISOString(),
      });
    } catch (error) {
      this.subscriptionFailed(thread, error);
    }
  }

  private subscriptionFailed(thread: ChatThread, error: unknown): void {
    this.deps.logger.debug("Chat thread subscription failed", {
      error,
      threadId: thread.id,
    });
  }

  /** `isMention`: whether any of the messages that waited together is one. */
  async shouldRouteSubscribedMessage(
    thread: ChatThread,
    isMention: boolean,
  ): Promise<boolean> {
    const subscriptions = this.getSubscriptions(thread);
    if (!subscriptions) return false;
    if (thread.isDM) return true;

    const state = followedThreadState(await subscriptions.get(thread.id));
    if (state === "not-followed") return false;
    if (
      state === "everything" &&
      !(await this.shouldRequireMentionInSubscribedThread(thread))
    )
      return true;

    if (isMention) {
      await writeStored(subscriptions, thread.id, (stored) =>
        steppedThread(stored, "need-mention"),
      );
    } else {
      await this.tellMentionRequired(thread, subscriptions);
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
    const state = followedThreadState(await subscriptions.get(thread.id));
    if (state === "not-followed") return false;
    if (isMention) return true;
    if (state !== "everything") return false;
    return !(await this.shouldRequireMentionInSubscribedThread(thread));
  }

  /**
   * Posts the notice once. It is stored as posted first: when the process
   * stops in between, the notice is missed rather than posted again.
   */
  private async tellMentionRequired(
    thread: ChatThread,
    subscriptions: ChatThreadSubscriptionStore,
  ): Promise<void> {
    const { outcome } = await writeStored(subscriptions, thread.id, (stored) =>
      steppedThread(stored, "tell"),
    );
    if (outcome !== "written") return;
    try {
      await thread.post(MENTION_REQUIRED_NOTICE);
    } catch (error) {
      await writeStored(subscriptions, thread.id, (stored) =>
        steppedThread(stored, "untell"),
      );
      throw error;
    }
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
