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
import { z } from "@brains/utils/zod";
import {
  ASSISTANT_TURN_METADATA_KEY,
  agentContextPermissionLevelSchema,
  assistantTurnSchema,
  type AssistantTurn,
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
  proofMatchesWrite,
  transitionRequiresGateVerdict,
  type PlaybookWrite,
} from "./run-machine";
import type { RunResolver, TurnTargets } from "./run-resolver";

/** A question to a review, and what the assistant said just before it. */
export interface ReviewRequest {
  request: string;
  precedingMessage?: string | undefined;
}

/** A reply about to be sent, or just saved, and the turn that wrote it. */
interface TurnReply {
  conversationId: string;
  level: z.output<typeof agentContextPermissionLevelSchema>;
  turn: AssistantTurn;
  content: string;
  messageId?: string;
}

// The event's snapshot travels only to this check, never into run history.
interface GateTrigger {
  evidenceId: string;
  /** When the turn behind a saved reply began, to find what it answered. */
  turnStartedAt?: string | undefined;
  reviewTurn?:
    | {
        startedAt: string;
        intent: string;
        readSource: boolean;
        statuses: { entityId: string; status: string }[];
        /** Set for a draft; a saved reply is paired with its saved question. */
        asked?: ReviewRequest;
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
  turnStartedAt?: string | undefined;
  reviewTurn?: GateTrigger["reviewTurn"];
  written?: { content: string; visibility: string };
}

export interface GoalCheckResult {
  met: boolean;
  /** False when the turn did not ask for the outcome, so nothing is missing. */
  requested?: false;
  reason: string;
}

export interface GoalCheck {
  evaluate(input: GoalCheckInput): Promise<GoalCheckResult>;
}

export interface RunEngineDeps {
  store: PlaybookRunStore;
  resolver: Pick<RunResolver, "resolve">;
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

const recordedWriteSchema: z.ZodType<PlaybookWrite> = z.object({
  operation: z.enum(["created", "updated"]),
  entityType: z.string(),
  entityId: z.string(),
});

/** The level of everyone who reads the answer; unstated, it was a visitor. */
const replyLevelSchema = z.object({
  userPermissionLevel: agentContextPermissionLevelSchema.default("public"),
});

function matchingWriteProof(
  proofs: string[],
  evidence: PlaybookRunEvidence[],
  run: PlaybookRun,
): string | undefined {
  const writes = evidence.flatMap(({ kind, stateId, data, observedAt }) => {
    const write = recordedWriteSchema.safeParse(data);
    return kind === "entity_event" &&
      stateId === run.currentState &&
      (!run.stateEnteredAt || observedAt >= run.stateEnteredAt) &&
      write.success
      ? [write.data]
      : [];
  });
  return proofs.find((proof) =>
    writes.some((write) => proofMatchesWrite(proof, write)),
  );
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

/** The runs this turn's successful calls started or looked up by name. */
function turnTargets(turn: AssistantTurn): TurnTargets {
  const calls = (turn.toolCalls ?? []).filter(
    (call) => call.ok && call.toolName === "playbook_manage",
  );
  return {
    started: new Set(calls.flatMap(({ startedRunId }) => startedRunId ?? [])),
    checked: new Set(calls.flatMap(({ checkedRunId }) => checkedRunId ?? [])),
  };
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
    const { entityType, entityId, conversationId, toolCallId } = change;
    const resolved = await this.deps.resolver.resolve({
      kind: "write",
      level: change.userPermissionLevel ?? "public",
      write: { operation, entityType, entityId },
      conversationId,
      runId: change.runId,
      step: change.playbookStep,
    });
    if (resolved.kind !== "one") return { recorded: false };
    const { run } = resolved.found;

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
    const { conversationId, messageId, content } = reply;
    const { userPermissionLevel: level } = replyLevelSchema.parse(
      reply.metadata,
    );
    const judged = await this.judgedReply({
      conversationId,
      level,
      turn: recordedTurn.data,
      content,
      messageId,
    });
    if (!judged) return { recorded: false };
    const updatedRun = await this.deps.store.appendEvidence(
      judged.run.id,
      judged.evidence,
    );
    await this.evaluateGateAfterEvidence(updatedRun.id, {
      evidenceId: judged.evidence.id,
      turnStartedAt: recordedTurn.data.startedAt,
      reviewTurn: judged.reviewTurn,
    });
    return { recorded: true };
  }

  /**
   * What a review's request still needs from a reply nobody has seen. Judged
   * exactly as the saved reply will be, and recorded nowhere: only the saved
   * reply can complete a review.
   */
  public async missingFromDraft(
    draft: Omit<TurnReply, "messageId"> & { asked: ReviewRequest },
  ): Promise<string | undefined> {
    const judged = await this.judgedReply(draft);
    if (!judged?.reviewTurn) return undefined;
    const { run, state, evidence, reviewTurn } = judged;
    const result = await this.deps.goalCheck.evaluate({
      run,
      state,
      goal: state.doneWhen,
      evidence: [evidence],
      reviewTurn: { ...reviewTurn, asked: draft.asked },
    });
    return result.met || result.requested === false ? undefined : result.reason;
  }

  /** The step a reply can prove, with the evidence it would leave there. */
  private async judgedReply(reply: TurnReply): Promise<
    | {
        run: PlaybookRun;
        state: PlaybookState;
        evidence: PlaybookRunEvidence;
        reviewTurn: GateTrigger["reviewTurn"];
      }
    | undefined
  > {
    const { conversationId, messageId, content, level, turn } = reply;
    const resolved = await this.deps.resolver.resolve({
      kind: "reply",
      conversationId,
      level,
      targets: turnTargets(turn),
    });
    if (resolved.kind !== "one") return undefined;
    const { run, guide, state } = resolved.found;
    if (!run.stateEnteredAt) return undefined;
    if (run.stateEnteredAt > turn.startedAt) {
      const startedHere =
        run.currentState === guide?.body.initialState &&
        run.stateEnteredAt === run.startedAt &&
        run.completedStates.length === 0 &&
        turn.toolCalls?.some(
          (call) =>
            call.toolName === "playbook_manage" &&
            call.ok &&
            call.startedRunId === run.id,
        );
      if (!startedHere) return undefined;
    }
    if (!state?.provenBy?.includes("reply")) return undefined;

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
      return undefined;
    }

    const review = await this.deps.reviews?.capture(
      run.playbookId,
      turn.retrieved,
    );
    const evidence: PlaybookRunEvidence = {
      id: createPrefixedId("playbook_evidence"),
      kind: "assistant_reply",
      stateId: run.currentState,
      observedAt: new Date().toISOString(),
      data: {
        conversationId,
        ...(messageId ? { messageId } : {}),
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
    };
    return {
      run,
      state,
      evidence,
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
    };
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
          turnStartedAt: trigger?.turnStartedAt,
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
