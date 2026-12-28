/**
 * A reply to a member before anyone sees it: one that asks for a confirmation
 * nobody can give, or leaves out part of the request, is written once more.
 */

import { precedingAssistantMessage } from "@brains/contracts";
import type { IMCPService } from "@brains/mcp-service";
import { getErrorMessage } from "@brains/utils/error";
import { isRecord } from "@brains/utils/is-record";
import type { Logger } from "@brains/utils/logger";
import { extractToolResults } from "./agent-results";
import type { AgentConfig } from "./agent-types";
import {
  asksForConfirmation,
  withoutConfirmationRequest,
} from "./confirmation-reply";
import { draftRevisionPrompt } from "./reply-draft";
import {
  assistantTurnOf,
  type AdmittedTurn,
  type GenerateResult,
  type PreparedTurn,
} from "./turn-stages";

export interface ReplyReviserDeps {
  logger: Logger;
  mcpService: IMCPService;
  replyDraftCheck: AgentConfig["replyDraftCheck"];
  entityLinks: AgentConfig["entityLinks"];
  entityReadForm: AgentConfig["entityReadForm"];
}

/** One answer the model needed two calls for: the second's text, both calls' work. */
function joinedAnswers(
  first: GenerateResult,
  second: GenerateResult,
): GenerateResult {
  const sum = (key: keyof GenerateResult["usage"]): number =>
    (first.usage[key] ?? 0) + (second.usage[key] ?? 0);
  return {
    ...second,
    steps: [...first.steps, ...second.steps],
    usage: {
      inputTokens: sum("inputTokens"),
      outputTokens: sum("outputTokens"),
      totalTokens: sum("totalTokens"),
    },
  };
}

export class ReplyReviser {
  private readonly deps: ReplyReviserDeps;

  constructor(deps: ReplyReviserDeps) {
    this.deps = deps;
  }

  /**
   * A reply asks for confirmation only over an approval the user can give.
   * Earlier replies in the history end in that request, so the model can
   * write it without calling the tool: it is asked once more, unless the turn
   * already changed something, and the request is dropped if none follows.
   */
  public async withBackedConfirmation(
    turn: AdmittedTurn,
    first: GenerateResult,
    askAgain: () => Promise<GenerateResult>,
  ): Promise<GenerateResult> {
    const unbacked = (result: GenerateResult): boolean =>
      asksForConfirmation(result.text) &&
      extractToolResults(
        result.steps,
        result.text,
        this.deps.entityLinks,
        this.deps.entityReadForm,
      ).pendingConfirmations.length === 0;
    if (!unbacked(first)) return first;
    this.deps.logger.warn("Reply asked for confirmation without an approval", {
      conversationId: turn.input.conversationId,
    });
    const withdrawn = (result: GenerateResult): GenerateResult => ({
      ...result,
      text: withoutConfirmationRequest(result.text),
    });
    if (this.mayHaveWritten(turn, first)) return withdrawn(first);
    const second = await askAgain();
    const both = joinedAnswers(first, second);
    return unbacked(second) ? withdrawn(both) : both;
  }

  /**
   * A reply is checked against the request before anyone sees it, and written
   * once more when it leaves something out. The second answer has no tools: it
   * rewords what the turn already read, so nothing runs twice. Whether the
   * saved reply completes anything is still decided after it is saved.
   */
  public async withDeliveredRequest(
    turn: AdmittedTurn,
    prepared: PreparedTurn,
    draft: GenerateResult,
    askAgain: (reminder: string) => Promise<GenerateResult>,
    signal: AbortSignal | undefined,
  ): Promise<GenerateResult> {
    const check = this.deps.replyDraftCheck;
    if (!check || draft.declined || !draft.text.trim()) return draft;
    const { toolResults, pendingConfirmations } = extractToolResults(
      draft.steps,
      draft.text,
      this.deps.entityLinks,
      this.deps.entityReadForm,
    );
    if (pendingConfirmations.length > 0) return draft;
    const { conversationId, userPermissionLevel } = turn.input;
    try {
      const missing = await check({
        conversationId,
        userPermissionLevel,
        question: prepared.effectiveMessage,
        precedingMessage: precedingAssistantMessage(prepared.history.at(-1)),
        reply: draft.text,
        turn: assistantTurnOf(turn, toolResults),
      });
      if (!missing) return draft;
      const second = await askAgain(draftRevisionPrompt(missing, draft.steps));
      const both = joinedAnswers(draft, second);
      return second.declined || !second.text.trim()
        ? { ...draft, usage: both.usage }
        : both;
    } catch (error) {
      // The draft is a whole answer. Only a cancelled turn takes it back.
      signal?.throwIfAborted();
      this.deps.logger.warn("Reply draft check failed", {
        conversationId,
        error: getErrorMessage(error),
      });
      return draft;
    }
  }

  /** Whether a call of the turn may have changed something. */
  private mayHaveWritten(turn: AdmittedTurn, result: GenerateResult): boolean {
    const effects = new Map(
      this.deps.mcpService
        .listAgentToolsForPermissionLevel(
          turn.input.userPermissionLevel,
          turn.input.sharedPlace?.actorPermissionLevel,
        )
        .map(({ tool }) => [tool.name, tool.sideEffects]),
    );
    return result.steps.some((step) =>
      step.toolCalls.some((call) => {
        // Input the SDK refused never reached the tool.
        if (call.invalid === true) return false;
        const effect = effects.get(call.toolName);
        if (effect === "none") return false;
        const output = step.toolResults.find(
          (outcome) => outcome.toolCallId === call.toolCallId,
        )?.output;
        return !(
          effect === "writes" &&
          isRecord(output) &&
          output["success"] === false
        );
      }),
    );
  }
}
