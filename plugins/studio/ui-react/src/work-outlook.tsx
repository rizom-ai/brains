/** @jsxImportSource react */
import type { ReactElement } from "react";
import { useState } from "react";
import type { EntitySummary as Row } from "./api";
import { entityTitle } from "./ui-utils";
import { eventGuide, nextWork, priorities } from "./next-work";
import type { WorkProject } from "./work-cycle";
import { WorkDraft } from "./work-draft";
import { home as s } from "./project-home.styles";
import { editorClassName as css } from "./studio-editor.styles";
const labels = {
  cycle: "Circular link · check the plan",
  unknown: "Missing or dropped prerequisite",
  sequence: "A prerequisite is due later than this task",
  blocked: "A prerequisite is blocked",
  waiting: "Waiting on earlier work",
  limited: "Long dependency chain · review manually",
};
export function WorkOutlook({
  rows,
  link,
}: {
  rows: Row[];
  link: (row: Row) => ReactElement;
}): ReactElement {
  const [opened, expand] = useState(false);
  return (
    <details onToggle={(e) => expand(e.currentTarget.open)}>
      <summary className={css("", s.summary)}>What to do next</summary>
      {opened && <Steps rows={rows} link={link} />}
    </details>
  );
}
function Steps({
  rows,
  link,
}: {
  rows: Row[];
  link: (row: Row) => ReactElement;
}): ReactElement {
  const { chains, released, memory, atRisk } = nextWork(
    rows,
    new Date().toISOString().slice(0, 10),
  );
  const reviews = rows.filter(
    (r) =>
      r.entityType === "assignment" && r.frontmatter["status"] === "in-review",
  );
  return (
    <div className={css("", s.stack)}>
      <strong>Deadline signals · {atRisk.length}</strong>
      <p className={css("", s.small)}>
        A prerequisite is due later, or the task is due within seven days and is
        blocked, waiting or unchanged for a week. These are warnings, not
        predictions of failure.
      </p>
      {atRisk.map((card) => (
        <div key={card.id}>
          {link(card)} · due {String(card.frontmatter["dueDate"])} · last change{" "}
          {card.updated.slice(0, 10)}
        </div>
      ))}
      {chains.map(({ card, path, risk }) => (
        <div className={css("", s.task)} key={card.id}>
          <strong>{labels[risk]}</strong>
          {path.map((r, i) => (
            <div key={i}>
              {i ? "Needs " : ""}
              {link(r)} · {String(r.frontmatter["status"])}{" "}
              {typeof r.frontmatter["dueDate"] === "string"
                ? `· ${r.frontmatter["dueDate"]}`
                : ""}
            </div>
          ))}
        </div>
      ))}
      {released.map((card) => (
        <div key={card.id}>
          Prerequisites done · consider starting {link(card)}
        </div>
      ))}
      {reviews.map((r) => (
        <div key={r.id}>Review the result · {link(r)}</div>
      ))}
      {!chains.length &&
        !released.length &&
        !reviews.length &&
        !atRisk.length && <p>No handoffs or deadline signals visible.</p>}
      {atRisk.length > 0 && (
        <WorkDraft
          type="playbook"
          label="Prepare recovery playbook"
          initial="Review deadline conflicts"
          body={eventGuide("risk")}
        />
      )}
      {released.length > 0 && (
        <WorkDraft
          type="playbook"
          label="Prepare handover playbook"
          initial="Coordinate unblocked work"
          body={eventGuide("release")}
        />
      )}
      {reviews.length > 0 && (
        <WorkDraft
          type="playbook"
          label="Prepare acceptance playbook"
          initial="Check delegated outputs"
          body={eventGuide("review")}
        />
      )}
      <strong>Project memory · {memory.length}</strong>
      <p className={css("", s.small)}>
        Current decisions and lessons in this project. Only explicitly sourced
        tasks are shown as outcomes.
      </p>
      {memory.map(({ record, outcomes }) => (
        <div
          key={`${record.entityType}:${record.id}`}
          className={css("", s.task)}
        >
          {link(record)} · {record.entityType} · {record.updated.slice(0, 10)}
          {outcomes.map((c) => (
            <div key={c.id}>
              {link(c)} · {String(c.frontmatter["status"])}
            </div>
          ))}
        </div>
      ))}
    </div>
  );
}
export function Alignment({
  projects,
}: {
  projects: WorkProject[];
}): ReactElement {
  const goals = priorities(projects);
  return (
    <details>
      <summary className={css("", s.summary)}>
        Goals and outcomes · {goals.length} open milestones
      </summary>
      <div className={css("", s.stack)}>
        <p className={css("", s.small)}>
          Use the same milestone across projects for a shared outcome. Only
          visible, explicitly linked tasks count.
        </p>
        {goals.map(({ item, briefs, cards }) => {
          const done = cards.filter(
            (c) => c.frontmatter["status"] === "done",
          ).length;
          return (
            <div key={item.id} className={css("", s.task)}>
              <strong>
                {entityTitle(item)} · {String(item.frontmatter["target"])}
              </strong>
              {briefs.map((brief) => (
                <p key={brief.id}>
                  {entityTitle(brief)} ·{" "}
                  {String(brief.frontmatter["goal"] ?? "")}
                </p>
              ))}
              <p>
                {!cards.length
                  ? "No visible linked work · check the plan"
                  : done === cards.length
                    ? "All linked tasks done · check acceptance"
                    : `${done} of ${cards.length} linked tasks done`}
              </p>
            </div>
          );
        })}
        {projects
          .filter(
            (p) =>
              p.brief.frontmatter["phase"] === "active" &&
              !goals.some((g) => g.briefs.includes(p.brief)),
          )
          .map(({ brief }) => (
            <p key={brief.id}>
              {entityTitle(brief)} · {String(brief.frontmatter["goal"] ?? "")} ·
              no visible open milestone
            </p>
          ))}
      </div>
    </details>
  );
}
