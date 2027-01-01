/**
 * Render
 *
 * Operator/agent-facing text for playbook runs: the active-playbook agent
 * context item and the plugin's registered instructions. Pure functions
 * over run/playbook data — store lookups stay in the plugin and results
 * are passed in.
 */

import type { AgentContextItem } from "@brains/contracts";
import type { PlaybookBody, PlaybookState } from "../entity";
import type { PlaybookRun } from "../run-store";
import {
  formatTransition,
  formatVerifierStatus,
  playbookStepKey,
  getBlockedTransitions,
  getValidTransitions,
} from "./run-machine";

/** Neither the reply proof nor its automatic NEXT is an event the agent can send. */
export function stateForAgent(state: PlaybookState): PlaybookState {
  const { provenBy, ...visible } = state;
  if (!provenBy?.includes("reply") || !state.doneWhen.length) return state;
  return {
    ...visible,
    transitions: state.transitions.filter(({ event }) => event !== "NEXT"),
  };
}

/** Only the saved reply can establish the outcome, never the preceding read. */
export const reviewDeliveryGuidance =
  "When delivering a review, lead with one specific first move and what it enables, or explain why there's no choice left. Don't announce the review's status in that answer: completion is checked after you reply.";

/** An open run whose guide was edited can only be closed or started over. */
export const changedGuideGuidance =
  "This guide changed after the run began, so the run can't continue or finish. Say that the guide changed when they ask about it or want to continue, and offer to start again. If they want to go on, call start for the same guide: it replaces this run.";

export function renderChangedGuide(
  run: PlaybookRun,
  playbookTitle: string,
): AgentContextItem {
  return {
    id: run.id,
    source: "active-playbook",
    title: `${playbookTitle} (changed)`,
    content: `${playbookTitle}, playbookId ${run.playbookId}, is open in the background. ${changedGuideGuidance} Until then answer the latest request only and don't bring the guide up.`,
    provenance: { playbookId: run.playbookId, runId: run.id },
  };
}

export function renderAgentContextItem(input: {
  run: PlaybookRun;
  body: PlaybookBody;
  state: PlaybookState;
  playbookTitle: string;
  reviewProgressExample?: string | undefined;
}): AgentContextItem {
  const { run, body, playbookTitle } = input;
  const state = stateForAgent(input.state);

  const allValidTransitions = getValidTransitions(run, body, state);
  const validTransitions = allValidTransitions.filter(
    (transition) => transition.operatorAction !== true,
  );
  const operatorActions = allValidTransitions.filter(
    (transition) => transition.operatorAction === true,
  );
  const blockedTransitions = getBlockedTransitions(run, body, state);
  const validEvents = validTransitions
    .map((transition) => formatTransition(transition))
    .join("\n");
  const operatorActionEvents = operatorActions
    .map((transition) => formatTransition(transition))
    .join("\n");
  const blockedEvents = blockedTransitions
    .map((transition) => formatTransition(transition))
    .join("\n");
  const doneWhen = state.doneWhen
    .map((condition) => `- ${condition}`)
    .join("\n");
  const completedStates = run.completedStates
    .map((stateId) => `- ${stateId}`)
    .join("\n");
  const requiredDetails = state.requiredDetails
    .map((detail) => `- ${detail}`)
    .join("\n");
  const goalStatus = formatVerifierStatus(run, state);
  const checksReply = input.state.provenBy?.includes("reply");
  const writeApproval =
    state.verifyWrite && run.status === "active"
      ? {
          step: playbookStepKey(run),
          // Approval submits this write for checking. It doesn't promise completion.
          label: `Save for “${playbookTitle}”`,
          targets: (state.provenBy ?? []).flatMap((proof) => {
            const [operation, entityType, id] = proof.split(":");
            if (!entityType) return [];
            const target = { entityType, ...(id && id !== "*" ? { id } : {}) };
            return [
              ...(operation !== "updated"
                ? [{ ...target, toolName: "system_create" as const }]
                : []),
              ...(operation !== "created"
                ? [{ ...target, toolName: "system_update" as const }]
                : []),
            ];
          }),
        }
      : undefined;
  // A pending review isn't an instruction to inspect records on every turn.
  // Load the procedure on resumption instead. Guides with a prompt,
  // choice or write still need the full handoff below.
  const review =
    run.status === "active" &&
    checksReply &&
    !state.prompt &&
    !state.transitions.length &&
    !state.requiredDetails.length &&
    !writeApproval &&
    input.reviewProgressExample;
  const guidance = [
    "Answer the person's actual request first. A side question or a revision is not a choice about the guide. On those turns don't repeat the pending question or offer to save again. Resume when they return to the task.",
    "When they ask to change one part of a draft, give only the revised part. Leave the rest alone unless they ask to see the whole thing.",
    "Use details already supplied for this task, including corrections. Don't redo completed work or guess personal details from other records. If essential information is missing, ask for one thing at a time. If they explicitly lack the input, help them think it through without calling tools.",
    "Do not mention raw playbook state IDs to the operator or name tools. Describe the work itself. Report progress only when asked.",
    "Use domain tools for requested work, even alongside a guide action. For retrieval use system_get or system_search in this turn. Never publish without an explicit request and confirmation.",
    "For playbook_manage action=send-event, pass fromState set to the current state id and omit runId unless asked to disambiguate. Send EXIT_PLAYBOOK only on an explicit request to end the entire guide.",
    validTransitions.length === 1 &&
      "When they accept the one available continuation or provide what its target needs, send that event before doing the next task. Don't restart the guide.",
    validTransitions.length > 1 &&
      "If several continuations fit, ask which they want. Use the selected label, not a guess.",
    operatorActions.length > 0 &&
      "Operator actions require an explicit choice. A generic yes, next or continue is not a choice. Match the label to its event; don't ask for a code or make a separate edit just because they chose an action.",
    operatorActions.some(({ event }) => event === "SKIP") &&
      `When they explicitly decline this optional task or ask to skip it, call playbook_manage with action=send-event, event=SKIP, fromState=${state.id} before acknowledging. No write is needed. 'Not yet' leaves it open.`,
    allValidTransitions.length > 0 &&
      "Use the state returned by the event. If the guide is complete, acknowledge the user's latest choice briefly and don't revisit earlier questions. Otherwise ask only for missing information or do the requested work now.",
    blockedTransitions.length > 0 &&
      "Blocked events are not valid events; do not call playbook_manage action=send-event with a blocked event.",
    checksReply &&
      "Deliver the result in chat. Asked to turn something into a post, an article or an outline, write it out in the reply without calling system_create or system_generate, unless they ask to save it. If this step asks you to offer a choice after the result, include it once in the same reply, separate from the work. The guide advances automatically when your reply meets the outcome. Don't call playbook_manage to advance or check your work.",
    !checksReply &&
      blockedTransitions.length > 0 &&
      "For gated durable states, operator-provided details are not enough to send NEXT; first complete the required system_create/system_update/system_delete action or use existing current-run evidence that the Done When condition has already been met.",
    !checksReply &&
      "If a write may have advanced the guide, refresh status before continuing. Never send an extra NEXT. With partial information, do not call unrelated durable mutation tools such as system_create or system_update.",
  ].filter(Boolean);

  return {
    id: run.id,
    source: "active-playbook",
    ...(writeApproval ? { writeApproval } : {}),
    title: review ? playbookTitle : `${playbookTitle} — state: ${state.title}`,
    content: review
      ? `${playbookTitle} is unfinished. Follow the latest request.
Answer separate advice questions directly, without review tools, lookups or mentioning this review. A scope change alone needs just acknowledgment. Respect exclusions. Exit only on explicit request.
For a factual lookup, open the relevant record by verified ID or find it in an unfiltered list. Look for notes on the records being discussed. Don't guess project or status.
For progress or a recap (“Where were we?”), check status only. Say where you left off and what's undecided, without step titles, new research or recommendations. Stop there. For a simple completion question adapt “${review}” to actual progress and the person's language.
Only when asked to resume or deliver a review, get that review's instructions from status with its playbookId and refresh its live list. A request to finish lifts an earlier pause on that review. Deliver the result in chat without an event. No edits doesn't mean no advice.
${reviewDeliveryGuidance} For ${playbookTitle}:
${doneWhen}`
      : `Current playbook: ${playbookTitle}
Purpose: ${body.purpose}
Run ID: ${run.id}
Current state title: ${state.title}
Current state id (tool use only): ${state.id}
${state.prompt ? `Operator-facing prompt: ${state.prompt}\n` : ""}
${guidance.join("\n")}

Completed states:
${completedStates || "- none"}

State instructions:
${state.instructions.map((instruction) => `- ${instruction}`).join("\n")}

Required details:
${requiredDetails || "- none"}

Done when:
${doneWhen || "- none"}

Goal status:
${goalStatus}

Valid continuation events:
${validEvents || "- none"}

Available operator actions:
${operatorActionEvents || "- none"}

Blocked events:
${blockedEvents || "- none"}`,
    provenance: {
      playbookId: run.playbookId,
      runId: run.id,
      currentState: run.currentState,
      validEvents: validTransitions.map((transition) => transition.event),
      operatorActions: operatorActions.map((transition) => transition.event),
    },
  };
}

export function buildInstructions(
  lifecycle: Record<string, { playbookId: string; trigger: string }>,
): string {
  const lifecycleSummary = Object.entries(lifecycle)
    .map(
      ([id, config]) =>
        `- ${id}: playbookId=${config.playbookId}, trigger=${config.trigger}`,
    )
    .join("\n");

  return `When the operator asks to start a configured playbook or lifecycle, call playbook_manage action=start with the configured playbookId and lifecycle before continuing. If the operator names a playbook by title and no configured lifecycle entry is listed below, still call playbook_manage action=start with the stable slug/id form when known instead of claiming the playbook is unavailable without trying the tool.
When starting a guide without a scripted opening, begin the work or ask for the missing input. Don't announce that the guide is active or name the step.
Only the latest user message can request a new run. After giving a recommendation, never restart the guide to discuss a hypothetical, change an owner or deadline, or carry out the decision. Use the domain tools directly for the requested work.
Use an active playbook to guide the requested work, not to redirect the conversation. Answer questions and revisions on their own terms. A pending step is not a reason to end every reply with a question.
For progress questions about the guide itself (where we left off, what step is next, whether setup is done), check playbook_manage action=status before answering. Use its run status/current state as source of truth. Asking what to do first about a separate subject is not a progress question. If the operator merely says to continue but explicitly lacks required input, ask for it directly without tools.
A playbook event does not replace ordinary domain tools requested in the same operator message; if the operator also asks to find, show, retrieve, save, create, update, or transform something, call the relevant non-playbook tool before the final answer.
Do not publish content unless the operator explicitly asks and confirms the publishing action.

Configured lifecycle playbooks:
${lifecycleSummary || "- none"}`;
}
