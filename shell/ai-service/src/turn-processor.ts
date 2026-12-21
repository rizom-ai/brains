/**
 * Turn Processor
 *
 * The implementation behind the agent machine's two invoked actors: a
 * full message turn (history, upload continuity, agent context, model
 * call, persistence) and the execution of a confirmed approval-gated
 * action with its follow-up. AgentService wires these into the machine
 * and stays a thin orchestration façade.
 */

import {
  guestTurnSettlement,
  sumGuestSettlements,
  withEmbeddingUsage,
} from "./openai-guest-pricing";
import type {
  AgentContextItem,
  AskedBefore,
  AssistantTurn,
} from "@brains/contracts";
import {
  guestInterfaceType,
  isPeerMessageTool,
  getGuestSourceCards,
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
import type { IMCPService, ToolContext } from "@brains/mcp-service";
import type {
  ConversationMessageActor,
  ConversationMessageSource,
  IConversationService,
} from "@brains/conversation-service";
import type { IBrainCharacterService } from "@brains/identity-service";
import type {
  AgentConfig,
  AgentResponse,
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
  buildAsyncGenerationFallback,
  buildAttachmentOnlyResponse,
  buildAttachmentOnlyActionsCard,
  filterLiveUploadRefs,
  hydrateUploadAttachments,
} from "./attachment-intake";
import {
  buildAgentContextInstructions,
  buildMessageWithAttachments,
  buildModelMessages,
  filterConversationHistoryForPermission,
  resolveConversationUploadContinuity,
} from "./conversation-messages";
import {
  buildSourcesCardFromContextItems,
  withAnswerSources,
} from "./answer-sources";
import {
  extractToolResults,
  buildTurnToolCalls,
  buildToolErrorFallback,
  buildToolResultPromptFallback,
} from "./agent-results";
import {
  buildAgentContactCandidates,
  buildEntityMemoryRefs,
  buildRetrievedEntityRefs,
  type AgentContactCandidate,
  type EntityMemoryRef,
} from "./entity-memory-refs";
import { buildAssistantActor } from "./assistant-actor";
import { buildBrainCallOptions } from "./call-options";
import { buildConfirmedActionResult } from "./confirmed-action";
import { composeConfirmationReply } from "./confirmation-reply";
import { buildMessageMetadata, withMessageMetadata } from "./message-metadata";
import { toTokenUsage } from "./generation-options";
import { aiProviderDeclinedMessage } from "./errors";

/**
 * The conversation operations the agent performs.
 *
 * IConversationService also lists, searches and reads single conversations;
 * asking for all of it meant a test could not supply three methods without
 * asserting it was the whole service.
 */
export type AgentConversationStore = Pick<
  IConversationService,
  "startConversation" | "addMessage" | "getMessages" | "getConversation"
>;

export interface TurnProcessorDeps {
  logger: Logger;
  conversationService: AgentConversationStore;
  mcpService: IMCPService;
  identityService: IBrainCharacterService;
  /** Lazy agent access so invalidation stays with AgentService. */
  getAgent: (interfaceType: string) => BrainAgent;
  assistantAgentId: string | undefined;
  canonicalIdentityResolver: AgentConfig["canonicalIdentityResolver"];
  agentContextProvider: AgentConfig["agentContextProvider"];
  uploadAttachmentResolver: AgentConfig["uploadAttachmentResolver"];
  guestAnswerSources: AgentConfig["guestAnswerSources"];
  entityLinks: AgentConfig["entityLinks"];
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
}

interface PostConfirmationFollowUpParams {
  playbookStep?: string | undefined;
  conversationId: string;
  resultText: string;
  interfaceType: string;
  channelId: string | undefined;
  channelName: string;
  userPermissionLevel: NonNullable<ChatContext["userPermissionLevel"]>;
  isAnchor: boolean;
  signal: AbortSignal | undefined;
}

type GenerateResult = Awaited<ReturnType<BrainAgent["generate"]>>;
type ExtractedToolResults = ReturnType<typeof extractToolResults>;

/** Bind the choice to the server's pending action, not the model's input or a later client response. */
function offerPlaybookSave(
  pending: ExtractedToolResults["pendingConfirmations"],
  cards: StructuredChatCard[],
  items: AgentContextItem[] | undefined,
): void {
  const offer = items?.find(
    (item) => item.source === "active-playbook",
  )?.writeApproval;
  if (!offer) return;
  for (const action of pending) {
    const args = action.args;
    if (
      !isRecord(args) ||
      !offer.targets.some(
        (target) =>
          target.toolName === action.toolName &&
          target.entityType === args["entityType"] &&
          (!target.id || target.id === args["id"]),
      )
    )
      continue;
    const card = cards.find(
      (item) => item.kind === "tool-approval" && item.id === action.id,
    );
    if (card?.kind !== "tool-approval" || card.state !== "approval-requested")
      continue;
    // A provider can reuse tool-call ids. A stale button must never approve a new write.
    action.id = card.id = `approval:${crypto.randomUUID()}`;
    action.playbookStep = offer.step;
    action.playbookLabel = card.playbookLabel = offer.label;
  }
}

interface MemberMessageMetadataParams {
  actor: ConversationMessageActor | null;
  source: ConversationMessageSource | null;
  userPermissionLevel: NonNullable<ChatContext["userPermissionLevel"]>;
  attachments?: ChatAttachment[];
  cards?: StructuredChatCard[];
  entityMemoryRefs?: EntityMemoryRef[];
  agentContactCandidates?: AgentContactCandidate[];
  assistantTurn?: AssistantTurn | undefined;
  actorAlreadyEnriched?: boolean;
}

/** An assistant reply to a member, before its actor and source are added. */
type AssistantMessage = Omit<
  MemberMessageMetadataParams,
  "actor" | "source" | "attachments" | "actorAlreadyEnriched"
> & {
  conversationId: string;
  content: string;
  channelId: string | undefined;
  channelName: string;
};

interface GuestMessageMetadataParams {
  cards?: StructuredChatCard[];
  /** The FAQ that gave a visitor's reply in the model's place. */
  askedBefore?: AskedBefore;
  faqCapture?: { faqId: string; question: string };
}

/**
 * A visitor's message keeps no actor, source or attachments: it is always
 * public and carries only its public sources and FAQ provenance.
 */
function guestMessageMetadata({
  cards,
  askedBefore,
  faqCapture,
}: GuestMessageMetadataParams): { metadata: Record<string, unknown> } {
  const sourceCards = getGuestSourceCards(cards);
  return {
    metadata: {
      userPermissionLevel: "public",
      ...(sourceCards.length ? { cards: sourceCards } : {}),
      ...(askedBefore ? { askedBefore } : {}),
      ...(faqCapture ? { faqCapture } : {}),
    },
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

  constructor(deps: TurnProcessorDeps) {
    this.deps = deps;
  }

  public async processMessage(
    input: ProcessMessageInput,
    signal?: AbortSignal,
  ): Promise<AgentResponse> {
    signal?.throwIfAborted();
    const turn = await this.admitTurn(input);
    if (input.message.trim().length === 0 && input.attachments.length > 0)
      return this.answerAttachmentsOnly(turn);

    const run = (): Promise<AgentResponse> =>
      this.processAdmittedTurn(turn, signal);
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

    const answer = async (): Promise<AgentResponse> => {
      const result = await this.deps.getAgent(input.interfaceType).generate({
        messages: prepared.messages,
        options: this.callOptions(turn, prepared),
        ...(signal ? { abortSignal: signal } : {}),
      });
      signal?.throwIfAborted();
      return this.recordResponse(turn, prepared, result);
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
    const attributedActor = guest ? null : await this.enrichActor(actor);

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
    await this.saveAssistantMessage({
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
    const storedHistoryMessages =
      await this.deps.conversationService.getMessages(conversationId, {
        limit: 50,
      });
    const historyMessages = filterConversationHistoryForPermission(
      storedHistoryMessages,
      userPermissionLevel,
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
    const contextItems = await this.fetchAgentContext({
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
    };
  }

  private logAvailableTools(turn: AdmittedTurn): void {
    const tools = this.deps.mcpService
      .listAgentToolsForPermissionLevel(turn.input.userPermissionLevel)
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
    const { conversationId, source, userPermissionLevel } = turn.input;
    await this.deps.conversationService.addMessage({
      conversationId,
      role: "user",
      content: message,
      ...(turn.guest
        ? guestMessageMetadata({})
        : await this.memberMessageMetadata({
            actor: turn.attributedActor,
            source,
            userPermissionLevel,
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
      isAnchor,
    } = turn.input;
    const hasCurrentUploadAttachments = prepared.effectiveAttachments.some(
      (attachment) => attachment.source !== undefined,
    );
    return buildBrainCallOptions({
      hasAccessibleUploads:
        hasCurrentUploadAttachments || prepared.uploadRefs.length > 0,
      guestExecution: turn.guestExecution,
      ...(turn.guest && turn.input.guestScreening
        ? { guestScreening: turn.input.guestScreening }
        : {}),
      userPermissionLevel,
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
    await this.saveGuestReply(turn.input.conversationId, hit.answer, {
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

  /** A visitor's sources are the public pages closest to the answer, when found. */
  private async withGuestAnswerSources(
    cards: StructuredChatCard[],
    answer: string,
  ): Promise<StructuredChatCard[]> {
    const find = this.deps.guestAnswerSources;
    if (!find || answer.trim().length === 0) return cards;
    try {
      const pages = await find({ answer });
      if (!pages.length) return cards;
      // A nearby directory profile is not evidence that a peer answered.
      // Keep explicit peer credits ahead of local pages, not inferred peers.
      const peers = getGuestSourceCards(cards).flatMap((card) =>
        card.sources.filter((source) => source.brain),
      );
      return withAnswerSources(cards, [
        ...peers,
        ...pages.filter((page) => !peers.length || page.entityType !== "agent"),
      ]);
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
    { toolResults, pendingConfirmations, cards }: ExtractedToolResults,
  ): Promise<AgentResponse> {
    if (pendingConfirmations.length > 0)
      throw new Error("Guest execution denied");
    // A refusal is not an answer, so it has no sources to find.
    const responseCards =
      result.guestScreening?.outcome === "refused"
        ? cards
        : await this.withGuestAnswerSources(cards, result.text);
    const responseText =
      result.text.trim().length > 0
        ? result.text
        : (buildToolResultPromptFallback(toolResults) ?? result.text);

    if (responseText.trim())
      await this.saveGuestReply(turn.input.conversationId, responseText, {
        cards: responseCards,
      });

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
    const awaitingConfirmation = pendingConfirmations.length > 0;
    if (awaitingConfirmation && userPermissionLevel === "admin") {
      // A guide may have started or advanced in this very turn.
      const items = toolResults.some(
        (result) => result.toolName === "playbook_manage",
      )
        ? await this.fetchAgentContext({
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

    const responseText = awaitingConfirmation
      ? composeConfirmationReply(result.text, pendingConfirmations)
      : result.text.trim().length > 0
        ? result.text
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
          assistantTurn: {
            startedAt: turn.startedAt,
            retrieved: buildRetrievedEntityRefs(toolResults),
            toolCalls: buildTurnToolCalls(toolResults),
          },
        };

    // Save assistant response. When a tool requires confirmation, do not save
    // potentially misleading model completion text (e.g. "Deleted.") before
    // the action has actually been confirmed and executed.
    //
    // Store structured refs for entities this turn created/updated so their IDs
    // stay addressable next turn. These refs are injected into model history
    // from metadata only; visible assistant content stays clean.
    if (responseText.trim())
      await this.saveAssistantMessage({
        conversationId,
        content: responseText,
        channelId,
        channelName,
        userPermissionLevel,
        cards: responseCards,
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
  ): Promise<void> {
    const channelName =
      context.channelName ?? context.channelId ?? conversationId;
    await this.saveAssistantMessage({
      conversationId,
      content: response.text,
      channelId: context.channelId,
      channelName,
      userPermissionLevel: context.userPermissionLevel ?? "public",
      cards: response.cards ?? [],
    });
  }

  public async executeConfirmedAction(
    input: ExecuteActionInput,
    signal?: AbortSignal,
  ): Promise<AgentResponse> {
    signal?.throwIfAborted();
    if (input.interfaceType === guestInterfaceType)
      throw new Error("Guest execution denied");
    const {
      conversationId,
      pendingConfirmation,
      interfaceType,
      interfaceId,
      channelId,
      channelName,
      userPermissionLevel,
      isAnchor,
      actor,
    } = input;
    const attributedActor = await this.enrichActor(actor);

    const tools =
      this.deps.mcpService.listAgentToolsForPermissionLevel(
        userPermissionLevel,
      );
    const tool = tools.find(
      (t) => t.tool.name === pendingConfirmation.toolName,
    );

    const peer = isPeerMessageTool(pendingConfirmation.toolName);
    let result: unknown;
    if (!tool) {
      result = {
        success: false,
        error: `Tool '${pendingConfirmation.toolName}' not found.`,
      };
    } else {
      const context: ToolContext = {
        interfaceType,
        ...(interfaceId ? { interfaceId } : {}),
        actor: attributedActor?.identity ?? this.getAssistantActor().identity,
        ...(attributedActor?.displayName
          ? { displayName: attributedActor.displayName }
          : {}),
        conversationId,
        ...(channelId ? { channelId } : {}),
        channelName,
        userPermissionLevel,
        ...(pendingConfirmation.playbookStep
          ? { playbookStep: pendingConfirmation.playbookStep }
          : {}),
        // The confirmed run acts for the same caller the request did.
        isAnchor,
        ...(signal ? { signal } : {}),
      };

      // A disconnect may prevent dispatch. Once dispatched, the outcome must
      // reach conversation history even if nobody is waiting for the reply.
      signal?.throwIfAborted();
      try {
        result = await tool.tool.handler(pendingConfirmation.args, context);
      } catch (error) {
        result = {
          success: false,
          error: peer
            ? "No reply received. Delivery couldn't be verified."
            : getErrorMessage(error),
        };
      }
    }
    const outcome = buildConfirmedActionResult(pendingConfirmation, result);
    const failed = outcome.cards.some(
      (card) => card.kind === "tool-approval" && card.state === "output-error",
    );
    // A peer reply is already an answer. Don't interpolate it into a
    // follow-up prompt or invite the model to send a second message.
    const saveOnly =
      pendingConfirmation.playbookLabel && !pendingConfirmation.playbookStep;
    const response =
      failed || peer || saveOnly || signal?.aborted
        ? undefined
        : await this.followUpAfterConfirmedAction({
            conversationId,
            toolName: pendingConfirmation.toolName,
            playbookStep: pendingConfirmation.playbookStep,
            resultText: outcome.resultText,
            interfaceType,
            channelId,
            channelName,
            userPermissionLevel,
            isAnchor,
            signal,
          });
    const fallbackText = buildAsyncGenerationFallback(
      pendingConfirmation.toolName,
      result,
    );
    const confirmationFollowUp = response?.text.trim();
    const responseText = confirmationFollowUp
      ? `${outcome.resultText}\n\n${confirmationFollowUp}`
      : fallbackText
        ? `${outcome.resultText}\n\n${fallbackText}`
        : outcome.resultText;
    const cards = [...outcome.cards, ...(response?.cards ?? [])];
    const toolResults = [outcome.toolResult, ...(response?.toolResults ?? [])];
    const followUpEntityMemoryRefs = response
      ? buildEntityMemoryRefs(response.toolResults ?? [])
      : [];
    const entityMemoryRefs = [
      ...outcome.entityMemoryRefs,
      ...followUpEntityMemoryRefs,
    ];

    await this.saveAssistantMessage({
      conversationId,
      content: responseText,
      channelId,
      channelName,
      userPermissionLevel,
      cards,
      entityMemoryRefs,
      ...(peer &&
        !failed && {
          agentContactCandidates: buildAgentContactCandidates(toolResults),
        }),
    });

    return {
      text: responseText,
      ...(confirmationFollowUp ? { confirmationFollowUp } : {}),
      toolResults,
      cards,
      ...(response?.pendingConfirmations
        ? { pendingConfirmations: response.pendingConfirmations }
        : {}),
      usage: response?.usage ?? {
        promptTokens: 0,
        completionTokens: 0,
        totalTokens: 0,
      },
    };
  }

  private async fetchAgentContext(params: {
    phase?: "confirmation";
    conversationId: string;
    message: string;
    interfaceType: string;
    channelId: string | undefined;
    channelName: string;
    userPermissionLevel: ChatContext["userPermissionLevel"];
  }): Promise<AgentContextItem[] | undefined> {
    if (
      params.interfaceType === guestInterfaceType ||
      !this.deps.agentContextProvider
    )
      return undefined;

    try {
      return await this.deps.agentContextProvider({
        ...(params.phase ? { phase: params.phase } : {}),
        conversationId: params.conversationId,
        message: params.message,
        interfaceType: params.interfaceType,
        channelId: params.channelId,
        channelName: params.channelName,
        userPermissionLevel: params.userPermissionLevel ?? "public",
      });
    } catch (error) {
      // Agent context is optional enrichment. A provider that fails leaves the
      // turn without extra context rather than dropping the user's message.
      this.deps.logger.warn("Agent context provider failed", {
        conversationId: params.conversationId,
        error: getErrorMessage(error),
      });
      return undefined;
    }
  }

  /**
   * The follow-up reply to an action that already ran and succeeded. A reply
   * that fails leaves the turn with the action's own success result instead
   * of reporting the action as failed. The caller can stop this reply, not
   * the recording of the action that already finished.
   */
  private async followUpAfterConfirmedAction(
    params: PostConfirmationFollowUpParams & { toolName: string },
  ): Promise<AgentResponse | undefined> {
    try {
      return await this.generatePostConfirmationFollowUp(params);
    } catch (error) {
      if (params.signal?.aborted) return undefined;
      this.deps.logger.warn("Follow-up reply after confirmed action failed", {
        conversationId: params.conversationId,
        toolName: params.toolName,
        error: getErrorMessage(error),
      });
      return undefined;
    }
  }

  private async generatePostConfirmationFollowUp(
    params: PostConfirmationFollowUpParams,
  ): Promise<AgentResponse | undefined> {
    params.signal?.throwIfAborted();
    if (!this.deps.agentContextProvider) return undefined;

    // The receipt is already shown. This is a handoff, not a new user turn:
    // the next user message gets the ordinary tools and execution context.
    const followUpPrompt = `The approved action succeeded. The user will see this receipt: ${params.resultText}
Do not repeat the receipt. Write just one short question offering concrete options for the guide's immediate next step. Leave all further work for the user's next message.
For a successful save, use the saved item as the starting point. Never ask the user to paste, upload, save or confirm it again. Do not discuss tools or access, or claim that an unattempted action succeeded or failed.`;
    const contextItems = await this.fetchAgentContext({
      phase: "confirmation",
      conversationId: params.conversationId,
      message: followUpPrompt,
      interfaceType: params.interfaceType,
      channelId: params.channelId,
      channelName: params.channelName,
      userPermissionLevel: params.userPermissionLevel,
    });
    params.signal?.throwIfAborted();
    const receipt = contextItems?.find(
      (item) =>
        item.source === "playbook-receipt" && item.id === params.playbookStep,
    );
    if (receipt) return { text: receipt.content, usage: emptyUsage };
    // A memory match is not a request for another turn. Without an explicit
    // handoff, the successful action's receipt is the complete reply.
    const handoff = contextItems?.filter(
      (item) => item.source === "active-playbook",
    );
    if (!handoff?.length) return undefined;

    const storedHistoryMessages =
      await this.deps.conversationService.getMessages(params.conversationId, {
        limit: 50,
      });
    const historyMessages = filterConversationHistoryForPermission(
      storedHistoryMessages,
      params.userPermissionLevel,
    );
    const messages = buildModelMessages(historyMessages, followUpPrompt);
    const agentContextInstructions = buildAgentContextInstructions(handoff);
    const result = await this.deps.getAgent(params.interfaceType).generate({
      messages,
      options: {
        userPermissionLevel: params.userPermissionLevel,
        isAnchor: params.isAnchor,
        conversationId: params.conversationId,
        ...(params.channelId ? { channelId: params.channelId } : {}),
        channelName: params.channelName,
        interfaceType: params.interfaceType,
        ...(agentContextInstructions ? { agentContextInstructions } : {}),
        disableTools: true,
      },
      ...(params.signal ? { abortSignal: params.signal } : {}),
    });
    params.signal?.throwIfAborted();

    const { toolResults, pendingConfirmations, cards } = extractToolResults(
      result.steps,
      result.text,
      this.deps.entityLinks,
    );
    return {
      text:
        pendingConfirmations.length > 0
          ? composeConfirmationReply(result.text, pendingConfirmations)
          : result.text,
      toolResults,
      ...(cards.length > 0 ? { cards } : {}),
      ...(pendingConfirmations.length > 0 ? { pendingConfirmations } : {}),
      usage: toTokenUsage(result.usage),
    };
  }

  /** A reply in the brain's own voice, attributed to its assistant actor. */
  private async saveAssistantMessage({
    conversationId,
    content,
    channelId,
    channelName,
    ...metadata
  }: AssistantMessage): Promise<void> {
    await this.deps.conversationService.addMessage({
      conversationId,
      role: "assistant",
      content,
      ...(await this.memberMessageMetadata({
        actor: this.getAssistantActor(),
        source: this.buildAssistantSource(channelId, channelName),
        ...metadata,
      })),
    });
  }

  /** A reply to a visitor: no actor, no source, public sources only. */
  private async saveGuestReply(
    conversationId: string,
    content: string,
    metadata: GuestMessageMetadataParams,
  ): Promise<void> {
    await this.deps.conversationService.addMessage({
      conversationId,
      role: "assistant",
      content,
      ...guestMessageMetadata(metadata),
    });
  }

  private async memberMessageMetadata({
    actorAlreadyEnriched = false,
    ...params
  }: MemberMessageMetadataParams): Promise<
    { metadata: Record<string, unknown> } | Record<string, never>
  > {
    return withMessageMetadata(
      await buildMessageMetadata({
        ...params,
        ...(!actorAlreadyEnriched && this.deps.canonicalIdentityResolver
          ? { canonicalIdentityResolver: this.deps.canonicalIdentityResolver }
          : {}),
      }),
    );
  }

  private async enrichActor(
    actor: ConversationMessageActor | null,
  ): Promise<ConversationMessageActor | null> {
    if (!actor || !this.deps.canonicalIdentityResolver) return actor;
    return this.deps.canonicalIdentityResolver.enrichActor(actor);
  }

  private getAssistantActor(): ConversationMessageActor {
    return buildAssistantActor({
      character: this.deps.identityService.getCharacter(),
      ...(this.deps.assistantAgentId
        ? { agentId: this.deps.assistantAgentId }
        : {}),
    });
  }

  private buildAssistantSource(
    channelId: string | undefined,
    channelName: string,
  ): ConversationMessageSource {
    return {
      ...(channelId ? { channelId } : {}),
      channelName,
    };
  }
}
