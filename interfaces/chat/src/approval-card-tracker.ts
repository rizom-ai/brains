import type { PendingConfirmation } from "@brains/contracts";
import {
  formatPendingConfirmationHelp,
  formatPendingConfirmationsFallback,
} from "@brains/sdk/internal/interface-runtime";
import type { SentMessage } from "chat";
import type { ChatCardBuilder } from "./chat-cards";
import type { ChatCardOutput } from "./chat-output";
import type { ChatThread } from "./types";

interface ApprovalCardTrackerDeps {
  cardBuilder: ChatCardBuilder;
  /** Strip transport components when an adapter needs explicit cleanup. */
  clearMessageComponents: (
    threadId: string,
    messageId: string,
  ) => Promise<void>;
  logger: {
    debug: (message: string, context?: Record<string, unknown>) => void;
  };
}

interface TrackedCard {
  message: SentMessage;
  summary: string;
  threadId: string;
}

/**
 * Tracks the approval-request card posted for each pending confirmation so a
 * later confirm/cancel can edit it in place to its resolved state. Keyed by
 * conversation + approval id. Extracted from the chat interface; adapter-specific
 * component cleanup is injected.
 *
 * The action has run by the time its card is edited, so a card the platform
 * will not change is not an error here: whoever asked is told in the thread.
 */
export class ApprovalCardTracker {
  private readonly deps: ApprovalCardTrackerDeps;
  private readonly cards = new Map<string, TrackedCard>();

  constructor(deps: ApprovalCardTrackerDeps) {
    this.deps = deps;
  }

  async trackPendingConfirmations(
    thread: ChatThread,
    conversationId: string,
    pendingConfirmations: PendingConfirmation[] | undefined,
  ): Promise<void> {
    if (!pendingConfirmations || pendingConfirmations.length === 0) return;

    if (pendingConfirmations.length > 1) {
      await thread.post({
        card: this.deps.cardBuilder.buildPendingConfirmationsCard(
          pendingConfirmations,
        ),
        fallbackText: formatPendingConfirmationsFallback(pendingConfirmations),
      });
      return;
    }

    const confirmation = pendingConfirmations[0];
    if (!confirmation) return;
    const fallbackText = formatPendingConfirmationHelp(pendingConfirmations);
    const sent = await thread.post(
      fallbackText
        ? {
            card: this.deps.cardBuilder.buildPendingConfirmationCard(
              confirmation,
            ),
            fallbackText,
          }
        : this.deps.cardBuilder.buildPendingConfirmationCard(confirmation),
    );
    this.cards.set(this.key(conversationId, confirmation.id), {
      message: sent,
      summary: confirmation.summary,
      threadId: thread.id,
    });
  }

  /**
   * Close the card of an approval that lapsed. It no longer says what it was
   * for: people may read along now who could not when it was asked.
   */
  async expire(conversationId: string, approvalId: string): Promise<void> {
    await this.close(conversationId, approvalId, () => ({
      card: this.deps.cardBuilder.buildExpiredApprovalCard(),
      fallbackText: "Approval expired",
    }));
  }

  /** Whether the card now says what came of the approval. */
  async resolve(
    conversationId: string,
    approvalId: string,
    resolution: { title: string; detail: string },
  ): Promise<boolean> {
    return this.close(conversationId, approvalId, ({ summary }) => ({
      card: this.deps.cardBuilder.buildResolvedApprovalCard(
        summary,
        resolution,
      ),
      fallbackText: `${resolution.title}: ${summary}${
        resolution.title === "Action failed" ? `\n${resolution.detail}` : ""
      }`,
    }));
  }

  private async close(
    conversationId: string,
    approvalId: string,
    closed: (card: TrackedCard) => ChatCardOutput,
  ): Promise<boolean> {
    const tracked = this.take(conversationId, approvalId);
    if (!tracked) return false;
    const { message, threadId } = tracked;
    try {
      await message.edit(closed(tracked));
    } catch (error) {
      this.deps.logger.debug("Could not close an approval card", {
        error,
        threadId,
      });
      return false;
    }
    await this.deps.clearMessageComponents(threadId, message.id);
    return true;
  }

  /** The card, tracked no longer: an approval is answered once. */
  private take(
    conversationId: string,
    approvalId: string,
  ): TrackedCard | undefined {
    const key = this.key(conversationId, approvalId);
    const tracked = this.cards.get(key);
    this.cards.delete(key);
    return tracked;
  }

  private key(conversationId: string, approvalId: string): string {
    return `${conversationId}:${approvalId}`;
  }
}
