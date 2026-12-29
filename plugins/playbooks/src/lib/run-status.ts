/**
 * Run Status
 *
 * What a status, start or event call is told of a run: the run itself, its
 * guide and current step, the events it can take, and the other runs in scope.
 */

import type { ActionsCard } from "@brains/contracts";
import type { PlaybookTransition } from "../entity";
import type { ParsedPlaybook } from "../parsed-playbook";
import type { PlaybooksConfig } from "../playbooks-config";
import type { PlaybookRun } from "../run-store";
import { stateForAgent } from "./render";
import {
  getBlockedTransitions,
  getState,
  getValidTransitions,
} from "./run-machine";
import type { ResolvedRun, RunRequest, RunResolver } from "./run-resolver";
import {
  playbookStatusResponseSchema,
  type PlaybookRunSummary,
  type PlaybookStatusResponse,
  type PlaybookSummary,
} from "./status";

interface RunStatusReaderDeps {
  readonly config: PlaybooksConfig;
  readonly resolver: RunResolver<ParsedPlaybook>;
  readonly getPlaybook: (
    playbookId: string,
  ) => Promise<ParsedPlaybook | undefined>;
}

export class RunStatusReader {
  private readonly config: PlaybooksConfig;
  private readonly resolver: RunResolver<ParsedPlaybook>;
  private readonly getPlaybook: RunStatusReaderDeps["getPlaybook"];

  constructor(deps: RunStatusReaderDeps) {
    this.config = deps.config;
    this.resolver = deps.resolver;
    this.getPlaybook = deps.getPlaybook;
  }

  async getStatus(
    input: Omit<Extract<RunRequest, { kind: "status" }>, "kind">,
  ): Promise<{ data: PlaybookStatusResponse; outdated: boolean }> {
    const resolved = await this.resolver.resolve({ kind: "status", ...input });
    if (resolved.kind === "several")
      throw new Error(severalOpenRuns(resolved.found));
    const found = resolved.kind === "one" ? resolved.found : undefined;
    const activeRun = found?.run;
    if (input.runId && !activeRun && input.runId !== input.playbookId)
      throw new Error(`Playbook run not found: ${input.runId}`);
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
}

export function severalOpenRuns(found: ResolvedRun<ParsedPlaybook>[]): string {
  const guides = found.map(({ run }) => run.playbookId).join(", ");
  return `Several guides are open in this conversation: ${guides}. Name the one meant by its playbookId, or by its runId for an event.`;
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

/** Event names, once each; the transitions themselves live in currentState. */
function eventNames(transitions: PlaybookTransition[]): string[] {
  return [...new Set(transitions.map((transition) => transition.event))];
}

export function summarizeRun(run: PlaybookRun): PlaybookRunSummary {
  return {
    id: run.id,
    playbookId: run.playbookId,
    currentState: run.currentState,
    status: run.status,
  };
}

/** The run without its unread XState snapshot, with evidence reduced to references. */
export function sanitizeRunForModelOutput({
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
