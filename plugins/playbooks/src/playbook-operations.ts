import type {
  PlaybookProgress,
  AgentActionRequest,
  AgentContextItem,
  AgentResponse,
  ActionsCard,
} from "@brains/contracts";
import { z } from "@brains/sdk/services";
import type { Logger } from "@brains/utils/logger";
import {
  assertValidPlaybookBody,
  type PlaybookState,
  type PlaybookTransition,
} from "./entity";
import {
  getBlockedTransitions,
  getState,
  getValidTransitions,
  playbookStepKey,
} from "./lib/run-machine";
import { runProgress } from "./lib/progress";
import type { ReviewComparisonReader } from "./lib/review-comparison";
import { renderAgentContextItem, stateForAgent } from "./lib/render";
import { LifecycleStarterRegistry } from "./lib/lifecycle-starters";
import {
  playbookStatusResponseSchema,
  type PlaybookRunSummary,
  type PlaybookStatusResponse,
  type PlaybookSummary,
} from "./lib/status";
import {
  RunEngine,
  appendUnique,
  errorMessage,
  type GoalCheck,
} from "./lib/run-engine";
import type { ParsedPlaybook } from "./parsed-playbook";
import type { PlaybooksConfig } from "./playbooks-config";
import type { PlaybookRun, PlaybookRunStore } from "./run-store";

export const playbookManageInputSchema: z.ZodDiscriminatedUnion<
  [
    z.ZodObject<
      {
        action: z.ZodLiteral<"status">;
        runId: z.ZodOptional<z.ZodString>;
        playbookId: z.ZodOptional<z.ZodString>;
        lifecycle: z.ZodOptional<z.ZodString>;
      },
      z.core.$strip
    >,
    z.ZodObject<
      {
        action: z.ZodLiteral<"start">;
        playbookId: z.ZodString;
        repeatAfter: z.ZodOptional<z.ZodString>;
        lifecycle: z.ZodOptional<z.ZodString>;
      },
      z.core.$strip
    >,
    z.ZodObject<
      {
        action: z.ZodLiteral<"send-event">;
        runId: z.ZodOptional<z.ZodString>;
        event: z.ZodString;
        fromState: z.ZodOptional<z.ZodString>;
        context: z.ZodOptional<z.ZodRecord<z.ZodString, z.ZodUnknown>>;
      },
      z.core.$strip
    >,
  ],
  "action"
> = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("status"),
    runId: z.string().min(1).optional(),
    playbookId: z.string().min(1).optional(),
    lifecycle: z.string().min(1).optional(),
  }),
  z.object({
    action: z.literal("start"),
    playbookId: z.string().min(1),
    repeatAfter: z.string().min(1).optional(),
    lifecycle: z.string().min(1).optional(),
  }),
  z.object({
    action: z.literal("send-event"),
    runId: z.string().min(1).optional(),
    event: z.string().min(1),
    fromState: z.string().min(1).optional(),
    context: z.record(z.string(), z.unknown()).optional(),
  }),
]);

/** A playbook_manage call's outcome, as the class's handlers answered it. */
export type ManageResult =
  | { success: true; data: PlaybookStatusResponse }
  | { success: false; error: string; code?: "invalid_input" };

/** What the operations read playbooks with, and where they keep runs. */
interface PlaybookOperationsDeps {
  readonly config: PlaybooksConfig;
  readonly reviews: ReviewComparisonReader;
  readonly store: PlaybookRunStore;
  readonly goalCheck: GoalCheck;
  readonly logger: Logger;
  /** One playbook, read at every visibility, as the runner reads its definition. */
  readonly readPlaybook: (
    playbookId: string,
  ) => Promise<ParsedPlaybook | undefined>;
  /** The public playbooks, as the class listed them. */
  readonly listPlaybooks: () => Promise<ParsedPlaybook[]>;
}

/**
 * Playbook runs: starting, resuming and advancing them, their status, the
 * agent's context and actions, the evidence that moves them on, and the
 * lifecycle starters that offer them. One per package, built once its
 * runtime is reached.
 */
export class PlaybookOperations {
  private readonly config: PlaybooksConfig;
  private readonly store: PlaybookRunStore;
  private readonly readPlaybook: PlaybookOperationsDeps["readPlaybook"];
  private readonly readPlaybooks: PlaybookOperationsDeps["listPlaybooks"];
  readonly goalCheck: GoalCheck;
  readonly runs: RunEngine;
  readonly lifecycleStarters: LifecycleStarterRegistry;
  private readonly reviews: ReviewComparisonReader;
  private readonly runLocks = new Map<string, Promise<void>>();

  constructor(deps: PlaybookOperationsDeps) {
    this.config = deps.config;
    this.reviews = deps.reviews;
    this.store = deps.store;
    this.goalCheck = deps.goalCheck;
    this.readPlaybook = deps.readPlaybook;
    this.readPlaybooks = deps.listPlaybooks;
    this.runs = new RunEngine({
      store: deps.store,
      reviews: deps.reviews,
      goalCheck: deps.goalCheck,
      getPlaybook: (playbookId): Promise<ParsedPlaybook | undefined> =>
        this.getPlaybook(playbookId),
      withRunLock: <T>(
        runId: string,
        operation: () => Promise<T>,
      ): Promise<T> => this.withRunLock(runId, operation),
    });
    this.lifecycleStarters = new LifecycleStarterRegistry({
      logger: deps.logger,
      configuredLifecycle: deps.config.lifecycle,
      triggers: deps.config.triggers,
      findRunByLifecycle: (lifecycle): Promise<PlaybookRun | undefined> =>
        deps.store.findByLifecycle(lifecycle),
      getPlaybook: (playbookId): Promise<ParsedPlaybook | undefined> =>
        this.getPlaybook(playbookId),
      listPlaybooks: (): Promise<ParsedPlaybook[]> => this.listPlaybooks(),
    });
  }

  /** A parsed playbook_manage call, as the class's tool handler ran it. */
  async manage(
    input: z.output<typeof playbookManageInputSchema>,
    conversationId: string | undefined,
  ): Promise<ManageResult> {
    if (input.action === "status") {
      return this.handleStatus(input, conversationId);
    }
    if (input.action === "start") {
      return this.handleStart(input, conversationId);
    }
    return this.handleSendEvent(input, conversationId);
  }

  async progress(conversationId: string): Promise<PlaybookProgress | null> {
    const runs = (await this.store.list()).filter(
      (run) => run.conversationId === conversationId,
    );
    const active = runs.filter((run) => run.status === "active");
    if (active.length > 1) return null;
    const run = active[0] ?? latestRun(runs);
    if (!run || (run.status !== "active" && run.status !== "completed"))
      return null;
    const book = await this.getPlaybook(run.playbookId);
    if (book?.version !== run.playbookVersion) return null;
    return runProgress(run, book.body, book.entity.metadata.title);
  }

  /** Active guidance takes precedence over the last completed review. */
  async agentContext(
    conversationId: string,
    phase?: "confirmation",
    includeReview = false,
  ): Promise<AgentContextItem[]> {
    const item = await this.buildAgentContextItem(
      conversationId,
      phase,
      includeReview,
    );
    return item ? [item] : [];
  }

  /** An operator's action on a conversation's run, when it is an admin's. */
  async agentAction(
    request: AgentActionRequest,
  ): Promise<AgentResponse | null> {
    return (await this.handleAgentAction(request)) ?? null;
  }

  private async handleStatus(
    input: {
      runId?: string | undefined;
      playbookId?: string | undefined;
      lifecycle?: string | undefined;
    },
    conversationId: string | undefined,
  ): Promise<ManageResult> {
    try {
      const data = await this.getStatus({
        ...input,
        conversationId,
      });
      const run = data.activeRun;
      const id = run?.playbookId ?? data.playbook?.id;
      const review = id && this.reviews.definitions.get(id);
      if (review) {
        if (run?.status === "completed") {
          data.guidance =
            "If asked only whether the review is complete, say yes and name the review. Stop there. If asked to finish it or advise on outstanding work, answer from live records without starting another review. Give technical details only on explicit request.";
        } else if (run?.status === "active") {
          data.guidance = `For a recap, use only the conversation to say where you left off and what remains undecided, respecting anything set aside. No step titles. Stop there; don't look up more records. If asked whether it's finished, suggested progress reply: “${review.progressExample}” If this fits, use it on its own in the person's language. Otherwise name only the concrete next action still needed and why. Do not recite the completion criteria or continue the review unless asked. If asked to finish or resume, refresh ${review.listTool} now and use currentState to deliver the recommendation. This status precedes your answer: don't report it as the result. Outstanding work doesn't keep a review open.`;
        } else if (!run && conversationId && !input.runId && !input.lifecycle) {
          data.guidance =
            "There is no record of this review in this conversation. If asked about progress, say just that. The definition and its starting point do not mean a review is underway.";
        }
      }
      return { success: true, data };
    } catch (error) {
      return { success: false, error: errorMessage(error) };
    }
  }

  private async handleStart(
    input: Extract<
      z.output<typeof playbookManageInputSchema>,
      { action: "start" }
    >,
    conversationId: string | undefined,
  ): Promise<ManageResult> {
    // Serialize rather than sharing a pending result: a repeat and a plain
    // start for the same conversation carry different intent.
    const lockKey = JSON.stringify(["start", conversationId, input.playbookId]);
    return this.withRunLock(lockKey, async (): Promise<ManageResult> => {
      const playbook = await this.requirePlaybook(input.playbookId);
      assertValidPlaybookBody(playbook.body);
      const lifecycle = playbook.entity.metadata.lifecycle ?? input.lifecycle;
      const prior = conversationId
        ? preferActiveRun(
            await this.store.list(),
            (run) =>
              run.conversationId === conversationId &&
              run.playbookId === input.playbookId,
          )
        : await this.store.findActiveByPlaybook(input.playbookId);
      const completed =
        conversationId &&
        this.reviews.definitions.has(input.playbookId) &&
        prior?.status === "completed"
          ? prior
          : undefined;
      if (input.repeatAfter && input.repeatAfter !== completed?.id) {
        return {
          success: false,
          code: "invalid_input",
          error:
            "Nothing started. Check status for this review, then copy the latest completed activeRun.id exactly as repeatAfter if a fresh review was requested.",
        };
      }
      if (completed && !input.repeatAfter) {
        // No currentState: its closing prompt would stop the tool loop and
        // replay the old ending instead of answering the new question.
        return {
          success: true,
          data: {
            completedReview: summarizeRun(completed),
            guidance:
              "No new review was started. For “again”, “another” or a fresh review, call start now with repeatAfter set to completedReview.id, then read the live records and answer in chat. To finish the existing review or answer a follow-up, use the record tools directly without repeatAfter.",
          },
        };
      }
      const existing =
        prior?.status === "active" || prior?.status === "offered"
          ? prior
          : undefined;
      const run = existing
        ? await this.withRunLock(existing.id, async () => {
            const current =
              (await this.store.findById(existing.id)) ?? existing;
            if (current.status !== "offered") return current;
            return this.store.upsert({
              ...current,
              status: "active",
              ...(conversationId ? { conversationId } : {}),
              ...(current.startedAt
                ? {}
                : { startedAt: new Date().toISOString() }),
            });
          })
        : await this.runs.createStartedRun({
            playbookId: input.playbookId,
            playbookVersion: playbook.version,
            body: playbook.body,
            lifecycle,
            conversationId,
          });
      // Other runs are this conversation's own, as status reports them.
      const data = await this.getStatus({ runId: run.id, conversationId });
      if (this.reviews.definitions.has(run.playbookId)) {
        data.guidance =
          "Answer in chat, not with an event. Never send an event to record a read or a recommendation. If asked for only a count, list or fact, give just that and wait. For a recommendation, name the item and distinguish your advice from any decision already made.";
      }
      if (completed) {
        const comparison = await this.reviews.compare(completed);
        if (comparison) {
          data.sinceLastReview = comparison;
          data.guidance = this.reviews.guidance(comparison);
        }
      }
      return { success: true, data };
    });
  }

  private async handleSendEvent(
    input: {
      runId?: string | undefined;
      event: string;
      fromState?: string | undefined;
      context?: Record<string, unknown> | undefined;
    },
    conversationId: string | undefined,
  ): Promise<ManageResult> {
    const run = await this.resolveScopedRunResponse({
      runId: input.runId,
      conversationId,
    });
    if (!run.success) return run;
    if (
      input.event === "EXIT_PLAYBOOK" &&
      (!conversationId || run.data.conversationId !== conversationId)
    )
      return {
        success: false,
        error: "Exit only works in the playbook's conversation.",
      };
    const result = await this.sendEventForRun(run.data.id, input.event, {
      context: input.context,
      fromState: input.fromState,
    });
    return result.success
      ? { success: true, data: result.data }
      : { success: false, error: result.error };
  }

  /**
   * Serialize the whole read -> transition -> write cycle per run. The run
   * store only serializes individual writes; without this, the evidence
   * auto-advance path and operator-sent events can interleave their reads and
   * silently overwrite each other's state change.
   */
  private async withRunLock<T>(
    runId: string,
    task: () => Promise<T>,
  ): Promise<T> {
    const previous = this.runLocks.get(runId) ?? Promise.resolve();
    const current = previous.then(task);
    const tail = current.then(
      () => undefined,
      () => undefined,
    );
    this.runLocks.set(runId, tail);
    void tail.then(() => {
      if (this.runLocks.get(runId) === tail) {
        this.runLocks.delete(runId);
      }
    });
    return current;
  }

  private async handleAgentAction(
    request: AgentActionRequest,
  ): Promise<AgentResponse | undefined> {
    if (request.userPermissionLevel !== "admin") return undefined;

    const scopedRun = await this.resolveScopedRunResponse({
      conversationId: request.conversationId,
    });
    if (
      !scopedRun.success ||
      (request.action.runId && request.action.runId !== scopedRun.data.id)
    )
      return undefined;

    const args = {
      action: "send-event",
      runId: scopedRun.data.id,
      event: request.action.event,
      ...(request.action.fromState
        ? { fromState: request.action.fromState }
        : {}),
    };
    const result = await this.sendEventForRun(
      scopedRun.data.id,
      request.action.event,
      { fromState: request.action.fromState },
    );
    if (!result.success) {
      return {
        text: `I couldn't continue the playbook: ${result.error}`,
        toolResults: [{ toolName: "playbook_manage", args }],
        usage: zeroUsage(),
      };
    }

    const state = this.getCurrentRunState(result.data);
    return {
      text:
        result.data.activeRun?.status === "dismissed"
          ? "Playbook closed. Your saved work is unchanged."
          : formatActionResponseText(state),
      ...(result.data.cards ? { cards: result.data.cards } : {}),
      toolResults: [{ toolName: "playbook_manage", args, data: result.data }],
      usage: zeroUsage(),
    };
  }

  private getCurrentRunState(
    status: PlaybookStatusResponse,
  ): PlaybookState | undefined {
    return status.currentState;
  }

  private async sendEventForRun(
    runId: string,
    event: string,
    options: {
      context?: Record<string, unknown> | undefined;
      fromState?: string | undefined;
    } = {},
  ): Promise<
    | { success: true; data: PlaybookStatusResponse }
    | { success: false; error: string }
  > {
    return this.withRunLock(runId, () =>
      this.sendEventForRunLocked(runId, event, options),
    );
  }

  private async sendEventForRunLocked(
    runId: string,
    event: string,
    options: {
      context?: Record<string, unknown> | undefined;
      fromState?: string | undefined;
    },
  ): Promise<
    | { success: true; data: PlaybookStatusResponse }
    | { success: false; error: string }
  > {
    const run = await this.store.findById(runId);
    if (!run) {
      return { success: false, error: `Playbook run not found: ${runId}` };
    }
    if (run.status !== "active")
      return { success: false, error: "This playbook is no longer active." };
    if (options.fromState && options.fromState !== run.currentState) {
      return {
        success: false,
        error: `Stale playbook event '${event}': it was issued from state '${options.fromState}' but the run has advanced to state '${run.currentState}'. Call playbook_manage with action=status and act on the current state.`,
      };
    }
    if (event === "EXIT_PLAYBOOK") {
      const closed = await this.store.upsert({ ...run, status: "dismissed" });
      return {
        success: true,
        data: { activeRun: sanitizeRunForModelOutput(closed) },
      };
    }
    const playbook = await this.requirePlaybook(run.playbookId);
    if (run.playbookVersion !== playbook.version) {
      return {
        success: false,
        error: `Playbook definition changed for '${run.playbookId}'. Run version ${run.playbookVersion} does not match current version ${playbook.version}.`,
      };
    }
    const sourceState = getState(playbook.body, run.currentState);
    const selectedTransition = sourceState?.transitions.find(
      (transition) => transition.event === event,
    );
    const result = await this.runs.transitionRun(run, playbook.body, event);
    if (!result.success) {
      if (result.gateVerdicts) {
        await this.store.upsert({
          ...run,
          gateVerdicts: result.gateVerdicts,
        });
      }
      return { success: false, error: result.error };
    }

    const reachedFinalState = playbook.body.finalStates.includes(
      result.currentState,
    );
    const nextRun = await this.store.upsert({
      ...run,
      currentState: result.currentState,
      completedStates: appendUnique(run.completedStates, run.currentState),
      ...(event === "SKIP"
        ? {
            skippedStates: appendUnique(
              run.skippedStates ?? [],
              run.currentState,
            ),
          }
        : {}),
      gateVerdicts: result.gateVerdicts,
      context: { ...run.context, ...(options.context ?? {}) },
      ...(reachedFinalState
        ? {
            status: "completed" as const,
            completedAt: new Date().toISOString(),
          }
        : {}),
    });
    // Other runs are those of the run's own conversation.
    const data = await this.getStatus({
      runId: nextRun.id,
      conversationId: nextRun.conversationId,
    });
    return {
      success: true,
      data:
        sourceState && selectedTransition?.operatorAction === true
          ? withOperatorActionGuidance(data, sourceState, selectedTransition)
          : data,
    };
  }

  private async listPlaybooks(): Promise<ParsedPlaybook[]> {
    return this.readPlaybooks();
  }

  private async getStatus(input: {
    runId?: string | undefined;
    playbookId?: string | undefined;
    lifecycle?: string | undefined;
    conversationId?: string | undefined;
  }): Promise<PlaybookStatusResponse> {
    const runs = await this.store.list();
    const conversationRuns = input.conversationId
      ? runs.filter((run) => run.conversationId === input.conversationId)
      : [];
    const activeRun = await this.resolveStatusRun(
      input,
      runs,
      conversationRuns,
    );

    if (
      input.conversationId &&
      !activeRun &&
      !input.runId &&
      !input.playbookId &&
      !input.lifecycle
    ) {
      throw new Error(
        `No active or completed playbook run for conversation '${input.conversationId}'.`,
      );
    }

    const playbookId =
      input.playbookId ??
      activeRun?.playbookId ??
      (input.lifecycle
        ? this.config.lifecycle[input.lifecycle]?.playbookId
        : undefined);
    const parsedPlaybook = playbookId
      ? await this.getPlaybook(playbookId)
      : undefined;
    const state =
      parsedPlaybook && activeRun
        ? getState(parsedPlaybook.body, activeRun.currentState)
        : undefined;
    const currentState = state && stateForAgent(state);
    const allValidTransitions =
      currentState && activeRun && parsedPlaybook
        ? getValidTransitions(activeRun, parsedPlaybook.body, currentState)
        : (currentState?.transitions ?? []);
    const validEvents = allValidTransitions.filter(
      (transition) => transition.operatorAction !== true,
    );
    const operatorActions = allValidTransitions.filter(
      (transition) => transition.operatorAction === true,
    );
    const blockedEvents =
      currentState && activeRun && parsedPlaybook
        ? getBlockedTransitions(activeRun, parsedPlaybook.body, currentState)
        : [];
    const otherRuns = (input.conversationId ? conversationRuns : runs)
      .filter((run) => run.id !== activeRun?.id)
      .map(summarizeRun);

    const actionsCard =
      activeRun && parsedPlaybook && operatorActions.length > 0
        ? buildPlaybookActionsCard({
            run: activeRun,
            title: parsedPlaybook.entity.metadata.title,
            transitions: operatorActions,
          })
        : undefined;

    return playbookStatusResponseSchema.parse({
      ...(otherRuns.length > 0 ? { otherRuns } : {}),
      ...(activeRun ? { activeRun: sanitizeRunForModelOutput(activeRun) } : {}),
      ...(parsedPlaybook
        ? { playbook: summarizePlaybook(parsedPlaybook) }
        : {}),
      ...(currentState ? { currentState } : {}),
      ...(validEvents.length > 0
        ? { validEvents: eventNames(validEvents) }
        : {}),
      ...(operatorActions.length > 0
        ? { operatorActions: eventNames(operatorActions) }
        : {}),
      ...(blockedEvents.length > 0
        ? { blockedEvents: eventNames(blockedEvents) }
        : {}),
      ...(actionsCard ? { cards: [actionsCard] } : {}),
    });
  }

  /**
   * Resolution precedence: explicit runId, then conversation-scoped lookups
   * (falling back to the latest matching run in the conversation), then
   * global lifecycle/playbookId lookups, which prefer the latest active or
   * offered run over completed ones.
   */
  private async resolveStatusRun(
    input: {
      runId?: string | undefined;
      playbookId?: string | undefined;
      lifecycle?: string | undefined;
      conversationId?: string | undefined;
    },
    runs: PlaybookRun[],
    conversationRuns: PlaybookRun[],
  ): Promise<PlaybookRun | undefined> {
    const activeConversationRuns = conversationRuns.filter(
      (run) => run.status === "active" || run.status === "offered",
    );
    const latestConversationRun = latestRun(
      conversationRuns.filter(
        (run) =>
          (!input.playbookId || run.playbookId === input.playbookId) &&
          (!input.lifecycle || run.lifecycle === input.lifecycle),
      ),
    );

    if (input.runId) {
      return (
        runs.find((run) => run.id === input.runId) ?? latestConversationRun
      );
    }
    if (input.conversationId) {
      if (input.lifecycle) {
        return (
          activeConversationRuns.find(
            (run) => run.lifecycle === input.lifecycle,
          ) ?? latestConversationRun
        );
      }
      if (input.playbookId) {
        return (
          activeConversationRuns.find(
            (run) => run.playbookId === input.playbookId,
          ) ?? latestConversationRun
        );
      }
      if (activeConversationRuns.length > 0) {
        return this.requireScopedRun({ conversationId: input.conversationId });
      }
      return latestConversationRun;
    }
    if (input.lifecycle) {
      return preferActiveRun(runs, (run) => run.lifecycle === input.lifecycle);
    }
    if (input.playbookId) {
      return preferActiveRun(
        runs,
        (run) => run.playbookId === input.playbookId,
      );
    }
    return undefined;
  }

  private async getPlaybook(
    playbookId: string,
  ): Promise<ParsedPlaybook | undefined> {
    return this.readPlaybook(playbookId);
  }

  private async requirePlaybook(playbookId: string): Promise<ParsedPlaybook> {
    const playbook = await this.getPlaybook(playbookId);
    if (!playbook) throw new Error(`Playbook not found: ${playbookId}`);
    return playbook;
  }

  private async requireRun(runId: string): Promise<PlaybookRun> {
    const run = await this.store.findById(runId);
    if (!run) throw new Error(`Playbook run not found: ${runId}`);
    return run;
  }

  private async resolveScopedRunResponse(input: {
    runId?: string | undefined;
    conversationId?: string | undefined;
  }): Promise<
    { success: true; data: PlaybookRun } | { success: false; error: string }
  > {
    try {
      return { success: true, data: await this.requireScopedRun(input) };
    } catch (error) {
      return { success: false, error: errorMessage(error) };
    }
  }

  private async requireScopedRun(input: {
    runId?: string | undefined;
    conversationId?: string | undefined;
  }): Promise<PlaybookRun> {
    if (input.runId) return this.requireRun(input.runId);
    const conversationId = input.conversationId;
    if (!conversationId) {
      throw new Error("Missing runId and no active conversation id.");
    }
    const runs = await this.store.listActiveByConversation(conversationId);
    if (runs.length === 0) {
      throw new Error(
        `No active playbook run for conversation '${conversationId}'.`,
      );
    }
    if (runs.length > 1) {
      throw new Error(
        `Multiple active playbook runs for conversation '${conversationId}'. Provide runId explicitly.`,
      );
    }
    const run = runs[0];
    if (!run) {
      throw new Error(
        `No active playbook run for conversation '${conversationId}'.`,
      );
    }
    return run;
  }

  private async buildAgentContextItem(
    conversationId: string,
    phase?: "confirmation",
    includeReview = false,
  ): Promise<AgentContextItem | undefined> {
    const runs = (await this.store.list()).filter(
      (run) => run.conversationId === conversationId,
    );
    const run = runs.find(
      (entry) => entry.status === "active" || entry.status === "offered",
    );
    if (!run) {
      if (phase || !includeReview) return undefined;
      const last = latestRun(runs);
      if (
        last?.status !== "completed" ||
        !this.reviews.definitions.has(last.playbookId)
      )
        return undefined;
      // Only the kind of review, never the old answer or its evidence. This
      // remains useful when a fresh request comes after several follow-ups.
      return {
        id: last.playbookId,
        source: "active-playbook",
        title: "Completed review (not active)",
        content: `Last review in this conversation: ${last.playbookId}, finished. Answer follow-ups directly. For a lookup, use the exact record or list without guessed filters. A channel isn't a project; an empty filtered list doesn't mean the record is missing. Discuss hypothetical changes without acting; use the record's own tools for decisions and edits. Only start a review for a fresh request. If asked to repeat the review, use ${last.playbookId} unless they name another.`,
      };
    }
    const playbook = await this.getPlaybook(run.playbookId);
    if (!playbook) return undefined;
    const state = getState(playbook.body, run.currentState);
    if (!state) return undefined;

    if (phase === "confirmation") {
      // A write that left the same task open is not a handoff. In particular,
      // saving something on a detour must not restart the guide's question.
      const last = run.evidence.at(-1);
      if (
        state.verifyWrite &&
        last?.stateId === state.id &&
        last.data["forPlaybook"] === true
      ) {
        return {
          id: playbookStepKey(run),
          source: "playbook-receipt",
          content: `“${playbook.entity.metadata.title}” is still open. This save didn't pass the guide's checks.`,
        };
      }
      if (last?.kind !== "entity_event" || last.stateId === state.id)
        return undefined;

      // The receipt cannot run tools or prove a reply goal. Give it just the
      // opening question, not the later retrieval, transformation or wrap-up.
      return {
        id: run.id,
        source: "active-playbook",
        title: playbook.entity.metadata.title,
        content: state.prompt ?? state.instructions[0] ?? state.title,
      };
    }
    return renderAgentContextItem({
      run,
      body: playbook.body,
      state,
      playbookTitle: playbook.entity.metadata.title,
      reviewProgressExample: this.reviews.definitions.get(run.playbookId)
        ?.progressExample,
    });
  }
}

/** A reference to the definition; the engine keeps the full source. */
function summarizePlaybook(playbook: ParsedPlaybook): PlaybookSummary {
  const initialState = getState(playbook.body, playbook.body.initialState);
  return {
    id: playbook.entity.id,
    entityType: "playbook",
    title: playbook.entity.metadata.title,
    status: playbook.entity.metadata.status,
    audience: playbook.entity.metadata.audience,
    version: playbook.version,
    ...(initialState
      ? { initialState: { id: initialState.id, title: initialState.title } }
      : {}),
  };
}

function withOperatorActionGuidance(
  status: PlaybookStatusResponse,
  sourceState: PlaybookState,
  transition: PlaybookTransition,
): PlaybookStatusResponse {
  // A skip declines the work. Replaying the old instructions here would
  // invite the assistant to do precisely what the person opted out of.
  if (transition.event === "SKIP") {
    return {
      ...status,
      guidance: `Skipped “${sourceState.title}”. Do not perform or offer that task. ${status.activeRun?.status === "completed" ? "Acknowledge the choice briefly and answer only new requests in the same message." : "Continue from the new step using details already supplied."}`,
    };
  }
  const sourceInstructions = sourceState.instructions
    .map((instruction) => `- ${instruction}`)
    .join("\n");
  const actionGuidance = [
    `Selected operator action: ${transition.label ?? transition.event}`,
    `Source state: ${sourceState.title}`,
    "Complete any domain work requested by the selected action or same user message before final answering.",
    "Source-state instructions for the selected action:",
    sourceInstructions || "- none",
  ].join("\n");
  return { ...status, guidance: actionGuidance };
}

/** Event names, once each; the transitions themselves live in currentState. */
function eventNames(transitions: PlaybookTransition[]): string[] {
  return [...new Set(transitions.map((transition) => transition.event))];
}

function summarizeRun(run: PlaybookRun): PlaybookRunSummary {
  return {
    id: run.id,
    playbookId: run.playbookId,
    currentState: run.currentState,
    status: run.status,
  };
}

/** The run without its unread XState snapshot, with evidence reduced to references. */
function sanitizeRunForModelOutput({
  snapshot: _snapshot,
  ...run
}: PlaybookRun): PlaybookRun {
  return {
    ...run,
    evidence: run.evidence.map((evidence) => ({
      ...evidence,
      data: sanitizeEvidenceData(evidence.data),
    })),
  };
}

function sanitizeEvidenceData(
  data: Record<string, unknown>,
): Record<string, unknown> {
  return Object.fromEntries(
    ["entityType", "entityId", "operation", "messageId"].flatMap((key) =>
      data[key] !== undefined ? [[key, data[key]]] : [],
    ),
  );
}

function buildPlaybookActionsCard(input: {
  run: PlaybookRun;
  title: string;
  transitions: PlaybookTransition[];
}): ActionsCard {
  return {
    kind: "actions",
    id: `actions:playbook:${input.run.id}`,
    title: input.title,
    defaultOpen: true,
    actions: input.transitions.map((transition) => ({
      type: "event",
      id: `playbook:${input.run.id}:${transition.event}`,
      label:
        transition.label ??
        transition.operatorDescription ??
        transition.description ??
        transition.event,
      event: transition.event,
      fromState: input.run.currentState,
      ...((transition.operatorDescription ?? transition.description)
        ? {
            description:
              transition.operatorDescription ?? transition.description,
          }
        : {}),
    })),
  };
}

function formatActionResponseText(state: PlaybookState | undefined): string {
  if (!state) return "Continuing.";
  return state.prompt ?? `Continuing to ${state.title}.`;
}

function zeroUsage(): AgentResponse["usage"] {
  return { promptTokens: 0, completionTokens: 0, totalTokens: 0 };
}

function preferActiveRun(
  runs: PlaybookRun[],
  predicate: (run: PlaybookRun) => boolean,
): PlaybookRun | undefined {
  const matching = runs.filter(predicate);
  const active = matching.filter(
    (run) => run.status === "active" || run.status === "offered",
  );
  return latestRun(active) ?? latestRun(matching);
}

function latestRun(runs: PlaybookRun[]): PlaybookRun | undefined {
  return [...runs].sort((a, b) =>
    (b.completedAt ?? b.updatedAt).localeCompare(a.completedAt ?? a.updatedAt),
  )[0];
}
