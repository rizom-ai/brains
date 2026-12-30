import {
  getToolStatusDisplay,
  getToolStatusKey,
  type ToolStatusUpdate,
} from "@brains/sdk/internal/interface-runtime";
import type { CardChild, CardElement, SentMessage } from "chat";
import type { ThreadRegistry } from "./thread-registry";
import { toolCardMachine, type ToolCardState } from "./tool-card-machine";

interface ToolCard {
  channelId: string;
  state: ToolCardState;
  /** The card as posted, or undefined when the platform did not take it. */
  message: Promise<SentMessage | undefined>;
}

interface ToolStatusMessengerDeps {
  threadRegistry: ThreadRegistry;
  logger: {
    debug: (message: string, context?: Record<string, unknown>) => void;
  };
}

/**
 * Owns the lifecycle of the status cards in a chat thread, one per tool call:
 * posts a card when a call starts, writes on it how the call went, and takes
 * away what is left of a turn that is over.
 *
 * A card is an aside to the answer. One the platform does not take or change
 * is logged, and costs the turn nothing.
 */
export class ToolStatusMessenger {
  private readonly deps: ToolStatusMessengerDeps;
  /**
   * The cards that say a tool is running, and those dismissed while it was:
   * a dismissed one is kept until its call reports, to keep that quiet.
   */
  private readonly cards = new Map<string, ToolCard>();

  constructor(deps: ToolStatusMessengerDeps) {
    this.deps = deps;
  }

  /** Forget every card (called on interface shutdown). */
  clear(): void {
    this.cards.clear();
  }

  async handle(update: ToolStatusUpdate): Promise<void> {
    if (update.state === "running") {
      await this.start(update);
      return;
    }
    const key = getToolStatusKey(update);
    const card = this.cards.get(key);
    this.cards.delete(key);
    if (!card) {
      await this.post(update);
      return;
    }
    const ended = toolCardMachine.next(card.state, "end");
    if (!ended) return;
    card.state = ended;
    await this.end(card, update);
  }

  /** The call is over, or runs unseen: its card goes, if it has one. */
  async dismiss(update: ToolStatusUpdate): Promise<void> {
    const key = getToolStatusKey(update);
    const card = this.cards.get(key);
    this.cards.delete(key);
    if (card) await this.takeAway(card);
  }

  /** Nothing in a thread still says a tool is running once its turn is over. */
  async endTurn(channelId: string): Promise<void> {
    await Promise.all(
      [...this.cards.values()]
        .filter((card) => card.channelId === channelId)
        .map((card) => this.takeAway(card)),
    );
  }

  private async start(update: ToolStatusUpdate): Promise<void> {
    const { channelId } = update;
    const key = getToolStatusKey(update);
    // Without an id, a second call at the same time shares the first's card.
    if (!channelId || this.cards.get(key)?.state === "running") return;
    if (!this.deps.threadRegistry.get(channelId)) return;
    // Kept before the platform answers: the call may end sooner than that.
    const message = this.post(update);
    this.cards.set(key, { channelId, state: "running", message });
    await message;
  }

  private async end(card: ToolCard, update: ToolStatusUpdate): Promise<void> {
    const message = await card.message;
    if (!message) {
      await this.post(update);
      return;
    }
    const edited = await this.attempt("change", update.channelId, () =>
      message.edit(formatToolStatusPayload(update)),
    );
    if (edited) {
      this.deps.threadRegistry.trackMessage(card.channelId, edited);
      return;
    }
    await this.remove(card.channelId, message);
  }

  private async takeAway(card: ToolCard): Promise<void> {
    const dismissed = toolCardMachine.next(card.state, "dismiss");
    if (!dismissed) return;
    card.state = dismissed;
    const message = await card.message;
    if (message) await this.remove(card.channelId, message);
  }

  private async remove(channelId: string, message: SentMessage): Promise<void> {
    await this.attempt("remove", channelId, () => message.delete());
  }

  private async post(
    update: ToolStatusUpdate,
  ): Promise<SentMessage | undefined> {
    const { channelId } = update;
    const thread = channelId && this.deps.threadRegistry.get(channelId);
    if (!thread) return undefined;
    const sent = await this.attempt("post", channelId, () =>
      thread.post(formatToolStatusPayload(update)),
    );
    if (sent) this.deps.threadRegistry.trackMessage(channelId, sent);
    return sent;
  }

  private async attempt<T>(
    what: string,
    channelId: string | undefined,
    run: () => Promise<T>,
  ): Promise<T | undefined> {
    try {
      return await run();
    } catch (error) {
      this.deps.logger.debug(`Could not ${what} a tool status card`, {
        error,
        channelId,
      });
      return undefined;
    }
  }
}

function formatToolStatusPayload(update: ToolStatusUpdate): {
  card: CardElement;
  fallbackText: string;
} {
  const display = getToolStatusDisplay(update);
  const children: CardChild[] = [{ type: "text", content: display.label }];
  if (update.error) {
    children.push({ type: "text", content: update.error });
  }
  return {
    card: {
      type: "card",
      title: display.title,
      children,
    },
    fallbackText: display.fallback,
  };
}
