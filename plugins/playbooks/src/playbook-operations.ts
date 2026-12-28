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
import {
  RunResolver,
  type CallerLevel,
  type ResolvedRun,
  type RunRequest,
  type RunResolution,
} from "./lib/run-resolver";
import type { ReviewComparisonReader } from "./lib/review-comparison";
import {
  changedGuideGuidance,
  renderAgentContextItem,
  renderChangedGuide,
  reviewDeliveryGuidance,
  stateForAgent,
} from "./lib/render";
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
  | {
      success: false;
      error: string;
      code?: "invalid_input" | "permission_denied";
    };

/** The call as the host vouches for it: where it was made, and who reads the answer. */
export interface ManageCaller {
  conversationId?: string | undefined;
  level: CallerLevel;
}

/** A guide's own reads and answers are for its audience, wherever it is asked for. */
const PRIVATE_GUIDE =
  "Nothing was done. This guide isn't for everyone who can read this conversation. Ask for it in a private chat with this brain instead.";
const NO_CONVERSATION =
  "Nothing started. A review gives its answer in a conversation, and this request came without one. Ask for it in a private chat with this brain instead.";

/** What the operations read playbooks with, and where they keep runs. */
/** How long an untouched run still holds back its guide's update. */
const RUN_LEFT_MS = 7 * 24 * 60 * 60 * 1000;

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
  private readonly resolver: RunResolver<ParsedPlaybook>;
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
    this.resolver = new RunResolver<ParsedPlaybook>({
      store: deps.store,
      getPlaybook: (playbookId): Promise<ParsedPlaybook | undefined> =>
        this.getPlaybook(playbookId),
      isReview: (playbookId): boolean =>
        deps.reviews.definitions.has(playbookId),
    });
    this.runs = new RunEngine({
      store: deps.store,
      resolver: this.resolver,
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
    caller: ManageCaller,
  ): Promise<ManageResult> {
    if (input.action === "status") {
      return this.handleStatus(input, caller);
    }
    if (input.action === "start") {
      return this.handleStart(input, caller);
    }
    return this.handleSendEvent(input, caller);
  }

  /**
   * Whether someone is partway through this version of a guide. Replacing it
   * would end their run. One left for a week no longer counts.
   */
  async inProgress(playbookId: string, version: string): Promise<boolean> {
    const since = new Date(Date.now() - RUN_LEFT_MS).toISOString();
    return (await this.store.list()).some(
      (run) =>
        run.playbookId === playbookId &&
        run.playbookVersion === version &&
        run.status === "active" &&
        run.updatedAt >= since,
    );
  }

  async progress(
    conversationId: string,
    level: CallerLevel,
  ): Promise<PlaybookProgress | null> {
    const resolved = await this.resolver.resolve({
      kind: "progress",
      conversationId,
      level,
    });
    if (resolved.kind !== "one" || !resolved.found.guide) return null;
    const { run, guide } = resolved.found;
    return runProgress(run, guide.body, guide.entity.metadata.title);
  }

  /** Open guides take precedence over the last completed review. */
  async agentContext(
    conversationId: string,
    level: CallerLevel,
    phase?: "confirmation",
  ): Promise<AgentContextItem[]> {
    const open = runsOf(
      await this.resolver.resolve({ kind: "context", conversationId, level }),
    );
    if (phase === "confirmation") return confirmationItems(open);
    if (open.length)
      return open.flatMap((entry) => this.contextItem(entry) ?? []);
    return this.completedReviewItems(conversationId, level);
  }

  /** Whether this conversation has a guide open that an event could advance. */
  async hasOpenRun(
    conversationId: string,
    level: CallerLevel,
  ): Promise<boolean> {
    const open = await this.resolver.resolve({
      kind: "context",
      conversationId,
      level,
    });
    return runsOf(open).length > 0;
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
    { conversationId, level }: ManageCaller,
  ): Promise<ManageResult> {
    try {
      if (
        input.playbookId &&
        !this.resolver.allows(level, await this.getPlaybook(input.playbookId))
      )
        return denied(PRIVATE_GUIDE);
      const { data, outdated } = await this.getStatus({
        ...input,
        conversationId,
        level,
      });
      const run = data.activeRun;
      const id = run?.playbookId ?? data.playbook?.id;
      const review = id && this.reviews.definitions.get(id);
      if (outdated) {
        data.guidance = changedGuideGuidance;
      } else if (review) {
        if (run?.status === "completed") {
          data.guidance =
            "If asked only whether the review is complete, say yes and name the review. Stop there. If asked to finish it or advise on outstanding work, answer from live records without starting another review. Give technical details only on explicit request.";
        } else if (run?.status === "active") {
          data.guidance = `For progress only: adapt “${review.progressExample}” to actual progress in the person's language, naming the concrete next action and why. For a recap, say where you left off from the conversation alone. No step titles, new research or recommendations for either.
To finish or resume: this supersedes a previous pause on this review. Refresh ${review.listTool}. Answer any accompanying question as part of currentState.doneWhen, even when edits are off limits. ${reviewDeliveryGuidance}`;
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
    { conversationId, level }: ManageCaller,
  ): Promise<ManageResult> {
    const isReview = this.reviews.definitions.has(input.playbookId);
    if (isReview && !conversationId)
      return { success: false, code: "invalid_input", error: NO_CONVERSATION };
    // Serialize rather than sharing a pending result: a repeat and a plain
    // start for the same conversation carry different intent.
    const lockKey = JSON.stringify(["start", conversationId, input.playbookId]);
    return this.withRunLock(lockKey, async (): Promise<ManageResult> => {
      const playbook = await this.getPlaybook(input.playbookId);
      if (!this.resolver.allows(level, playbook)) return denied(PRIVATE_GUIDE);
      if (!playbook) throw new Error(`Playbook not found: ${input.playbookId}`);
      assertValidPlaybookBody(playbook.body);
      const { open, completed, abandonedSince } = await this.resolver.earlier(
        input.playbookId,
        conversationId,
        level,
      );
      const resumed = open?.outdated ? undefined : open?.run;
      const last = isReview && !resumed ? completed : undefined;
      // The review's own name can only mean its last completed run here.
      const repeatAfter =
        input.repeatAfter === input.playbookId ? last?.id : input.repeatAfter;
      if (repeatAfter && repeatAfter !== last?.id) {
        return {
          success: false,
          code: "invalid_input",
          error: last
            ? `Nothing started. The last completed run of this review here is ${last.id}. Pass exactly that as repeatAfter if a fresh review was requested.`
            : "Nothing started. There is no completed run to repeat here. Leave out repeatAfter to start or continue this one.",
        };
      }
      if (last && !repeatAfter && !open && !abandonedSince) {
        // No currentState: its closing prompt would stop the tool loop and
        // replay the old ending instead of answering the new question.
        return {
          success: true,
          data: {
            completedReview: summarizeRun(last),
            guidance:
              "No new review was started. For “again”, “another” or a fresh review, call start now with repeatAfter set to completedReview.id, then read the live records and answer in chat. To finish the existing review or answer a follow-up, use the record tools directly without repeatAfter.",
          },
        };
      }
      // Its evidence belongs to steps the guide may no longer have.
      if (open?.outdated) await this.dismissOpenRun(open.run.id);
      const underway =
        resumed?.status === "active" &&
        !!conversationId &&
        resumed.conversationId === conversationId;
      const run = resumed
        ? await this.activateRun(resumed, conversationId)
        : await this.runs.createStartedRun({
            playbookId: input.playbookId,
            playbookVersion: playbook.version,
            body: playbook.body,
            lifecycle: playbook.entity.metadata.lifecycle ?? input.lifecycle,
            conversationId,
          });
      // Other runs are this conversation's own, as status reports them.
      const { data } = await this.getStatus({
        runId: run.id,
        conversationId,
        level,
      });
      // A step's question ends the turn word for word. Asked here before, it
      // would come back in place of a reply to the person's answer.
      const asked = underway ? data.currentState?.prompt : undefined;
      if (data.currentState && asked) delete data.currentState.prompt;
      const comparison = last && (await this.reviews.compare(last));
      if (comparison) data.sinceLastReview = comparison;
      const guidance = [
        asked &&
          `This guide was already open here and has asked: “${asked}” Treat the person's latest message as their answer and continue this step. Ask again only if they haven't answered.`,
        open?.outdated &&
          "The guide changed since the last run began, so this is a fresh start with the guide as it is now. Mention that briefly.",
        comparison
          ? this.reviews.guidance(comparison)
          : isReview &&
            "Never send an event to record a read or a recommendation. If asked for only a count, list or fact, give just that and wait. Name the item and distinguish advice from decisions already made.",
        isReview && reviewDeliveryGuidance,
      ]
        .filter(Boolean)
        .join(" ");
      if (guidance) data.guidance = guidance;
      return { success: true, data };
    });
  }

  /** Pick an open run back up; one that was only offered starts now. */
  private async activateRun(
    run: PlaybookRun,
    conversationId: string | undefined,
  ): Promise<PlaybookRun> {
    return this.withRunLock(run.id, async () => {
      const current = (await this.store.findById(run.id)) ?? run;
      if (current.status !== "offered") return current;
      return this.store.upsert({
        ...current,
        status: "active",
        ...(conversationId ? { conversationId } : {}),
        ...(current.startedAt ? {} : { startedAt: new Date().toISOString() }),
      });
    });
  }

  private async dismissOpenRun(runId: string): Promise<void> {
    await this.withRunLock(runId, async () => {
      const run = await this.store.findById(runId);
      if (run?.status === "active" || run?.status === "offered")
        await this.store.upsert({ ...run, status: "dismissed" });
    });
  }

  private async handleSendEvent(
    input: {
      runId?: string | undefined;
      event: string;
      fromState?: string | undefined;
      context?: Record<string, unknown> | undefined;
    },
    { conversationId, level }: ManageCaller,
  ): Promise<ManageResult> {
    const run = await this.eventRun({
      runId: input.runId,
      fromState: input.fromState,
      conversationId,
      level,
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
      level,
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
    const level = request.userPermissionLevel;
    if (level !== "admin") return undefined;

    const scopedRun = await this.eventRun({
      runId: request.action.runId,
      fromState: request.action.fromState,
      conversationId: request.conversationId,
      level,
    });
    if (
      !scopedRun.success ||
      scopedRun.data.conversationId !== request.conversationId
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
      { fromState: request.action.fromState, level },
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
      level: CallerLevel;
    },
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
      level: CallerLevel;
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
        error: `Playbook definition changed for '${run.playbookId}'. Run version ${run.playbookVersion} does not match current version ${playbook.version}. Start the guide again to use it as it is now.`,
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
    const { data } = await this.getStatus({
      runId: nextRun.id,
      conversationId: nextRun.conversationId,
      level: options.level,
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

  private async getStatus(
    input: Omit<Extract<RunRequest, { kind: "status" }>, "kind">,
  ): Promise<{ data: PlaybookStatusResponse; outdated: boolean }> {
    const resolved = await this.resolver.resolve({ kind: "status", ...input });
    if (resolved.kind === "several")
      throw new Error(severalOpenRuns(resolved.found));
    const found = resolved.kind === "one" ? resolved.found : undefined;
    const activeRun = found?.run;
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
    const parsedPlaybook =
      found?.guide ??
      (playbookId ? await this.getPlaybook(playbookId) : undefined);
    // A closed run keeps its last step for the record. An open one whose guide
    // changed has none: the new steps are not the ones it was following.
    const outdated =
      found?.guide !== undefined &&
      found.outdated &&
      (found.run.status === "active" || found.run.status === "offered");
    const state =
      parsedPlaybook && activeRun && !outdated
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
    const otherRuns = (
      await this.resolver.others(
        input.conversationId,
        input.level,
        activeRun?.id,
      )
    ).map(summarizeRun);

    const actionsCard =
      activeRun && parsedPlaybook && operatorActions.length > 0
        ? buildPlaybookActionsCard({
            run: activeRun,
            title: parsedPlaybook.entity.metadata.title,
            transitions: operatorActions,
          })
        : undefined;

    const data = playbookStatusResponseSchema.parse({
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
    return { data, outdated };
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

  private async eventRun(
    input: Omit<Extract<RunRequest, { kind: "event" }>, "kind">,
  ): Promise<
    { success: true; data: PlaybookRun } | { success: false; error: string }
  > {
    const resolved = await this.resolver.resolve({ kind: "event", ...input });
    if (resolved.kind === "one")
      return { success: true, data: resolved.found.run };
    if (resolved.kind === "several")
      return { success: false, error: severalOpenRuns(resolved.found) };
    return {
      success: false,
      error: input.runId
        ? `Playbook run not found: ${input.runId}`
        : input.conversationId
          ? `No active playbook run for conversation '${input.conversationId}'.`
          : "Missing runId and no active conversation id.",
    };
  }

  private contextItem({
    run,
    guide,
    state,
    outdated,
  }: ResolvedRun<ParsedPlaybook>): AgentContextItem | undefined {
    if (!guide) return undefined;
    const playbookTitle = guide.entity.metadata.title;
    if (outdated) return renderChangedGuide(run, playbookTitle);
    if (!state) return undefined;
    return renderAgentContextItem({
      run,
      body: guide.body,
      state,
      playbookTitle,
      reviewProgressExample: this.reviews.definitions.get(run.playbookId)
        ?.progressExample,
    });
  }

  private async completedReviewItems(
    conversationId: string,
    level: CallerLevel,
  ): Promise<AgentContextItem[]> {
    const resolved = await this.resolver.resolve({
      kind: "status",
      conversationId,
      level,
    });
    if (resolved.kind !== "one") return [];
    const { run: last } = resolved.found;
    const review = this.reviews.definitions.get(last.playbookId);
    if (last.status !== "completed" || !review) return [];
    const followUp = review.followUp ? ` ${review.followUp}` : "";
    // Only the kind of review, never the old answer or its evidence. This
    // remains useful when a fresh request comes after several follow-ups.
    return [
      {
        id: last.playbookId,
        source: "active-playbook",
        title: "Completed review (not active)",
        content: `Last review in this conversation: ${last.playbookId}, finished. Answer follow-ups directly.${followUp} For a lookup, use the exact record or list without guessed filters. A channel isn't a project; an empty filtered list doesn't mean the record is missing. Discuss hypothetical changes without acting; use the record's own tools for decisions and edits. Only start a review for a fresh request. If asked to repeat the review, use ${last.playbookId} unless they name another.`,
      },
    ];
  }
}

function denied(error: string): ManageResult {
  return { success: false, code: "permission_denied", error };
}

function runsOf(
  resolved: RunResolution<ParsedPlaybook>,
): ResolvedRun<ParsedPlaybook>[] {
  if (resolved.kind === "none") return [];
  return resolved.kind === "one" ? [resolved.found] : resolved.found;
}

function severalOpenRuns(found: ResolvedRun<ParsedPlaybook>[]): string {
  const guides = found.map(({ run }) => run.playbookId).join(", ");
  return `Several guides are open in this conversation: ${guides}. Name the one meant by its playbookId, or by its runId for an event.`;
}

/** What the approval just saved leads to: the run its write reached last. */
function confirmationItems(
  open: ResolvedRun<ParsedPlaybook>[],
): AgentContextItem[] {
  const [entry] = open
    .filter(({ run }) => run.evidence.length > 0)
    .sort((a, b) =>
      (b.run.evidence.at(-1)?.observedAt ?? "").localeCompare(
        a.run.evidence.at(-1)?.observedAt ?? "",
      ),
    );
  if (!entry?.guide || !entry.state) return [];
  const { run, guide, state } = entry;
  // A write that left the same task open is not a handoff. In particular,
  // saving something on a detour must not restart the guide's question.
  const last = run.evidence.at(-1);
  if (
    state.verifyWrite &&
    last?.stateId === state.id &&
    last.data["forPlaybook"] === true
  )
    return [
      {
        id: playbookStepKey(run),
        source: "playbook-receipt",
        content: `“${guide.entity.metadata.title}” is still open. This save didn't pass the guide's checks.`,
      },
    ];
  if (last?.kind !== "entity_event" || last.stateId === state.id) return [];

  // The receipt cannot run tools or prove a reply goal. Give it just the
  // opening question, not the later retrieval, transformation or wrap-up.
  return [
    {
      id: run.id,
      source: "active-playbook",
      title: guide.entity.metadata.title,
      content: state.prompt ?? state.instructions[0] ?? state.title,
    },
  ];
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
