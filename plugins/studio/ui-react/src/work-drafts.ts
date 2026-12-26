import type { EntitySummary as Row } from "./api";
import { entityTitle } from "./ui-utils";
import { coordination } from "./project-coordination";
import { projectProgress } from "./project-home-model";
import type { WorkProject } from "./work-cycle";
export type WorkType = "assignment" | "milestone" | "review" | "playbook";
export type ReviewKind =
  "meeting" | "retrospective" | "pulse" | "planning" | "decision" | "progress";
export function workHeader(
  type: WorkType,
  title: string,
  visibility: "shared" | "restricted",
  date: string,
  brief?: Row,
  kind: ReviewKind = "progress",
): Record<string, unknown> {
  if (type === "playbook")
    return {
      title,
      status: "draft",
      visibility: "restricted",
      audience: "admin",
    };
  const fields: Record<string, unknown> = {
    title,
    visibility,
    ...(type === "assignment"
      ? { status: "proposed", ...(date && { dueDate: date }) }
      : type === "milestone"
        ? { status: "planned", target: date }
        : { kind, status: "draft", ...(date && { periodEnd: date }) }),
  };
  if (brief) {
    const { grouping, value } = brief.frontmatter;
    if (
      typeof grouping !== "string" ||
      !/^[a-z][a-z0-9-]*$/.test(grouping) ||
      grouping in fields ||
      typeof value !== "string" ||
      !value.trim()
    )
      throw new Error("Invalid grouping");
    fields[grouping] = [value];
  }
  return fields;
}
// No record text becomes an instruction. The existing playbook engine requires a write receipt.
export const reviewGuide: string = `Review project progress using only current, readable records. Never reuse a prior approval.

## Check progress

Ask which projects and dates to review. Summarize completed work, risks, decisions and unresolved commitments without changing anything.

Done when:

- The user has a draft to check.

## Review the record

Show the exact title, audience and body. Ask for confirmation before proposing creation of a review with kind pulse and status draft. Do not send messages or change responsibilities.

Done when:

- Created: review

## Finish

Link the saved review and distinguish proposals from completed actions.`;
function line(row: Row): string {
  return entityTitle(row).replace(/\s+/g, " ").slice(0, 200);
}
export function teamPulse(projects: WorkProject[], today: string): string {
  const day = 86400000,
    until = Date.parse(today) + day;
  const recent = (row: Row): boolean => {
    const at = Date.parse(row.updated);
    return at >= until - 7 * day && at < until;
  };
  const list = (label: string, rows: Row[]): string =>
    `${label}: ${rows.length ? rows.slice(0, 5).map(line).join("; ") + (rows.length > 5 ? ` (+${rows.length - 5} more)` : "") : "none visible"}`;
  return [
    `Seven days through ${today} UTC · visible work`,
    ...projects.map(({ brief, rows }) => {
      const progress = projectProgress(rows),
        report = coordination(rows, today);
      return [
        line(brief),
        `Open: ${progress.todo.length + progress.doing.length + progress.blocked.length} · Unclaimed: ${report.unclaimed}`,
        list("Done cards updated this week", progress.done.filter(recent)),
        list(
          "Current risks",
          report.risks.map((r) => r.card),
        ),
        list(
          "Current decisions updated this week",
          report.decisions.map((d) => d.decision).filter(recent),
        ),
        list(
          "Decisions without visible follow-through",
          report.decisions
            .filter((d) => !d.cards.length)
            .map((d) => d.decision),
        ),
        list(
          "Assignments for review",
          rows.filter(
            (r) =>
              r.entityType === "assignment" &&
              r.frontmatter["status"] === "in-review",
          ),
        ),
      ].join("\n");
    }),
  ].join("\n\n");
}
