import type { EntitySummary as Row } from "./api";
import {
  activeCards,
  overturned,
  peopleOf,
  projectProgress,
} from "./project-home-model";

/** The Board links a card to an active decision the whole team reads, only. */
export function linkableDecision({ frontmatter }: Row): boolean {
  return (
    frontmatter["status"] === "active" && frontmatter["visibility"] === "shared"
  );
}

interface Report {
  load: Map<string, number>;
  unclaimed: number;
  risks: { card: Row; reasons: string[] }[];
  decisions: { decision: Row; cards: Row[] }[];
}
export function coordination(rows: Row[], today: string): Report {
  const report: Report = {
    load: new Map(),
    unclaimed: 0,
    risks: [],
    decisions: [],
  };
  const progress = projectProgress(rows);
  const { done } = progress;
  const open = activeCards(rows, progress);
  const day = 86400000;
  const now = Date.parse(today);
  for (const card of open) {
    const { dueDate, status } = card.frontmatter;
    const owners = new Set(peopleOf(card, "assignedTo"));
    const reasons: string[] = [];
    if (status === "blocked") reasons.push("Blocked");
    if (typeof dueDate === "string") {
      const delta = Date.parse(dueDate) - now;
      if (delta < 0) reasons.push("Overdue");
      else if (delta <= 7 * day) reasons.push("Due within 7 days");
    }
    if (!owners.size) {
      report.unclaimed++;
      reasons.push("Unclaimed");
    }
    if (now - Date.parse(card.updated) >= 14 * day)
      reasons.push("No update for 14 days");
    if (reasons.length) report.risks.push({ card, reasons });
    for (const owner of owners)
      report.load.set(owner, (report.load.get(owner) ?? 0) + 1);
  }
  const links = new Map<string, Row[]>();
  for (const card of [...open, ...done]) {
    const { sourceEntityType, sourceEntityId } = card.frontmatter;
    if (sourceEntityType !== "decision" || typeof sourceEntityId !== "string")
      continue;
    const cards = links.get(sourceEntityId) ?? [];
    cards.push(card);
    links.set(sourceEntityId, cards);
  }
  for (const decision of rows)
    if (decision.entityType === "decision" && !overturned(decision))
      report.decisions.push({ decision, cards: links.get(decision.id) ?? [] });
  return report;
}
