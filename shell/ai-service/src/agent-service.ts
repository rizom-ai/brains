import { type Logger } from "@brains/utils/logger";
import { isRecord } from "@brains/utils/is-record";
import { guestInterfaceType, isPeerMessageTool } from "@brains/contracts/chat";
import { toApprovalCardInput } from "./confirmed-action";
import { consultationInterfaceType } from "@brains/contracts";
import { coerceConversationMetadata } from "@brains/conversation-service";
import {
  assertGuestPermission,
  isGuestToolAllowed,
  requireGuestExecutionPolicy,
} from "./guest-execution";
import { aiProviderDeclinedMessage } from "./errors";
import type { AgentConversationStore } from "./turn-message-recorder";
import { parseConfirmationResponse } from "@brains/utils/confirmation-response";
import type { IMCPService, Tool } from "@brains/mcp-service";
import type {
  AnchorProfile,
  IBrainCharacterService,
  IAnchorProfileService,
} from "@brains/identity-service";
import type {
  AgentConfig,
  AgentTurnResponse,
  BrainAgent,
  ChatContext,
  IAgentService,
} from "./agent-types";
import {
  agentMachine,
  emptyUsage,
  type ProcessMessageInput,
  type ExecuteActionInput,
} from "./agent-machine";
import { turnLevels } from "./shared-place";
import { createActor, fromPromise, waitFor } from "xstate";
import { ConversationActorRegistry } from "./conversation-actor-registry";
import {
  ConfirmationCoordinator,
  askedFor,
  canConfirmPendingAction,
} from "./confirmation-coordinator";
import { TurnProcessor } from "./turn-processor";
import { agentTurnCompletedChannel } from "./turn-events";
import { ActiveTurnSupervisor } from "./active-turn-supervisor";
import {
  buildAgentInstructions,
  type AgentInstructionSources,
} from "./brain-instructions";
import type { UserPermissionLevel } from "@brains/templates";

/**
 * Default step limit if not specified
 */
const DEFAULT_STEP_LIMIT = 10;
const DEFAULT_CONVERSATION_ACTOR_IDLE_TTL_MS = 30 * 60 * 1000;

function combineAbortSignals(
  first: AbortSignal,
  second: AbortSignal | undefined,
): AbortSignal {
  return second ? AbortSignal.any([first, second]) : first;
}

/**
 * Agent Service - Orchestrates AI-powered conversations with tool access
 *
 * Uses an xstate state machine to model conversation flow:
 * idle → processing → (awaitingConfirmation → executing →) idle
 *
 * Each conversation gets its own machine actor for independent state tracking.
 */
type ConversationActor = ReturnType<typeof createActor<typeof agentMachine>>;

/** The owner's email stays out of what a visitor's agent can repeat. */
function publicProfile(profile: AnchorProfile): AnchorProfile {
  const { email: _email, ...rest } = profile;
  return rest;
}

export class AgentService implements IAgentService {
  /** Guest turns search the index, so they wait until it is ready. */
  get guestReady(): boolean {
    return !this.indexReadiness || this.indexReadiness.isIndexReady();
  }

  private mcpService: IMCPService;
  private identityService: IBrainCharacterService;
  private profileService: IAnchorProfileService;
  private logger: Logger;
  private stepLimit: number;
  private agentFactory: AgentConfig["agentFactory"];
  private readonly entityLinks: AgentConfig["entityLinks"];
  private agentInstructions: AgentConfig["agentInstructions"];
  private indexReadiness: AgentConfig["indexReadiness"];
  private readonly turnEvents: AgentConfig["turnEvents"];
  private readonly conversationService: AgentConversationStore;

  private readonly activeTurns = new ActiveTurnSupervisor();
  private shutdownPromise: Promise<void> | null = null;

  // Provided machine with injected actors (created once, reused per conversation)
  private providedMachine = agentMachine.provide({
    actors: {
      processMessage: fromPromise<AgentTurnResponse, ProcessMessageInput>(
        async ({ input, signal }) =>
          this.runTurn(
            (turnSignal) => this.turns.processMessage(input, turnSignal),
            combineAbortSignals(signal, input.signal),
            "Agent turn failed",
            {
              conversationId: input.conversationId,
              interfaceType: input.interfaceType,
              messageId: input.source?.messageId,
            },
          ),
      ),
      executeConfirmedAction: fromPromise<
        AgentTurnResponse,
        ExecuteActionInput
      >(async ({ input, signal }) =>
        this.runTurn(
          (turnSignal) => this.turns.executeConfirmedAction(input, turnSignal),
          combineAbortSignals(signal, input.signal),
          "Approved action failed",
          {
            conversationId: input.conversationId,
            interfaceType: input.interfaceType,
            approvalId: input.pendingConfirmation.id,
            toolName: input.pendingConfirmation.toolName,
          },
        ),
      ),
    },
  });

  // Per-conversation machine actors plus the serialized operation chains
  // that keep service callers from resolving against another turn's
  // machine state.
  private conversationActors: ConversationActorRegistry<ConversationActor>;
  private confirmations: ConfirmationCoordinator;
  private turns: TurnProcessor;

  // Lazy-initialized agent
  private agent: BrainAgent | null = null;
  private guestAgent: BrainAgent | null = null;

  public static createFresh(
    mcpService: IMCPService,
    conversationService: AgentConversationStore,
    identityService: IBrainCharacterService,
    profileService: IAnchorProfileService,
    logger: Logger,
    config: AgentConfig,
  ): AgentService {
    return new AgentService(
      mcpService,
      conversationService,
      identityService,
      profileService,
      logger,
      config,
    );
  }

  /**
   * Private constructor to enforce factory methods
   */
  private constructor(
    mcpService: IMCPService,
    conversationService: AgentConversationStore,
    identityService: IBrainCharacterService,
    profileService: IAnchorProfileService,
    logger: Logger,
    config: AgentConfig,
  ) {
    this.mcpService = mcpService;
    this.conversationService = conversationService;
    this.identityService = identityService;
    this.profileService = profileService;
    this.logger = logger.child("AgentService");
    this.stepLimit = config.stepLimit ?? DEFAULT_STEP_LIMIT;
    this.agentFactory = config.agentFactory;
    this.entityLinks = config.entityLinks;
    this.agentInstructions = config.agentInstructions;
    this.indexReadiness = config.indexReadiness;
    this.turnEvents = config.turnEvents;
    this.turns = new TurnProcessor({
      logger: this.logger,
      conversationService,
      mcpService,
      identityService,
      getAgent: (interfaceType): BrainAgent => this.getAgent(interfaceType),
      assistantAgentId: config.assistantAgentId,
      canonicalIdentityResolver: config.canonicalIdentityResolver,
      memberGroupIds: config.memberGroupIds,
      agentContextProvider: config.agentContextProvider,
      replyDraftCheck: config.replyDraftCheck,
      uploadAttachmentResolver: config.uploadAttachmentResolver,
      guestAnswerSources: config.guestAnswerSources,
      guestAskedBefore: config.guestAskedBefore,
      entityLinks: config.entityLinks,
      entityReadForm: config.entityReadForm,
      embeddingUsage: config.embeddingUsage,
      generationUsage: config.generationUsage,
    });
    const idleTtlMs =
      config.conversationActorIdleTtlMs ??
      DEFAULT_CONVERSATION_ACTOR_IDLE_TTL_MS;
    this.conversationActors = new ConversationActorRegistry<ConversationActor>({
      createActor: (): ConversationActor => {
        const actor = createActor(this.providedMachine);
        actor.start();
        return actor;
      },
      isEvictable: (actor): boolean => actor.getSnapshot().matches("idle"),
      onRetained: (conversationId, actor): void => {
        if (!actor.getSnapshot().matches("awaitingConfirmation")) return;
        // The registry drains queued writes at shutdown and re-arms eviction
        // after each operation. Never drop an unanswered card at eviction.
        void this.conversationActors
          .enqueue(conversationId, () => this.confirmations.expire(actor))
          .catch((error: unknown) => {
            this.logger.error("Failed to record approval expiration", {
              conversationId,
              error,
            });
          });
      },
      idleTtlMs: (actor): number => {
        if (!actor.getSnapshot().matches("awaitingConfirmation"))
          return idleTtlMs;
        const remaining = this.confirmations.remainingLifetime(actor);
        // Zero disables the timer. An approval that fell due during a turn
        // needs cleanup on the next tick, even if idle eviction is disabled.
        return Number.isFinite(remaining) ? Math.max(1, remaining) : 0;
      },
    });
    this.confirmations = new ConfirmationCoordinator(
      this.conversationActors,
      (conversationId, response, context, groupRecordsOf) =>
        this.turns.persistCancelledAction(
          conversationId,
          response,
          context,
          groupRecordsOf,
        ),
      config.pendingApprovalTtlMs,
    );
  }

  /**
   * Run a turn's work and log why it failed. The asker is told only that it
   * did, so this is the one place the error itself is kept. Work its caller
   * stopped has not failed.
   */
  private async runTurn(
    work: (signal: AbortSignal) => Promise<AgentTurnResponse>,
    signal: AbortSignal,
    failure: string,
    turn: Record<string, unknown>,
  ): Promise<AgentTurnResponse> {
    try {
      return await this.activeTurns.run(work, signal);
    } catch (error) {
      if (!signal.aborted) this.logger.error(failure, { ...turn, error });
      throw error;
    }
  }

  /**
   * The live per-conversation actor registry.
   *
   * Read-only in practice: callers observe actor lifetime and machine state
   * through `peek` and `size`. Exposed so lifecycle assertions and diagnostics
   * do not have to reach through the private field with `Reflect.get`, which
   * turns a rename into a runtime failure instead of a compile error.
   */
  public getConversationActors(): ConversationActorRegistry<ConversationActor> {
    return this.conversationActors;
  }

  /**
   * Get or create the BrainAgent instance
   * Lazy initialization allows tools to be registered after service creation
   */
  private getAgent(interfaceType: string): BrainAgent {
    // A visitor talks to the same agent as a public user, limited to the
    // reviewed public read tools.
    const guestTools = (): Tool[] =>
      this.mcpService
        .listAgentToolsForPermissionLevel("public")
        .map(({ tool }) => tool)
        .filter(isGuestToolAllowed);
    const guest = interfaceType === guestInterfaceType;
    const agent =
      (guest ? this.guestAgent : this.agent) ??
      this.agentFactory({
        ...this.instructionSources(guest),
        ...(this.entityLinks && { entityLinks: this.entityLinks }),
        tools: guest
          ? guestTools()
          : this.mcpService
              .listAgentToolsForPermissionLevel("admin")
              .map((t) => t.tool),
        stepLimit: this.stepLimit,
        getToolsForPermission: guest
          ? guestTools
          : (level, actorLevel): Tool[] =>
              this.mcpService
                .listAgentToolsForPermissionLevel(level, actorLevel)
                .map((t) => t.tool),
      });
    if (guest) this.guestAgent = agent;
    else this.agent = agent;
    return agent;
  }

  /** What the agent's instructions are built from; guests see no email. */
  private instructionSources(guest: boolean): AgentInstructionSources {
    const profile = this.profileService.getProfile();
    return {
      identity: this.identityService.getCharacter(),
      profile: guest ? publicProfile(profile) : profile,
      pluginInstructions: this.mcpService.getInstructions(),
      ...(this.agentInstructions && {
        agentInstructions: this.agentInstructions,
      }),
    };
  }

  /**
   * The instructions a non-guest turn at this permission level sends the
   * model, before any retrieved conversation memory. Builds no agent, so a
   * report can measure the prompt without changing what the agent does.
   */
  public instructionsFor(
    userPermissionLevel: UserPermissionLevel,
    { isAnchor }: { isAnchor: boolean },
  ): string {
    return buildAgentInstructions(this.instructionSources(false), {
      userPermissionLevel,
      isAnchor,
    });
  }

  /**
   * Invalidate the cached agent
   * Call this when tools are registered/unregistered
   */
  public invalidateAgent(): void {
    this.agent = null;
    this.guestAgent = null;
    this.logger.debug("Agent invalidated, will be recreated on next chat");
  }

  /**
   * Send a message to the agent and get a response
   */
  public async chat(
    message: string,
    conversationId: string,
    context?: ChatContext,
    signal?: AbortSignal,
  ): Promise<AgentTurnResponse> {
    signal?.throwIfAborted();
    if (this.indexReadiness && !this.indexReadiness.isIndexReady()) {
      const text =
        "I'm still getting the knowledge base ready. Please try again in a moment.";
      // A peer must not present this notice as a completed answer or rewrite,
      // and Studio would clear the question, which was never saved.
      const failed =
        context?.interfaceType === "a2a" ||
        context?.interfaceType === "web-chat";
      return {
        text,
        ...(failed && { error: text }),
        usage: emptyUsage,
      };
    }

    const { userPermissionLevel, sharedPlace, groupReads } =
      turnLevels(context);
    const interfaceType = context?.interfaceType ?? "agent";
    const channelId = context?.channelId;
    const channelName = context?.channelName ?? channelId ?? conversationId;
    const guest = interfaceType === guestInterfaceType;
    assertGuestPermission({
      interfaceType,
      userPermissionLevel,
      isAnchor: context?.isAnchor ?? false,
    });
    if (
      guest &&
      (context?.actor || context?.source || context?.attachments?.length)
    ) {
      throw new Error("Guest execution denied");
    }
    const guestExecution = requireGuestExecutionPolicy({
      interfaceType,
      guestExecution: context?.guestExecution,
    });
    if (guestExecution) {
      if (
        !message.trim() ||
        message.length > guestExecution.limits.messageCharacters
      )
        throw new Error("Guest input limit exceeded");
      const deadline = AbortSignal.timeout(
        guestExecution.limits.requestTimeoutSeconds * 1000,
      );
      signal = signal ? AbortSignal.any([signal, deadline]) : deadline;
    }
    const conversation =
      await this.conversationService.getConversation(conversationId);
    if (
      (guest &&
        (conversation?.interfaceType !== guestInterfaceType ||
          conversation.personId)) ||
      (!guest && conversation?.interfaceType === guestInterfaceType)
    ) {
      throw new Error("Guest conversation unavailable");
    }

    // A consultation is a pre-created, person-owned approval channel. It
    // cannot be opened as an ordinary chat or borrowed from another caller.
    if (
      interfaceType === consultationInterfaceType ||
      conversation?.interfaceType === consultationInterfaceType
    ) {
      if (
        interfaceType !== consultationInterfaceType ||
        conversation?.interfaceType !== interfaceType ||
        !conversation.personId ||
        context?.actor?.identity.kind !== "user" ||
        coerceConversationMetadata(conversation.metadata)["reviewerId"] !==
          context.actor.identity.userId ||
        channelId !== conversationId ||
        conversation.channelId !== channelId
      )
        throw new Error("Consultation unavailable");
    }

    if (!guest)
      this.logger.debug("Processing chat message", {
        conversationId,
        messageLength: message.length,
        userPermissionLevel,
      });

    const response = await this.conversationActors.enqueue(
      conversationId,
      async (operationSignal) => {
        operationSignal.throwIfAborted();
        const actor = this.conversationActors.acquire(conversationId);
        await this.confirmations.expire(actor, context ?? {});
        operationSignal.throwIfAborted();
        const expired = this.confirmations.expiredReply(actor);
        if (expired && parseConfirmationResponse(message)) return expired;
        const currentSnapshot = actor.getSnapshot();

        if (currentSnapshot.matches("awaitingConfirmation")) {
          if (guest) throw new Error("Guest execution denied");
          // Only a decision naming this exact approval may complete a site
          // consultation. Never interpret chat text (including “yes”) as consent.
          if (interfaceType === consultationInterfaceType)
            return {
              text: "Use the review to decide.",
              approvalState: "waiting" as const,
              usage: emptyUsage,
            };
          const confirmationContext = {
            interfaceType,
            interfaceId: context?.interfaceId,
            channelId,
            channelName,
            userPermissionLevel,
            sharedPlace,
            groupReads,
            isAnchor: context?.isAnchor ?? false,
            actor: context?.actor ?? null,
            source: context?.source ?? null,
          };
          const pendingConfirmations =
            currentSnapshot.context.pendingConfirmations;
          const parsedConfirmation = parseConfirmationResponse(message);
          const authorizedConfirmations = pendingConfirmations.filter(
            (confirmation) =>
              canConfirmPendingAction(confirmation, confirmationContext),
          );

          // A message that decides nothing puts aside only what its own writer
          // asked for, and only when that leaves nothing waiting: the turn
          // starts once every approval is gone. Anyone else is told what waits,
          // and nobody receives the preview of a message they cannot release.
          const putsAside =
            authorizedConfirmations.length === pendingConfirmations.length &&
            authorizedConfirmations.every((confirmation) =>
              askedFor(confirmation, confirmationContext.actor),
            );
          if (
            authorizedConfirmations.length === 0 ||
            (!parsedConfirmation && !putsAside)
          ) {
            return {
              text: parsedConfirmation
                ? "You are not authorized to confirm this pending action."
                : "A pending action is awaiting confirmation. Please try again once it has been resolved.",
              approvalState: "waiting" as const,
              pendingConfirmations: pendingConfirmations.filter(
                (item) =>
                  authorizedConfirmations.includes(item) ||
                  !isPeerMessageTool(item.toolName),
              ),
              usage: emptyUsage,
            };
          }

          if (parsedConfirmation) {
            const [confirmation] = authorizedConfirmations;
            if (authorizedConfirmations.length !== 1 || !confirmation) {
              return {
                text: "Multiple approvals are pending; include one approval id with yes or no/cancel.",
                pendingConfirmations: authorizedConfirmations,
                usage: emptyUsage,
              };
            }

            if (
              parsedConfirmation.confirmed &&
              isPeerMessageTool(confirmation.toolName)
            ) {
              return {
                text: "Nothing sent. Review the recipient and message, then approve that specific request.",
                pendingConfirmations,
                usage: emptyUsage,
              };
            }
            return this.confirmations.resolve(
              conversationId,
              actor,
              confirmation,
              parsedConfirmation.confirmed,
              confirmationContext,
              operationSignal,
            );
          }

          for (const confirmation of authorizedConfirmations) {
            await this.confirmations.resolve(
              conversationId,
              actor,
              confirmation,
              false,
              confirmationContext,
              operationSignal,
            );
          }
        }

        actor.send({
          type: "RECEIVE_MESSAGE",
          message,
          conversationId,
          interfaceType,
          interfaceId: context?.interfaceId,
          channelId,
          channelName,
          userPermissionLevel,
          sharedPlace,
          groupReads,
          isAnchor: context?.isAnchor ?? false,
          actor: context?.actor ?? null,
          source: context?.source ?? null,
          attachments: context?.attachments ?? [],
          ...(guestExecution ? { guestExecution } : {}),
          ...(guestExecution && context?.guestScreening
            ? { guestScreening: context.guestScreening }
            : {}),
          signal: operationSignal,
        });

        const snapshot = await waitFor(
          actor,
          (s) => s.matches("idle") || s.matches("awaitingConfirmation"),
        );
        operationSignal.throwIfAborted();
        if (guestExecution && snapshot.context.error) {
          // The visitor is told only that the answer failed, or that the
          // provider declined it and they can rephrase; the owner's log keeps
          // the reason.
          if (!snapshot.context.providerDeclined)
            throw new Error("Guest execution unavailable");
          return {
            text: aiProviderDeclinedMessage,
            error: aiProviderDeclinedMessage,
            usage: emptyUsage,
          };
        }
        if (guestExecution && !snapshot.context.response?.text.trim())
          this.logger.warn("Guest turn produced no answer", { conversationId });

        return (
          snapshot.context.response ?? {
            text: "No response generated.",
            usage: emptyUsage,
          }
        );
      },
      signal,
    );
    return this.announceTurn(conversationId, response, interfaceType);
  }

  /**
   * Confirm or cancel a pending approval-gated action
   */
  public async confirmPendingAction(
    conversationId: string,
    confirmed: boolean,
    approvalId: string,
    context: ChatContext,
    signal?: AbortSignal,
  ): Promise<AgentTurnResponse> {
    signal?.throwIfAborted();
    if (isRecord(context) && context["interfaceType"] === guestInterfaceType)
      throw new Error("Guest execution denied");
    const stored =
      await this.conversationService.getConversation(conversationId);
    if (stored?.interfaceType === guestInterfaceType)
      throw new Error("Guest execution denied");
    if (
      isRecord(context) &&
      context["interfaceType"] === consultationInterfaceType &&
      stored?.interfaceType !== consultationInterfaceType
    )
      throw new Error("Consultation unavailable");
    // Route through the serialized queue so confirmations cannot race an
    // in-flight chat() operation on the same conversation actor.
    const response = await this.conversationActors.enqueue(
      conversationId,
      (operationSignal) =>
        this.confirmations.run(
          conversationId,
          confirmed,
          approvalId,
          context,
          operationSignal,
        ),
      signal,
    );
    return this.announceTurn(conversationId, response, stored?.interfaceType);
  }

  /** Tell in-process observers what a finished turn did, then hand it back. */
  private async announceTurn(
    conversationId: string,
    response: AgentTurnResponse,
    interfaceType: string | undefined,
  ): Promise<AgentTurnResponse> {
    if (interfaceType !== consultationInterfaceType)
      await this.turnEvents?.emit(agentTurnCompletedChannel, {
        conversationId,
        toolResults: response.toolResults ?? [],
      });
    // Some transports serialize this response directly. Leave replay credentials
    // only on the machine's pending action, never on its public copy.
    if (
      !response.pendingConfirmations?.some(({ toolName }) =>
        isPeerMessageTool(toolName),
      )
    )
      return response;
    return {
      ...response,
      pendingConfirmations: response.pendingConfirmations.map((item) =>
        isPeerMessageTool(item.toolName)
          ? { ...item, args: toApprovalCardInput(item.args) ?? {} }
          : item,
      ),
    };
  }

  public shutdown(): Promise<void> {
    this.shutdownPromise ??= this.shutdownActiveTurns();
    return this.shutdownPromise;
  }

  private async shutdownActiveTurns(): Promise<void> {
    const reason = new Error("Agent service has been shut down");
    const results = await Promise.allSettled([
      this.conversationActors.close(reason),
      this.activeTurns.close(),
    ]);
    const failure = results.find(
      (result): result is PromiseRejectedResult => result.status === "rejected",
    );
    if (failure) throw failure.reason;
  }
}
