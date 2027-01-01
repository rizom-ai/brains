/** @jsxImportSource react */
import { StudioActionStatus } from "./studio-status";
import { Button, NativeSelect, useAction } from "@brains/app-ui-react";
import type { ReactElement } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useStudioApi } from "./studio-api-context";
import { invalidateAfterWorkspaceAction } from "./queries";
import { studioPrincipalId, entityTitle } from "./ui-utils";
import type { EntitySummary as Row } from "./api";
import { peopleOf } from "./project-home-model";
import { ids, workCycle } from "./work-cycle";
import { home as s } from "./project-home.styles";
import { editorClassName as css } from "./studio-editor.styles";
const board = "action-board:board";
function Plan({
  card,
  rows,
  project,
}: {
  card: Row;
  rows: Row[];
  project: string;
}): ReactElement {
  const api = useStudioApi(),
    cache = useQueryClient(),
    principal = studioPrincipalId();
  /** After a failure only a card that was read again is planned anew: it is
   * mounted by its `updated`. */
  const saving = useAction();
  const isShut = saving.running || saving.failure !== undefined;
  const cards = rows.filter(
    (r) =>
      r.entityType === "action-item" &&
      r.id !== card.id &&
      r.frontmatter["status"] !== "dropped",
  );
  const targets = rows.filter(
    (r) =>
      r.entityType === "milestone" && r.frontmatter["status"] !== "cancelled",
  );
  const links = ids(card.frontmatter["dependsOn"]);
  const marker = card.frontmatter["milestone"];
  const current = typeof marker === "string" ? marker : "";
  if (
    links.some((id) => !cards.some((row) => row.id === id)) ||
    (current && !targets.some((m) => m.id === current))
  )
    return (
      <small>
        Some links are unavailable here. Review the original task before
        editing.
      </small>
    );
  return (
    <details>
      <summary className={css("", s.summary)}>Plan my task</summary>
      <form
        className={css("", s.stack)}
        onSubmit={async (e) => {
          e.preventDefault();
          if (isShut || !principal || studioPrincipalId() !== principal) return;
          const data = new FormData(e.currentTarget);
          await saving.run(
            async ({ say }) => {
              const stored = await api.fetchEntity("action-item", card.id);
              if (
                stored.updated !== card.updated ||
                stored.id !== card.id ||
                principal !== studioPrincipalId()
              )
                return {
                  failed: "Task changed. Refresh the project before saving.",
                };
              await api.runWorkspaceAction(board, {
                actionId: "plan",
                input: {
                  id: card.id,
                  project,
                  revision: stored.contentHash,
                  commitment: data.has("commitment"),
                  dependsOn: data.getAll("dependsOn"),
                  milestone: data.get("milestone"),
                },
              });
              const done = "Plan saved.";
              say(done);
              await invalidateAfterWorkspaceAction(cache, board);
              await cache.invalidateQueries({
                queryKey: ["studio", "project-home", principal],
              });
              await cache.invalidateQueries({
                queryKey: ["studio", "briefing-projects", principal],
              });
              return { done };
            },
            {
              // An ambiguous write must be checked against the saved card, never replayed.
              failed:
                "Could not confirm this plan. Refresh and check the task, shared links and dependencies.",
              saying: "Checking task…",
            },
          );
        }}
      >
        <label>
          <input
            type="checkbox"
            name="commitment"
            defaultChecked={card.frontmatter["commitment"] === true}
          />{" "}
          I commit to this task
        </label>
        <label>
          Milestone
          <NativeSelect name="milestone" defaultValue={current}>
            <option value="">None</option>
            {targets.map((m) => (
              <option key={m.id} value={m.id}>
                {entityTitle(m)}
              </option>
            ))}
          </NativeSelect>
        </label>
        {cards.length > 0 && (
          <fieldset>
            <legend>Depends on</legend>
            {cards.map((c) => (
              <div key={c.id}>
                <label>
                  <input
                    type="checkbox"
                    name="dependsOn"
                    value={c.id}
                    defaultChecked={links.includes(c.id)}
                  />
                  {entityTitle(c)}
                </label>
              </div>
            ))}
          </fieldset>
        )}
        <small>
          Changes are visible to readers of this task across its projects. Only
          shared records can be linked.
        </small>
        <Button size="sm" type="submit" disabled={isShut}>
          Save task plan
        </Button>
        <StudioActionStatus inline state={saving.state} />
      </form>
    </details>
  );
}
export function ProjectPlan({
  rows,
  project,
  boardInstalled,
  open,
}: {
  rows: Row[];
  project: string;
  boardInstalled: boolean;
  open: (row: Row) => void;
}): ReactElement {
  const owner = studioPrincipalId() ?? "";
  const today = new Date().toISOString().slice(0, 10);
  const cycle = workCycle(rows, owner, today);
  return (
    <details className={css("", s.section)}>
      <summary className={css("", s.summary)}>
        Timeline & commitments · {cycle.timeline.length} milestones
      </summary>
      {cycle.timeline.map(({ item, cards }) => (
        <div key={item.id} className={css("", s.task)}>
          <strong>{String(item.frontmatter["target"])}</strong> ·{" "}
          <Button variant="ghost" size="sm" onClick={() => open(item)}>
            {entityTitle(item)}
          </Button>{" "}
          · {String(item.frontmatter["status"])} ·{" "}
          {cards.filter((c) => c.frontmatter["status"] === "done").length}/
          {cards.length} linked cards done
        </div>
      ))}
      <h3 className={css("", s.eyebrow)}>Work sequence</h3>
      <p className={css("", s.small)}>
        {cycle.ready.length} without known blockers · {cycle.follow.length} of
        your commitments need attention. Open a task you own to plan it.
      </p>
      {cycle.open.map((card) => {
        const owners = peopleOf(card, "assignedTo");
        const waiting = cycle.waiting.get(card.id);
        return (
          <div className={css("", s.task)} key={card.id}>
            <strong>{entityTitle(card)}</strong>
            {card.frontmatter["commitment"] === true ? " · Committed" : ""}
            <p>
              {waiting
                ? `Waiting on ${waiting.map((c) => (c ? entityTitle(c) : "unavailable card")).join(", ")}`
                : card.frontmatter["status"] === "blocked"
                  ? "Blocked"
                  : "No known blocker"}
            </p>
            {boardInstalled &&
              owners.length === 1 &&
              owners[0] === `user:${owner}` && (
                <Plan
                  key={card.updated}
                  card={card}
                  rows={rows}
                  project={project}
                />
              )}
          </div>
        );
      })}
    </details>
  );
}
