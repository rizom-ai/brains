/**
 * The replies a visitor gets: a published FAQ's answer in the model's place,
 * or the model's own with its public sources and related reading.
 */

import {
  getGuestDisplayCards,
  RELATED_READING_ID,
  type GuestTurnSettlement,
} from "@brains/contracts/chat";
import { getErrorMessage } from "@brains/utils/error";
import type { Logger } from "@brains/utils/logger";
import { buildToolResultPromptFallback } from "./agent-results";
import type {
  AgentConfig,
  AgentResponse,
  AskedBeforeAnswer,
  StructuredChatCard,
} from "./agent-types";
import { linksTo, withAnswerSources } from "./answer-sources";
import { toTokenUsage } from "./generation-options";
import type { TurnAdmission } from "./turn-admission";
import type { TurnMessageRecorder } from "./turn-message-recorder";
import type {
  AdmittedTurn,
  ExtractedToolResults,
  GenerateResult,
} from "./turn-stages";

export interface GuestRepliesDeps {
  logger: Logger;
  guestAnswerSources: AgentConfig["guestAnswerSources"];
  guestAskedBefore: AgentConfig["guestAskedBefore"];
}

/** A visitor's reply also reports what the turn cost and how it was screened. */
function withGuestOutcome(
  response: AgentResponse,
  result: GenerateResult,
): AgentResponse {
  return {
    ...response,
    ...(result.guestSettlement
      ? { guestSettlement: result.guestSettlement }
      : {}),
    ...(result.guestScreening ? { guestScreening: result.guestScreening } : {}),
  };
}

export class GuestReplies {
  private readonly deps: GuestRepliesDeps;
  private readonly messages: TurnMessageRecorder;
  private readonly admission: TurnAdmission;

  constructor(
    deps: GuestRepliesDeps,
    messages: TurnMessageRecorder,
    admission: TurnAdmission,
  ) {
    this.deps = deps;
    this.messages = messages;
    this.admission = admission;
  }

  /** A visitor's question a published FAQ already answers, when one does. */
  public async findAskedBefore(
    turn: AdmittedTurn,
    question: string,
  ): Promise<AskedBeforeAnswer | undefined> {
    const find = this.deps.guestAskedBefore;
    if (!turn.guest || !find || question.trim().length === 0) return undefined;
    try {
      return await find({ question });
    } catch (error) {
      // The model answers as it would have.
      this.deps.logger.warn("Asked-before check unavailable", {
        error: getErrorMessage(error),
      });
      return undefined;
    }
  }

  /** The FAQ's answer stands as the turn's reply, with the sources it kept. */
  public async recordAskedBefore(
    turn: AdmittedTurn,
    question: string,
    hit: AskedBeforeAnswer,
    settlement: GuestTurnSettlement,
    signal?: AbortSignal,
  ): Promise<AgentResponse> {
    signal?.throwIfAborted();
    await this.admission.recordQuestion(turn, question, []);
    signal?.throwIfAborted();
    const cards = withAnswerSources([], hit.sources);
    await this.messages.saveGuestReply(turn.input.conversationId, hit.answer, {
      cards,
      askedBefore: { faqId: hit.faqId },
      faqCapture: { faqId: hit.faqId, question: hit.faqQuestion },
    });
    return {
      text: hit.answer,
      toolResults: [],
      ...(cards.length > 0 ? { cards } : {}),
      usage: {
        promptTokens: settlement.usage.inputTokens,
        completionTokens: settlement.usage.outputTokens,
        totalTokens:
          settlement.usage.inputTokens + settlement.usage.outputTokens,
      },
      // No main answer generation, but the confirmation still consumes usage.
      guestSettlement: settlement,
      askedBefore: { faqId: hit.faqId },
    };
  }

  /** A search made after generation can suggest reading, never evidence. */
  private async withRelatedReading(
    cards: StructuredChatCard[],
    answer: string,
  ): Promise<StructuredChatCard[]> {
    const find = this.deps.guestAnswerSources;
    if (!find || answer.trim().length === 0) return cards;
    try {
      // An inline link isn't further reading. Nor does a post-hoc match
      // prove the model retrieved that page before answering.
      const pages = (await find({ answer })).filter(
        (page) => !linksTo(answer, page.url),
      );
      if (!pages.length) return cards;
      const reading = getGuestDisplayCards([
        ...cards,
        { kind: "sources", id: RELATED_READING_ID, sources: pages },
      ]).find((card) => card.id === RELATED_READING_ID);
      return reading ? [...cards, reading] : cards;
    } catch (error) {
      // The answer stands without them; its lookups' sources remain.
      this.deps.logger.warn("Guest answer sources unavailable", {
        error: getErrorMessage(error),
      });
      return cards;
    }
  }

  /**
   * A visitor's reply carries only its public sources. A guest turn never
   * has agent context (fetchAgentContext declines the guest interface), so
   * there is no context sources card to add.
   */
  public async recordGuestResponse(
    turn: AdmittedTurn,
    result: GenerateResult,
    {
      toolResults,
      pendingConfirmations,
      cards,
      guestAnswer,
    }: ExtractedToolResults,
  ): Promise<AgentResponse> {
    if (pendingConfirmations.length > 0)
      throw new Error("Guest execution denied");
    // The same resolved text goes to related reading, history and transport.
    const refused = result.guestScreening?.outcome === "refused";
    const answer = refused ? result.text : (guestAnswer ?? result.text);
    const responseCards = refused
      ? cards
      : await this.withRelatedReading(cards, answer);
    const responseText =
      answer.trim().length > 0
        ? answer
        : (buildToolResultPromptFallback(toolResults) ?? answer);

    if (responseText.trim())
      await this.messages.saveGuestReply(
        turn.input.conversationId,
        responseText,
        {
          cards: responseCards,
        },
      );

    return withGuestOutcome(
      {
        text: responseText,
        toolResults,
        ...(responseCards.length > 0 ? { cards: responseCards } : {}),
        usage: toTokenUsage(result.usage),
      },
      result,
    );
  }
}
