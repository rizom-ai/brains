/**
 * Run Events
 *
 * Moves a run on when someone says so: an event sent through playbook_manage,
 * or an action an operator picked on a run's card.
 */

import type { AgentActionRequest, AgentResponse } from "@brains/contracts";
import type { PlaybookState, PlaybookTransition } from "../entity";
import type { ParsedPlaybook } from "../parsed-playbook";
import type { PlaybookRun, PlaybookRunStore } from "../run-store";
import type { ManageCaller, ManageResult } from "./manage-call";
import { appendUnique, type RunEngine } from "./run-engine";
import type { RunLocks } from "./run-locks";
import { getState } from "./run-machine";
import type { CallerLevel, RunRequest, RunResolver } from "./run-resolver";
import {
  sanitizeRunForModelOutput,
  severalOpenRuns,
  type RunStatusReader,
} from "./run-status";
import type { PlaybookStatusResponse } from "./status";

interface RunEventsDeps {
  readonly store: PlaybookRunStore;
  readonly resolver: RunResolver<ParsedPlaybook>;
  readonly runs: RunEngine;
  readonly locks: RunLocks;
  readonly status: RunStatusReader;
  readonly getPlaybook: (
    playbookId: string,
  ) => Promise<ParsedPlaybook | undefined>;
}

export class RunEvents {
  private readonly store: PlaybookRunStore;
  private readonly resolver: RunResolver<ParsedPlaybook>;
  private readonly runs: RunEngine;
  private readonly locks: RunLocks;
  private readonly status: RunStatusReader;
  private readonly getPlaybook: RunEventsDeps["getPlaybook"];

  constructor(deps: RunEventsDeps) {
    this.store = deps.store;
    this.resolver = deps.resolver;
    this.runs = deps.runs;
    this.locks = deps.locks;
    this.status = deps.status;
    this.getPlaybook = deps.getPlaybook;
  }

  async handleSendEvent(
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

  async handleAgentAction(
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
    return this.locks.withRunLock(runId, () =>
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
    const { data } = await this.status.getStatus({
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

function formatActionResponseText(state: PlaybookState | undefined): string {
  if (!state) return "Continuing.";
  return state.prompt ?? `Continuing to ${state.title}.`;
}

function zeroUsage(): AgentResponse["usage"] {
  return { promptTokens: 0, completionTokens: 0, totalTokens: 0 };
}
