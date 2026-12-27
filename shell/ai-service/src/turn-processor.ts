/**
 * Turn Processor
 *
 * The implementation behind the agent machine's two invoked actors: a
 * full message turn (history, upload continuity, agent context, model
 * call, persistence) and the execution of a confirmed approval-gated
 * action with its follow-up, which it hands to ConfirmedActionRunner.
 * The messages both leave are written through TurnMessageRecorder.
 * AgentService wires these into the machine and stays a thin
 * orchestration façade.
 */

import {
  guestTurnSettlement,
  sumGuestSettlements,
  withEmbeddingUsage,
} from "./openai-guest-pricing";
import {
  consultationInterfaceType,
  precedingAssistantMessage,
  type AgentContextItem,
  type AssistantTurn,
} from "@brains/contracts";
import {
  getGuestDisplayCards,
  RELATED_READING_ID,
  guestInterfaceType,
  isPeerMessageTool,
  type GuestExecutionPolicy,
  type GuestTurnSettlement,
} from "@brains/contracts/chat";
import {
  assertGuestPermission,
  isGuestToolAllowed,
  requireGuestExecutionPolicy,
} from "./guest-execution";
import { getErrorMessage } from "@brains/utils/error";
import { isRecord } from "@brains/utils/is-record";
import { type Logger } from "@brains/utils/logger";
import { runToolAtPlaceLevel, type IMCPService } from "@brains/mcp-service";
import {
  groupRecordsOf,
  type ConversationMessageActor,
  type Message,
} from "@brains/conversation-service";
import { trackPeerContent } from "@brains/operation-context";
import type { IBrainCharacterService } from "@brains/identity-service";
import type {
  AgentConfig,
  AgentResponse,
  AgentTurnResponse,
  BrainAgent,
  ChatAttachment,
  ChatContext,
  StructuredChatCard,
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
import {
  buildSourcesCardFromContextItems,
  linksTo,
  withAnswerSources,
} from "./answer-sources";
import {
  extractToolResults,
  confirmationFrom,
  buildTurnToolCalls,
  buildToolErrorFallback,
  buildToolResultPromptFallback,
} from "./agent-results";
import {
  buildAgentContactCandidates,
  buildEntityMemoryRefs,
  buildRetrievedEntityRefs,
} from "./entity-memory-refs";
import { buildBrainCallOptions } from "./call-options";
import { isPeerReviewer } from "./peer-reviewer";
import {
  MISSING_APPROVAL_REMINDER,
  asksForConfirmation,
  composeConfirmationReply,
  withoutConfirmationRequest,
} from "./confirmation-reply";
import { draftRevisionPrompt } from "./reply-draft";
import { toTokenUsage } from "./generation-options";
import { aiProviderDeclinedMessage } from "./errors";
import { fetchAgentContext } from "./agent-context-fetch";
import { answerLevelOf } from "./answer-level";
import { groupRecordsRead } from "./shared-place";
import { ConfirmedActionRunner } from "./confirmed-action-runner";
import {
  TurnMessageRecorder,
  guestMessageMetadata,
  type AgentConversationStore,
} from "./turn-message-recorder";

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

/** A turn that passed admission: who is asking, and under which limits. */
interface AdmittedTurn {
  input: ProcessMessageInput;
  guest: boolean;
  guestExecution: GuestExecutionPolicy | undefined;
  /** The caller, canonically attributed; always null for a guest. */
  attributedActor: ConversationMessageActor | null;
  /** When the turn was admitted, before any of its tools ran. */
  startedAt: string;
}

/** What the model is given for a turn, and what the response needs back. */
interface PreparedTurn {
  effectiveMessage: string;
  effectiveAttachments: ChatAttachment[];
  uploadRefs: Awaited<ReturnType<typeof filterLiveUploadRefs>>;
  hasPriorResponseCandidate: boolean;
  contextItems: AgentContextItem[] | undefined;
  messages: ReturnType<typeof buildModelMessages>;
  agentContextInstructions: ReturnType<typeof buildAgentContextInstructions>;
  /** The earlier messages the model is given. */
  history: Message[];
}

type GenerateResult = Awaited<ReturnType<BrainAgent["generate"]>>;
type ExtractedToolResults = ReturnType<typeof extractToolResults>;

/** Bind the choice to the server's pending action, not the model's input or a later client response. */
function offerPlaybookSave(
  pending: ExtractedToolResults["pendingConfirmations"],
  cards: StructuredChatCard[],
  items: AgentContextItem[] | undefined,
): void {
  const offers = (items ?? []).flatMap((item) =>
    item.source === "active-playbook" && item.writeApproval
      ? [item.writeApproval]
      : [],
  );
  for (const action of pending) {
    const args = action.args;
    if (!isRecord(args)) continue;
    const [offer, another] = offers.filter(({ targets }) =>
      targets.some(
        (target) =>
          target.toolName === action.toolName &&
          target.entityType === args["entityType"] &&
          (!target.id || target.id === args["id"]),
      ),
    );
    // One button cannot stand for two guides: then the save is only a save.
    if (!offer || another) continue;
    const card = cards.find(
      (item) => item.kind === "tool-approval" && item.id === action.id,
    );
    if (card?.kind !== "tool-approval" || card.state !== "approval-requested")
      continue;
    action.playbookStep = offer.step;
    action.playbookLabel = card.playbookLabel = offer.label;
  }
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

function assistantTurnOf(
  turn: AdmittedTurn,
  toolResults: ExtractedToolResults["toolResults"],
): AssistantTurn {
  return {
    startedAt: turn.startedAt,
    retrieved: buildRetrievedEntityRefs(toolResults),
    toolCalls: buildTurnToolCalls(toolResults),
  };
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

export class TurnProcessor {
  private readonly deps: TurnProcessorDeps;
  private readonly messages: TurnMessageRecorder;
  private readonly confirmedActions: ConfirmedActionRunner;

  constructor(deps: TurnProcessorDeps) {
    this.deps = deps;
    this.messages = new TurnMessageRecorder(deps);
    this.confirmedActions = new ConfirmedActionRunner(deps, this.messages);
  }

  public async processMessage(
    input: ProcessMessageInput,
    signal?: AbortSignal,
  ): Promise<AgentResponse> {
    signal?.throwIfAborted();
    if (input.interfaceType === consultationInterfaceType)
      return this.proposeConsultation(input, signal);
    const turn = await this.admitTurn(input);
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

  /** An explicit account request, never a guest tool or a general member
   * turn. No model, private context, history, attachments or extra tools.
   * Leave dispatch to the ordinary requester-bound confirmation machine. */
  private async proposeConsultation(
    input: ProcessMessageInput,
    signal?: AbortSignal,
  ): Promise<AgentResponse> {
    const {
      actor,
      interfaceType,
      conversationId,
      channelId,
      channelName,
      interfaceId,
    } = input;
    if (
      !actor ||
      !isPeerReviewer(actor) ||
      actor.identity.kind !== "user" ||
      actor.interfaceType !== interfaceType ||
      input.userPermissionLevel !== "public" ||
      input.isAnchor ||
      input.sharedPlace ||
      input.source ||
      input.attachments.length ||
      input.guestExecution ||
      !interfaceId ||
      channelId !== conversationId
    )
      throw new Error("Account review required");
    const tool = this.deps.mcpService
      .listAgentToolsForPermissionLevel("public")
      .find(({ tool }) => tool.name === "network_ask")?.tool;
    if (!tool || (tool.isAvailable && !(await tool.isAvailable("public"))))
      return { text: "Network unavailable.", usage: emptyUsage };
    signal?.throwIfAborted();
    const args = { question: input.message };
    const output = await runToolAtPlaceLevel(tool, args, {
      interfaceType,
      interfaceId,
      conversationId,
      channelId,
      channelName,
      actor: actor.identity,
      isAnchor: false,
      userPermissionLevel: "public",
      peerMessageReview: true,
      ...(signal && { signal }),
    });
    const requested = confirmationFrom({
      args,
      toolResult: {
        toolCallId: crypto.randomUUID(),
        toolName: tool.name,
        output,
      },
    });
    if (requested?.confirmation.toolName !== "network_ask")
      return { text: "Network unavailable.", usage: emptyUsage };
    await this.deps.conversationService.addMessage({
      conversationId,
      role: "user",
      content: input.message,
      ...(await this.messages.memberMessageMetadata({
        actor,
        source: null,
        userPermissionLevel: "public",
      })),
    });
    const text = "Review the message and recipients before sending.";
    await this.messages.saveAssistantMessage({
      conversationId,
      channelId,
      channelName,
      content: text,
      userPermissionLevel: "public",
      cards: [requested.card],
    });
    return {
      text,
      usage: emptyUsage,
      pendingConfirmations: [requested.confirmation],
      cards: [requested.card],
    };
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
        this.findAskedBefore(turn, input.message);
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
        return this.recordAskedBefore(
          turn,
          input.message,
          found.value,
          preflight,
          signal,
        );
    }

    const prepared = await this.prepareModelTurn(turn, signal);
    this.logAvailableTools(turn);
    await this.recordQuestion(
      turn,
      prepared.effectiveMessage,
      prepared.effectiveAttachments,
    );

    const generate = async (
      messages: PreparedTurn["messages"],
      extra: { disableTools?: true } = {},
    ): Promise<GenerateResult> => {
      const result = await this.deps.getAgent(input.interfaceType).generate({
        messages,
        options: { ...this.callOptions(turn, prepared), ...extra },
        ...(signal ? { abortSignal: signal } : {}),
      });
      signal?.throwIfAborted();
      return result;
    };
    const answer = async (): Promise<AgentResponse> => {
      const result = await generate(prepared.messages);
      if (turn.guest) return this.recordResponse(turn, prepared, result);
      const again = (
        draft: GenerateResult,
        reminder: string,
        extra?: { disableTools: true },
      ): Promise<GenerateResult> =>
        generate(
          [
            ...prepared.messages,
            { role: "assistant", content: draft.text },
            { role: "user", content: reminder },
          ],
          extra,
        );
      const backed = await this.withBackedConfirmation(turn, result, () =>
        again(result, MISSING_APPROVAL_REMINDER),
      );
      return this.recordResponse(
        turn,
        prepared,
        await this.withDeliveredRequest(
          turn,
          prepared,
          backed,
          (reminder) => again(backed, reminder, { disableTools: true }),
          signal,
        ),
      );
    };
    const response = await answer();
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

  /**
   * A reply asks for confirmation only over an approval the user can give.
   * Earlier replies in the history end in that request, so the model can
   * write it without calling the tool: it is asked once more, unless the turn
   * already changed something, and the request is dropped if none follows.
   */
  private async withBackedConfirmation(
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
  private async withDeliveredRequest(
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

  /**
   * Every check a turn passes before anything is written. A guest turn is
   * held to its execution limits, arrives in a conversation its admission
   * created, and carries no actor, source or attachments; other turns get
   * their conversation opened and their actor attributed.
   */
  private async admitTurn(input: ProcessMessageInput): Promise<AdmittedTurn> {
    const {
      conversationId,
      message,
      interfaceType,
      channelId,
      channelName,
      actor,
      source,
      attachments,
    } = input;
    const startedAt = new Date().toISOString();
    const guest = interfaceType === guestInterfaceType;
    assertGuestPermission(input);
    const guestExecution = requireGuestExecutionPolicy(input);
    if (
      guestExecution &&
      (!message.trim() ||
        message.length > guestExecution.limits.messageCharacters)
    )
      throw new Error("Guest input limit exceeded");
    if (guest) {
      if (actor || source || attachments.length)
        throw new Error("Guest execution denied");
      const stored =
        await this.deps.conversationService.getConversation(conversationId);
      if (stored?.interfaceType !== guestInterfaceType || stored.personId) {
        throw new Error("Guest conversation unavailable");
      }
    }
    const attributedActor = guest
      ? null
      : await this.messages.enrichActor(actor);

    // Ensure conversation exists. Conversation-service currently requires a
    // channelId for storage compatibility; do not reuse this fallback for tool
    // provenance, where absent channelId must remain absent.
    const storageChannelId = channelId ?? conversationId;
    // Guest admission must pre-create ownership. Never recreate a deleted guest.
    if (!guest)
      await this.deps.conversationService.startConversation({
        sessionId: conversationId,
        interfaceType,
        channelId: storageChannelId,
        metadata: {
          channelName,
          interfaceType,
          channelId: storageChannelId,
        },
      });
    return { input, guest, guestExecution, attributedActor, startedAt };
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
    await this.recordQuestion(turn, message, attachments);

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

  private async recordQuestion(
    turn: AdmittedTurn,
    message: string,
    attachments: ChatAttachment[],
  ): Promise<void> {
    const { conversationId, source, userPermissionLevel, sharedPlace } =
      turn.input;
    await this.deps.conversationService.addMessage({
      conversationId,
      role: "user",
      content: message,
      ...(turn.guest
        ? guestMessageMetadata({})
        : await this.messages.memberMessageMetadata({
            actor: turn.attributedActor,
            source,
            userPermissionLevel,
            sharedPlace,
            attachments,
            actorAlreadyEnriched: true,
          })),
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

  /** A visitor's question a published FAQ already answers, when one does. */
  private async findAskedBefore(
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
  private async recordAskedBefore(
    turn: AdmittedTurn,
    question: string,
    hit: AskedBeforeAnswer,
    settlement: GuestTurnSettlement,
    signal?: AbortSignal,
  ): Promise<AgentResponse> {
    signal?.throwIfAborted();
    await this.recordQuestion(turn, question, []);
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
      ? this.recordGuestResponse(turn, result, extracted)
      : this.recordMemberResponse(turn, prepared, result, extracted);
  }

  /**
   * A visitor's reply carries only its public sources. A guest turn never
   * has agent context (fetchAgentContext declines the guest interface), so
   * there is no context sources card to add.
   */
  private async recordGuestResponse(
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

  private async recordMemberResponse(
    turn: AdmittedTurn,
    prepared: PreparedTurn,
    result: GenerateResult,
    {
      toolResults,
      pendingConfirmations,
      totalToolCalls,
      cards,
    }: ExtractedToolResults,
  ): Promise<AgentResponse> {
    const { conversationId, channelId, channelName, userPermissionLevel } =
      turn.input;
    // The SDK sees an identity, not the transport's role and bot flag. Never
    // persist or queue a review that its original speaker cannot resolve.
    const blockedPeer =
      pendingConfirmations.some(({ toolName }) =>
        isPeerMessageTool(toolName),
      ) &&
      (!isPeerReviewer(turn.input.actor) ||
        turn.input.actor?.interfaceType !== turn.input.interfaceType);
    if (blockedPeer) {
      pendingConfirmations = pendingConfirmations.filter(
        ({ toolName }) => !isPeerMessageTool(toolName),
      );
      cards = cards.filter(
        (card) =>
          card.kind !== "tool-approval" || !isPeerMessageTool(card.toolName),
      );
    }
    const awaitingConfirmation = pendingConfirmations.length > 0;
    if (awaitingConfirmation && userPermissionLevel === "admin") {
      // A guide may have started or advanced in this very turn.
      const items = toolResults.some(
        (result) => result.toolName === "playbook_manage",
      )
        ? await fetchAgentContext(this.deps, {
            conversationId,
            channelId,
            channelName,
            userPermissionLevel,
            interfaceType: turn.input.interfaceType,
            message: turn.input.message,
          })
        : prepared.contextItems;
      offerPlaybookSave(pendingConfirmations, cards, items);
    }
    const sourcesCard = buildSourcesCardFromContextItems(prepared.contextItems);
    const responseCards = sourcesCard ? [...cards, sourcesCard] : cards;

    const answer = blockedPeer
      ? "Nothing sent. A personal account is required to review peer messages."
      : result.text;
    const responseText = awaitingConfirmation
      ? composeConfirmationReply(answer, pendingConfirmations)
      : answer.trim().length > 0
        ? answer
        : (buildToolResultPromptFallback(toolResults) ??
          buildToolErrorFallback(toolResults) ??
          result.text);
    // Only a completed reply carries turn facts; a reply awaiting
    // confirmation has not done what it proposes.
    const turnFacts = awaitingConfirmation
      ? {}
      : {
          entityMemoryRefs: buildEntityMemoryRefs(toolResults),
          agentContactCandidates: buildAgentContactCandidates(toolResults),
          assistantTurn: assistantTurnOf(turn, toolResults),
        };

    // An answer that builds on an earlier one stays with that one's groups.
    const groupRecords = groupRecordsRead(
      turn.input.groupReads,
      prepared.history.flatMap(groupRecordsOf),
    );

    // Save assistant response. When a tool requires confirmation, do not save
    // potentially misleading model completion text (e.g. "Deleted.") before
    // the action has actually been confirmed and executed.
    //
    // Store structured refs for entities this turn created/updated so their IDs
    // stay addressable next turn. These refs are injected into model history
    // from metadata only; visible assistant content stays clean.
    if (responseText.trim())
      await this.messages.saveAssistantMessage({
        conversationId,
        content: responseText,
        channelId,
        channelName,
        userPermissionLevel,
        sharedPlace: turn.input.sharedPlace,
        cards: responseCards,
        groupRecordsOf: groupRecords,
        // Only an admin's private answer can hold more than the team may see.
        ...(userPermissionLevel === "admin" && {
          answerLevel: answerLevelOf({
            steps: result.steps,
            contextItems: prepared.contextItems,
            history: prepared.history,
            attachments: prepared.effectiveAttachments,
          }),
        }),
        ...turnFacts,
      });

    this.deps.logger.debug("Chat completed", {
      conversationId,
      responseLength: responseText.length,
      toolCalls: totalToolCalls,
      stepCount: result.steps.length,
      usage: result.usage,
    });

    return {
      text: responseText,
      ...(result.declined && { error: aiProviderDeclinedMessage }),
      toolResults,
      ...(responseCards.length > 0 ? { cards: responseCards } : {}),
      usage: toTokenUsage(result.usage),
      ...(awaitingConfirmation ? { pendingConfirmations } : {}),
    };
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
