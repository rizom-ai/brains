/**
 * Turn Processor
 *
 * The implementation behind the agent machine's two invoked actors: a
 * full message turn (history, upload continuity, agent context, model
 * call, persistence) and the execution of a confirmed approval-gated
 * action with its follow-up, which it hands to ConfirmedActionRunner.
 * The messages both leave are written through TurnMessageRecorder.
 * A message turn is admitted by TurnAdmission; a member's reply is checked
 * by ReplyReviser and recorded by MemberReplies, a visitor's by GuestReplies.
 * AgentService wires these into the machine and stays a thin
 * orchestration façade.
 */

import { describeModelFailure } from "./failure-log";
import {
  GuestTurnFailedError,
  failedGuestResponse,
} from "./guest-turn-failure";
import {
  guestTurnSettlement,
  nothingCalled,
  sumGuestSettlements,
  withEmbeddingUsage,
} from "./openai-guest-pricing";
import {
  consultationInterfaceType,
  precedingAssistantMessage,
} from "@brains/contracts";
import type { GuestTurnSettlement } from "@brains/contracts/chat";
import { isGuestToolAllowed } from "./guest-execution";
import { type Logger } from "@brains/utils/logger";
import type { IMCPService } from "@brains/mcp-service";
import { trackPeerContent } from "@brains/operation-context";
import type { IBrainCharacterService } from "@brains/identity-service";
import type {
  AgentConfig,
  AgentResponse,
  AgentTurnResponse,
  BrainAgent,
  ChatContext,
  AskedBeforeAnswer,
} from "./agent-types";
import {
  emptyUsage,
  type ProcessMessageInput,
  type ExecuteActionInput,
} from "./agent-machine";
import {
  buildAttachmentOnlyResponse,
  buildAttachmentOnlyActionsCard,
  filterLiveUploadRefs,
  hydrateUploadAttachments,
} from "./attachment-intake";
import {
  buildAgentContextInstructions,
  buildMessageWithAttachments,
  buildModelMessages,
  resolveConversationUploadContinuity,
} from "./conversation-messages";
import { extractToolResults } from "./agent-results";
import { buildBrainCallOptions } from "./call-options";
import { MISSING_APPROVAL_REMINDER } from "./confirmation-reply";
import { fetchAgentContext } from "./agent-context-fetch";
import { ConfirmedActionRunner } from "./confirmed-action-runner";
import { proposeConsultation } from "./consultation-proposal";
import { GuestReplies } from "./guest-replies";
import { MemberReplies } from "./member-replies";
import { ReplyReviser } from "./reply-reviser";
import { TurnAdmission } from "./turn-admission";
import {
  TurnMessageRecorder,
  type AgentConversationStore,
} from "./turn-message-recorder";
import type { AdmittedTurn, GenerateResult, PreparedTurn } from "./turn-stages";

export interface TurnProcessorDeps {
  logger: Logger;
  conversationService: AgentConversationStore;
  mcpService: IMCPService;
  identityService: IBrainCharacterService;
  /** Lazy agent access so invalidation stays with AgentService. */
  getAgent: (interfaceType: string) => BrainAgent;
  assistantAgentId: string | undefined;
  canonicalIdentityResolver: AgentConfig["canonicalIdentityResolver"];
  memberGroupIds: AgentConfig["memberGroupIds"];
  agentContextProvider: AgentConfig["agentContextProvider"];
  replyDraftCheck: AgentConfig["replyDraftCheck"];
  uploadAttachmentResolver: AgentConfig["uploadAttachmentResolver"];
  guestAnswerSources: AgentConfig["guestAnswerSources"];
  entityLinks: AgentConfig["entityLinks"];
  entityReadForm: AgentConfig["entityReadForm"];
  guestAskedBefore: AgentConfig["guestAskedBefore"];
  embeddingUsage: AgentConfig["embeddingUsage"];
  generationUsage: AgentConfig["generationUsage"];
}

export class TurnProcessor {
  private readonly deps: TurnProcessorDeps;
  private readonly messages: TurnMessageRecorder;
  private readonly confirmedActions: ConfirmedActionRunner;
  private readonly admission: TurnAdmission;
  private readonly reviser: ReplyReviser;
  private readonly guestReplies: GuestReplies;
  private readonly memberReplies: MemberReplies;

  constructor(deps: TurnProcessorDeps) {
    this.deps = deps;
    this.messages = new TurnMessageRecorder(deps);
    this.confirmedActions = new ConfirmedActionRunner(deps, this.messages);
    this.admission = new TurnAdmission(deps, this.messages);
    this.reviser = new ReplyReviser(deps);
    this.guestReplies = new GuestReplies(deps, this.messages, this.admission);
    this.memberReplies = new MemberReplies(deps, this.messages);
  }

  public async processMessage(
    input: ProcessMessageInput,
    signal?: AbortSignal,
  ): Promise<AgentResponse> {
    signal?.throwIfAborted();
    if (input.interfaceType === consultationInterfaceType)
      return proposeConsultation(this.deps, this.messages, input, signal);
    const turn = await this.admission.admitTurn(input);
    if (input.message.trim().length === 0 && input.attachments.length > 0)
      return this.answerAttachmentsOnly(turn);

    const run = (): Promise<AgentResponse> =>
      trackPeerContent(
        () => this.processAdmittedTurn(turn, signal),
        [],
        "approval",
      );
    const meter = this.deps.embeddingUsage;
    if (!turn.guest || !meter) return run();
    // One scope includes preflight misses/failures, preparation and answer sources.
    const { value: response, usage } = await meter.measure(run, signal);
    return response.guestSettlement
      ? {
          ...response,
          guestSettlement: withEmbeddingUsage(response.guestSettlement, usage),
        }
      : response;
  }

  private async processAdmittedTurn(
    turn: AdmittedTurn,
    signal?: AbortSignal,
  ): Promise<AgentResponse> {
    signal?.throwIfAborted();
    const { input } = turn;
    let preflight: GuestTurnSettlement | undefined;
    if (turn.guest && this.deps.guestAskedBefore) {
      const check = (): Promise<AskedBeforeAnswer | undefined> =>
        this.guestReplies.findAskedBefore(turn, input.message);
      const meter = this.deps.generationUsage;
      const found = meter
        ? await meter.measure(check, signal)
        : {
            value: await check(),
            settlement: guestTurnSettlement([], undefined),
          };
      preflight = found.settlement;
      signal?.throwIfAborted();
      if (found.value)
        return this.guestReplies
          .recordAskedBefore(
            turn,
            input.message,
            found.value,
            preflight,
            signal,
          )
          .catch((error: unknown) =>
            this.failVisitor(turn, error, found.settlement, signal),
          );
    }

    const response = turn.guest
      ? await this.answerVisitor(turn, signal)
      : await this.answerMember(turn, signal);
    return preflight
      ? {
          ...response,
          guestSettlement: sumGuestSettlements(
            preflight,
            response.guestSettlement ?? guestTurnSettlement([], undefined),
          ),
        }
      : response;
  }

  /** A turn made ready for the model, its question stored. */
  private async prepareQuestion(
    turn: AdmittedTurn,
    signal: AbortSignal | undefined,
  ): Promise<PreparedTurn> {
    const prepared = await this.prepareModelTurn(turn, signal);
    this.logAvailableTools(turn);
    await this.admission.recordQuestion(
      turn,
      prepared.effectiveMessage,
      prepared.effectiveAttachments,
    );
    return prepared;
  }

  private async generate(
    turn: AdmittedTurn,
    prepared: PreparedTurn,
    signal: AbortSignal | undefined,
    messages: PreparedTurn["messages"] = prepared.messages,
    extra: { disableTools?: true } = {},
  ): Promise<GenerateResult> {
    const result = await this.deps.getAgent(turn.input.interfaceType).generate({
      messages,
      options: { ...this.callOptions(turn, prepared), ...extra },
      ...(signal ? { abortSignal: signal } : {}),
    });
    signal?.throwIfAborted();
    return result;
  }

  private async answerMember(
    turn: AdmittedTurn,
    signal: AbortSignal | undefined,
  ): Promise<AgentResponse> {
    const prepared = await this.prepareQuestion(turn, signal);
    const result = await this.generate(turn, prepared, signal);
    const again = (
      draft: GenerateResult,
      reminder: string,
      extra?: { disableTools: true },
    ): Promise<GenerateResult> =>
      this.generate(
        turn,
        prepared,
        signal,
        [
          ...prepared.messages,
          { role: "assistant", content: draft.text },
          { role: "user", content: reminder },
        ],
        extra,
      );
    const backed = await this.reviser.withBackedConfirmation(turn, result, () =>
      again(result, MISSING_APPROVAL_REMINDER),
    );
    return this.recordResponse(
      turn,
      prepared,
      await this.reviser.withDeliveredRequest(
        turn,
        prepared,
        backed,
        (reminder) => again(backed, reminder, { disableTools: true }),
        signal,
      ),
    );
  }

  /**
   * A visitor's answer. A turn that fails still reports what it had cost by
   * then, so the budget is charged that and not the most it could have been.
   */
  private async answerVisitor(
    turn: AdmittedTurn,
    signal: AbortSignal | undefined,
  ): Promise<AgentResponse> {
    const unmeasured = guestTurnSettlement([], undefined);
    let settlement = nothingCalled;
    try {
      const prepared = await this.prepareQuestion(turn, signal);
      settlement = unmeasured;
      const result = await this.generate(turn, prepared, signal);
      settlement = result.guestSettlement ?? unmeasured;
      return await this.recordResponse(turn, prepared, result);
    } catch (error) {
      return this.failVisitor(turn, error, settlement, signal);
    }
  }

  /** A visitor's failed turn, logged for the owner and handed on with its cost. */
  private failVisitor(
    turn: AdmittedTurn,
    error: unknown,
    settlement: GuestTurnSettlement,
    signal: AbortSignal | undefined,
  ): AgentResponse {
    // Stopped work has not failed: whoever stopped it is told so.
    signal?.throwIfAborted();
    this.deps.logger.error("Agent turn failed", {
      conversationId: turn.input.conversationId,
      error: describeModelFailure(
        error instanceof GuestTurnFailedError ? error.cause : error,
      ),
    });
    return failedGuestResponse(error, settlement);
  }

  private async answerAttachmentsOnly(
    turn: AdmittedTurn,
  ): Promise<AgentResponse> {
    const {
      conversationId,
      message,
      channelId,
      channelName,
      userPermissionLevel,
      attachments,
    } = turn.input;
    // Admission refuses a guest turn with attachments, so this is a member's.
    await this.admission.recordQuestion(turn, message, attachments);

    const responseText = buildAttachmentOnlyResponse(attachments);
    const actionsCard = buildAttachmentOnlyActionsCard(attachments);
    const responseCards = actionsCard ? [actionsCard] : [];
    await this.messages.saveAssistantMessage({
      conversationId,
      content: responseText,
      channelId,
      channelName,
      userPermissionLevel,
      cards: responseCards,
    });

    return {
      text: responseText,
      toolResults: [],
      ...(responseCards.length > 0 ? { cards: responseCards } : {}),
      usage: emptyUsage,
    };
  }

  /** History, upload continuity and agent context, shaped for the model. */
  private async prepareModelTurn(
    turn: AdmittedTurn,
    signal: AbortSignal | undefined,
  ): Promise<PreparedTurn> {
    const {
      conversationId,
      message,
      interfaceType,
      channelId,
      channelName,
      userPermissionLevel,
      attachments,
    } = turn.input;
    const historyMessages = (
      await this.messages.historyFor(
        conversationId,
        turn.input,
        turn.attributedActor,
      )
    ).map((entry) => (turn.guest ? { ...entry, metadata: null } : entry));

    const uploadContinuity = resolveConversationUploadContinuity({
      message,
      currentAttachments: attachments,
      historyMessages,
    });
    const uploadRefs = await filterLiveUploadRefs({
      refs: uploadContinuity.refs,
      resolver: this.deps.uploadAttachmentResolver,
      logger: this.deps.logger,
    });

    const effectiveMessage = uploadContinuity.message;
    const effectiveAttachments = await hydrateUploadAttachments({
      currentAttachments: uploadContinuity.attachments,
      uploadRefs,
      resolver: this.deps.uploadAttachmentResolver,
      logger: this.deps.logger,
    });
    const contextItems = await fetchAgentContext(this.deps, {
      conversationId,
      message: effectiveMessage,
      interfaceType,
      channelId,
      channelName,
      userPermissionLevel,
    });
    signal?.throwIfAborted();

    const modelMessage = buildMessageWithAttachments(
      effectiveMessage,
      effectiveAttachments,
      {
        uploadRefs,
        ...(uploadContinuity.priorResponseRef
          ? { priorResponseRef: uploadContinuity.priorResponseRef }
          : {}),
      },
    );
    return {
      effectiveMessage,
      effectiveAttachments,
      uploadRefs,
      hasPriorResponseCandidate:
        uploadContinuity.priorResponseRef !== undefined,
      contextItems,
      messages: buildModelMessages(historyMessages, modelMessage),
      agentContextInstructions: buildAgentContextInstructions(contextItems),
      history: historyMessages,
    };
  }

  private logAvailableTools(turn: AdmittedTurn): void {
    const tools = this.deps.mcpService
      .listAgentToolsForPermissionLevel(
        turn.input.userPermissionLevel,
        turn.input.sharedPlace?.actorPermissionLevel,
      )
      .filter(({ tool }) => !turn.guest || isGuestToolAllowed(tool))
      .map((t) => t.tool.name);
    this.deps.logger.debug("Available tools for this call", {
      toolCount: tools.length,
      tools,
    });
  }

  private callOptions(
    turn: AdmittedTurn,
    prepared: PreparedTurn,
  ): ReturnType<typeof buildBrainCallOptions> {
    const {
      conversationId,
      interfaceType,
      interfaceId,
      channelId,
      channelName,
      userPermissionLevel,
      sharedPlace,
      groupReads,
      isAnchor,
    } = turn.input;
    const hasCurrentUploadAttachments = prepared.effectiveAttachments.some(
      (attachment) => attachment.source !== undefined,
    );
    return buildBrainCallOptions({
      ...(!turn.guest && {
        userText: turn.input.message,
        precedingMessage: precedingAssistantMessage(prepared.history.at(-1)),
      }),
      hasAccessibleUploads:
        hasCurrentUploadAttachments || prepared.uploadRefs.length > 0,
      guestExecution: turn.guestExecution,
      ...(turn.guest && turn.input.guestScreening
        ? { guestScreening: turn.input.guestScreening }
        : {}),
      userPermissionLevel,
      sharedPlace,
      groupReads,
      isAnchor,
      conversationId,
      channelId,
      channelName,
      interfaceType,
      interfaceId,
      ...(turn.attributedActor ? { actor: turn.attributedActor } : {}),
      hasPriorResponseCandidate: prepared.hasPriorResponseCandidate,
      ...(prepared.agentContextInstructions
        ? { agentContextInstructions: prepared.agentContextInstructions }
        : {}),
    });
  }

  private async recordResponse(
    turn: AdmittedTurn,
    prepared: PreparedTurn,
    result: GenerateResult,
  ): Promise<AgentResponse> {
    const extracted = extractToolResults(
      result.steps,
      result.text,
      this.deps.entityLinks,
      this.deps.entityReadForm,
      turn.guest ? turn.input.message : undefined,
    );
    return turn.guest
      ? this.guestReplies.recordGuestResponse(turn, result, extracted)
      : this.memberReplies.recordMemberResponse(
          turn,
          prepared,
          result,
          extracted,
        );
  }

  public async persistCancelledAction(
    conversationId: string,
    response: AgentResponse,
    context: {
      channelId: string | undefined;
      channelName: string | undefined;
      userPermissionLevel: ChatContext["userPermissionLevel"];
    },
    groupRecordsOf?: readonly string[],
  ): Promise<void> {
    await this.confirmedActions.persistCancelledAction(
      conversationId,
      response,
      context,
      groupRecordsOf,
    );
  }

  public async executeConfirmedAction(
    input: ExecuteActionInput,
    signal?: AbortSignal,
  ): Promise<AgentTurnResponse> {
    return trackPeerContent(
      () => this.confirmedActions.executeConfirmedAction(input, signal),
      [],
      "approval",
    );
  }
}
