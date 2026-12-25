/**
 * Run Engine
 *
 * Playbook run mutation: starting runs, applying events (with Done When
 * gate verdicts from the injected goal check), recording entity-event
 * evidence, and auto-advancing a run when fresh evidence satisfies the
 * current state's gate. Store and playbook-catalog access are injected;
 * run locks are owned by the plugin and passed in.
 */

import type { ReviewComparisonReader } from "./review-comparison";
import { getErrorMessage } from "@brains/utils/error";
import { createPrefixedId } from "@brains/utils/id";
import {
  ASSISTANT_TURN_METADATA_KEY,
  assistantTurnSchema,
} from "@brains/contracts";
import type {
  ConversationMessageAddedPayload,
  EntityChangePayload,
} from "@brains/sdk/internal/service-runtime";
import type { PlaybookBody, PlaybookState } from "../entity";
import {
  createPlaybookRun,
  type PlaybookRunStore,
  type PlaybookGateVerdict,
  type PlaybookRun,
  type PlaybookRunEvidence,
} from "../run-store";
import {
  createRunActor,
  evidenceForState,
  getState,
  hasSatisfiedGateVerdicts,
  playbookStepKey,
  transitionRequiresGateVerdict,
} from "./run-machine";

// The event's snapshot travels only to this check, never into run history.
interface GateTrigger {
  evidenceId: string;
  reviewTurn?:
    | {
        startedAt: string;
        intent: string;
        readSource: boolean;
        statuses: { entityId: string; status: string }[];
      }
    | undefined;
  playbookStep?: string | undefined;
  entity?: EntityChangePayload["entity"];
}

export interface GoalCheckInput {
  run: PlaybookRun;
  state: PlaybookState;
  goal: string[];
  evidence: PlaybookRunEvidence[];
  reviewTurn?: GateTrigger["reviewTurn"];
  written?: { content: string; visibility: string };
}

export interface GoalCheckResult {
  met: boolean;
  reason: string;
}

export interface GoalCheck {
  evaluate(input: GoalCheckInput): Promise<GoalCheckResult>;
}

export interface RunEngineDeps {
  store: PlaybookRunStore;
  reviews?: Pick<ReviewComparisonReader, "capture" | "definitions">;
  goalCheck: GoalCheck;
  getPlaybook: (
    playbookId: string,
  ) => Promise<{ version: string; body: PlaybookBody } | undefined>;
  /** Serializes run mutations; owned by the plugin. */
  withRunLock: <T>(runId: string, operation: () => Promise<T>) => Promise<T>;
}

export type TransitionRunResult =
  | {
      success: true;
      currentState: string;
      gateVerdicts: PlaybookGateVerdict[];
    }
  | { success: false; error: string; gateVerdicts?: PlaybookGateVerdict[] };

export function errorMessage(error: unknown): string {
  return getErrorMessage(error);
}

export function appendUnique(values: string[], value: string): string[] {
  return values.includes(value) ? values : [...values, value];
}

function upsertGateVerdicts(
  existing: PlaybookGateVerdict[],
  next: PlaybookGateVerdict[],
): PlaybookGateVerdict[] {
  const nextKeys = new Set(next.map(gateVerdictKey));
  return [
    ...existing.filter((verdict) => !nextKeys.has(gateVerdictKey(verdict))),
    ...next,
  ];
}

function gateVerdictKey(verdict: PlaybookGateVerdict): string {
  return [verdict.stateId, ...verdict.goal].join("\u0000");
}

function matchingWriteProof(
  proofs: string[],
  evidence: PlaybookRunEvidence[],
  run: PlaybookRun,
): string | undefined {
  return proofs.find((proof) => {
    const [operation, type, id] = proof.split(":");
    return evidence.some(
      ({ kind, stateId, data, observedAt }) =>
        kind === "entity_event" &&
        stateId === run.currentState &&
        (!run.stateEnteredAt || observedAt >= run.stateEnteredAt) &&
        data["entityType"] === type &&
        (id === "*" || data["entityId"] === id) &&
        (operation === "saved"
          ? data["operation"] === "created" || data["operation"] === "updated"
          : data["operation"] === operation),
    );
  });
}

const MAX_REPLY_EVIDENCE_CHARACTERS = 4000;

function entityEvidenceDetails(
  entity: EntityChangePayload["entity"],
): Record<string, string> {
  if (!entity) return {};

  const title = firstNonEmptyString(
    entity.metadata["title"],
    entity.metadata["name"],
    entity["title"],
  );
  const content = firstNonEmptyString(entity.content);
  const contentPreview = content ? previewText(content) : undefined;

  return {
    ...(title ? { title } : {}),
    ...(contentPreview ? { contentPreview } : {}),
  };
}

function firstNonEmptyString(...values: unknown[]): string | undefined {
  return values
    .find(
      (value): value is string =>
        typeof value === "string" && value.trim().length > 0,
    )
    ?.trim();
}

function previewText(value: string): string {
  const normalized = value.replace(/\s+/g, " ").trim();
  return normalized.length > 500
    ? `${normalized.slice(0, 497)}...`
    : normalized;
}

export class RunEngine {
  private readonly deps: RunEngineDeps;

  constructor(deps: RunEngineDeps) {
    this.deps = deps;
  }

  public async createStartedRun(input: {
    playbookId: string;
    playbookVersion: string;
    body: PlaybookBody;
    lifecycle?: string | undefined;
    conversationId?: string | undefined;
  }): Promise<PlaybookRun> {
    return this.deps.store.upsert(
      createPlaybookRun({
        playbookId: input.playbookId,
        playbookVersion: input.playbookVersion,
        initialState: input.body.initialState,
        lifecycle: input.lifecycle,
        conversationId: input.conversationId,
      }),
    );
  }

  public async transitionRun(
    run: PlaybookRun,
    body: PlaybookBody,
    event: string,
  ): Promise<TransitionRunResult> {
    const state = getState(body, run.currentState);
    if (!state) {
      return {
        success: false,
        error: `Playbook state not found: ${run.currentState}`,
      };
    }

    const gateResult = await this.prepareGateVerdicts(run, state, event);
    if (!gateResult.success) return gateResult;

    const candidateRun: PlaybookRun = {
      ...run,
      gateVerdicts: gateResult.gateVerdicts,
    };
    const actor = createRunActor(body, candidateRun);
    actor.start();
    const snapshot = actor.getSnapshot();
    const eventObject = { type: event };
    if (!snapshot.can(eventObject)) {
      actor.stop();
      return {
        success: false,
        error: `Invalid playbook event '${event}' from state '${run.currentState}'.`,
        gateVerdicts: gateResult.gateVerdicts,
      };
    }

    actor.send(eventObject);
    const nextState = String(actor.getSnapshot().value);
    actor.stop();
    const expectedTarget = state.transitions.find(
      (transition) => transition.event === event,
    )?.target;
    if (expectedTarget && nextState !== expectedTarget) {
      return {
        success: false,
        error: `Playbook event '${event}' is blocked from state '${run.currentState}'. Complete the state's Done When conditions before sending this event.`,
        gateVerdicts: gateResult.gateVerdicts,
      };
    }
    return {
      success: true,
      currentState: nextState,
      gateVerdicts: gateResult.gateVerdicts,
    };
  }

  public async recordEntityEventEvidence(
    operation: "created" | "updated",
    change: EntityChangePayload,
  ): Promise<{ recorded: boolean }> {
    const { entityType, entityId, runId, conversationId, toolCallId } = change;
    const run = runId
      ? await this.deps.store.findById(runId)
      : conversationId
        ? await this.deps.store.findActiveByConversation(conversationId)
        : undefined;
    if (run?.status !== "active") return { recorded: false };
    if (change.playbookStep) {
      if (change.playbookStep !== playbookStepKey(run))
        return { recorded: false };
    } else {
      // Save only does not add the detour to the guide's history. A later
      // step must not treat that note as something the guide had saved.
      const playbook = await this.deps.getPlaybook(run.playbookId);
      if (playbook && getState(playbook.body, run.currentState)?.verifyWrite)
        return { recorded: false };
    }

    const evidence: PlaybookRunEvidence = {
      id: createPrefixedId("playbook_evidence"),
      kind: "entity_event",
      stateId: run.currentState,
      observedAt: new Date().toISOString(),
      data: {
        entityType,
        entityId,
        operation,
        ...entityEvidenceDetails(change.entity),
        ...(change.playbookStep ? { forPlaybook: true } : {}),
        ...(conversationId ? { conversationId } : {}),
        ...(toolCallId ? { toolCallId } : {}),
      },
    };
    const updatedRun = await this.deps.store.appendEvidence(run.id, evidence);
    await this.evaluateGateAfterEvidence(updatedRun.id, {
      evidenceId: evidence.id,
      playbookStep: change.playbookStep,
      entity: change.entity,
    });
    return { recorded: true };
  }

  /**
   * A saved assistant reply proves a step only when the step declares
   * `Proven by: reply` and the turn began in that step or started this run
   * on its first step. A turn cannot prove a later step it moved into.
   */
  public async recordAssistantReplyEvidence(
    sender: string,
    reply: ConversationMessageAddedPayload,
  ): Promise<{ recorded: boolean }> {
    if (sender !== "conversation-service" || reply.role !== "assistant")
      return { recorded: false };
    // The host records the reply's turn under its own metadata key.
    const recordedTurn = assistantTurnSchema.safeParse(
      reply.metadata?.[ASSISTANT_TURN_METADATA_KEY],
    );
    if (!recordedTurn.success) return { recorded: false };
    const turn = recordedTurn.data;
    const { conversationId, messageId, content } = reply;

    // A conversation can have several paused reviews. A successful start is
    // authoritative; otherwise a named status read can identify a resumption,
    // but never grant first-turn proof. Don't guess from storage order.
    const active = (
      await this.deps.store.listActiveByConversation(conversationId)
    ).filter((candidate) => candidate.status === "active");
    const calls =
      turn.toolCalls?.filter(
        (call) => call.ok && call.toolName === "playbook_manage",
      ) ?? [];
    const targets = new Set(
      calls.flatMap((call) => (call.startedRunId ? [call.startedRunId] : [])),
    );
    if (!targets.size) {
      for (const call of calls)
        if (call.checkedRunId) targets.add(call.checkedRunId);
    }
    const run =
      targets.size === 1
        ? active.find((candidate) => targets.has(candidate.id))
        : targets.size === 0 && active.length === 1
          ? active[0]
          : undefined;
    if (!run) return { recorded: false };
    if (!run.stateEnteredAt) return { recorded: false };
    const playbook = await this.deps.getPlaybook(run.playbookId);
    if (run.playbookVersion !== playbook?.version) return { recorded: false };
    if (run.stateEnteredAt > turn.startedAt) {
      const startedHere =
        run.currentState === playbook.body.initialState &&
        run.stateEnteredAt === run.startedAt &&
        run.completedStates.length === 0 &&
        turn.toolCalls?.some(
          (call) =>
            call.toolName === "playbook_manage" &&
            call.ok &&
            call.startedRunId === run.id,
        );
      if (!startedHere) return { recorded: false };
    }
    const state = getState(playbook.body, run.currentState);
    if (!state?.provenBy?.includes("reply")) return { recorded: false };

    // A progress check can describe a plausible first move without delivering
    // the review. Keep management-only follow-ups out of the reply judge.
    const definition = this.deps.reviews?.definitions.get(run.playbookId);
    if (
      definition &&
      turn.toolCalls?.length &&
      turn.toolCalls.every(
        (call) => call.toolName === "playbook_manage" && !call.startedRunId,
      )
    ) {
      return { recorded: false };
    }

    const evidenceId = createPrefixedId("playbook_evidence");
    const review = await this.deps.reviews?.capture(
      run.playbookId,
      turn.retrieved,
    );
    const updatedRun = await this.deps.store.appendEvidence(run.id, {
      id: evidenceId,
      kind: "assistant_reply",
      stateId: run.currentState,
      observedAt: new Date().toISOString(),
      data: {
        conversationId,
        messageId,
        // The judge only sees this step. Link exact reads to earlier saves
        // without leaking the earlier steps' content into the judge prompt.
        ...(review?.length ? { review } : {}),
        retrieved: turn.retrieved.map(({ entityType, entityId }) => {
          const ref = { entityType, entityId };
          const saved = run.evidence.find(
            (event) =>
              event.kind === "entity_event" &&
              event.stateId &&
              event.stateId !== state.id &&
              event.data["entityType"] === ref.entityType &&
              event.data["entityId"] === ref.entityId,
          );
          return saved ? { ...ref, savedEarlierInRun: true } : ref;
        }),
        reply: content.slice(0, MAX_REPLY_EVIDENCE_CHARACTERS),
      },
    });
    await this.evaluateGateAfterEvidence(updatedRun.id, {
      evidenceId,
      reviewTurn: definition
        ? {
            startedAt: turn.startedAt,
            intent: definition.intent,
            // Only the statuses of revision-verified records opened for this reply.
            statuses: (review ?? []).map(({ entityId, plan }) => ({
              entityId,
              status: plan.status,
            })),
            // List tools can show records without pinning an individual revision.
            readSource:
              turn.toolCalls?.some(
                (call) => call.ok && call.toolName === definition.listTool,
              ) ?? false,
          }
        : undefined,
    });
    return { recorded: true };
  }

  private async evaluateGateAfterEvidence(
    runId: string,
    trigger: GateTrigger,
  ): Promise<void> {
    await this.deps.withRunLock(runId, () =>
      this.evaluateGateAfterEvidenceLocked(runId, trigger),
    );
  }

  private async prepareGateVerdicts(
    run: PlaybookRun,
    state: PlaybookState,
    event: string,
    trigger?: GateTrigger,
  ): Promise<
    | { success: true; gateVerdicts: PlaybookGateVerdict[] }
    | { success: false; error: string }
  > {
    if (!transitionRequiresGateVerdict(state, event)) {
      return { success: true, gateVerdicts: run.gateVerdicts };
    }
    if (hasSatisfiedGateVerdicts(state, run)) {
      return { success: true, gateVerdicts: run.gateVerdicts };
    }

    const evidence = evidenceForState(run, state.id);
    const proofs = state.provenBy;
    // A manual NEXT or a different event must not re-judge old evidence.
    const candidate =
      trigger && evidence.find((item) => item.id === trigger.evidenceId);
    let result: GoalCheckResult;
    try {
      if (proofs?.includes("reply")) {
        if (candidate?.kind !== "assistant_reply")
          return { success: true, gateVerdicts: run.gateVerdicts };
        result = await this.deps.goalCheck.evaluate({
          run,
          state,
          goal: state.doneWhen,
          evidence: [candidate],
          reviewTurn: trigger?.reviewTurn,
        });
      } else if (state.verifyWrite) {
        if (
          !candidate ||
          trigger.playbookStep !== playbookStepKey(run) ||
          !proofs ||
          !matchingWriteProof(proofs, [candidate], run)
        ) {
          return { success: true, gateVerdicts: run.gateVerdicts };
        }
        const entity = trigger.entity;
        if (
          !entity?.content.trim() ||
          entity.id !== candidate.data["entityId"] ||
          entity.entityType !== candidate.data["entityType"]
        ) {
          result = {
            met: false,
            reason: "No matching saved content to verify.",
          };
        } else {
          result = await this.deps.goalCheck.evaluate({
            run,
            state,
            goal: state.doneWhen.slice(1),
            evidence: [candidate],
            written: { content: entity.content, visibility: entity.visibility },
          });
        }
      } else if (proofs?.length) {
        const matched = matchingWriteProof(proofs, evidence, run);
        result = matched
          ? { met: true, reason: `Observed ${matched}.` }
          : { met: false, reason: `Waiting for ${proofs.join(" or ")}.` };
      } else {
        result = await this.deps.goalCheck.evaluate({
          run,
          state,
          goal: state.doneWhen,
          evidence,
        });
      }
    } catch (error) {
      result = {
        met: false,
        reason: `Playbook goal check failed: ${errorMessage(error)}`,
      };
    }

    const gateVerdict: PlaybookGateVerdict = {
      stateId: state.id,
      goal: state.doneWhen,
      met: result.met,
      reason: result.reason,
      evaluatedAt: new Date().toISOString(),
    };
    const nextVerdicts = upsertGateVerdicts(run.gateVerdicts, [gateVerdict]);
    return { success: true, gateVerdicts: nextVerdicts };
  }

  private async evaluateGateAfterEvidenceLocked(
    runId: string,
    trigger: GateTrigger,
  ): Promise<void> {
    const run = await this.deps.store.findById(runId);
    if (run?.status !== "active") return;
    if (this.hasSatisfiedGateForCurrentState(run)) return;
    const playbook = await this.deps.getPlaybook(run.playbookId);
    if (run.playbookVersion !== playbook?.version) return;
    const state = getState(playbook.body, run.currentState);
    if (!state?.doneWhen.length) return;
    const nextTransitions = state.transitions.filter(
      (transition) => transition.event === "NEXT",
    );
    if (nextTransitions.length !== 1) return;

    const result = await this.prepareGateVerdicts(run, state, "NEXT", trigger);
    if (!result.success) return;

    const candidateRun = { ...run, gateVerdicts: result.gateVerdicts };
    if (!hasSatisfiedGateVerdicts(state, candidateRun)) {
      await this.deps.store.upsert(candidateRun);
      return;
    }

    const transitioned = await this.transitionRun(
      candidateRun,
      playbook.body,
      "NEXT",
    );
    if (!transitioned.success) {
      await this.deps.store.upsert(candidateRun);
      return;
    }

    const reachedFinalState = playbook.body.finalStates.includes(
      transitioned.currentState,
    );
    await this.deps.store.upsert({
      ...candidateRun,
      currentState: transitioned.currentState,
      completedStates: appendUnique(
        candidateRun.completedStates,
        candidateRun.currentState,
      ),
      gateVerdicts: transitioned.gateVerdicts,
      ...(reachedFinalState
        ? {
            status: "completed" as const,
            completedAt: new Date().toISOString(),
          }
        : {}),
    });
  }

  private hasSatisfiedGateForCurrentState(run: PlaybookRun): boolean {
    return run.gateVerdicts.some(
      (verdict) => verdict.stateId === run.currentState && verdict.met,
    );
  }
}
