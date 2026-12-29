/**
 * Agent Context
 *
 * What the model is told of a conversation's guides before it answers: the
 * open ones, what an approval just led to, or the review last finished here.
 */

import type { AgentContextItem } from "@brains/contracts";
import type { ParsedPlaybook } from "../parsed-playbook";
import { renderAgentContextItem, renderChangedGuide } from "./render";
import type { ReviewComparisonReader } from "./review-comparison";
import { playbookStepKey } from "./run-machine";
import type {
  CallerLevel,
  ResolvedRun,
  RunResolution,
  RunResolver,
} from "./run-resolver";

export function runsOf(
  resolved: RunResolution<ParsedPlaybook>,
): ResolvedRun<ParsedPlaybook>[] {
  if (resolved.kind === "none") return [];
  return resolved.kind === "one" ? [resolved.found] : resolved.found;
}

export function contextItem(
  { run, guide, state, outdated }: ResolvedRun<ParsedPlaybook>,
  reviews: Pick<ReviewComparisonReader, "definitions">,
): AgentContextItem | undefined {
  if (!guide) return undefined;
  const playbookTitle = guide.entity.metadata.title;
  if (outdated) return renderChangedGuide(run, playbookTitle);
  if (!state) return undefined;
  return renderAgentContextItem({
    run,
    body: guide.body,
    state,
    playbookTitle,
    reviewProgressExample: reviews.definitions.get(run.playbookId)
      ?.progressExample,
  });
}

export async function completedReviewItems(
  resolver: RunResolver<ParsedPlaybook>,
  reviews: Pick<ReviewComparisonReader, "definitions">,
  conversationId: string,
  level: CallerLevel,
): Promise<AgentContextItem[]> {
  const resolved = await resolver.resolve({
    kind: "status",
    conversationId,
    level,
  });
  if (resolved.kind !== "one") return [];
  const { run: last } = resolved.found;
  const review = reviews.definitions.get(last.playbookId);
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

/** What the approval just saved leads to: the run its write reached last. */
export function confirmationItems(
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
