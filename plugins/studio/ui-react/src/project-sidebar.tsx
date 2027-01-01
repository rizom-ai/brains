/** @jsxImportSource react */
import type { ReactElement } from "react";
import { studioWorkspacePath } from "../../src/studio-paths";
import type { EntitySummary as Row } from "./api";
import { overturned, type Progress } from "./project-home-model";
import { home as s } from "./project-home.styles";
import { entry, Link, type Navigate } from "./project-links";
import { Bar } from "./project-progress-bar";
import { editorClassName as css } from "./studio-editor.styles";
import { getStudioRouterBasePath } from "./studio-router";
import { entityTitle } from "./ui-utils";

/** Beside a project's work: its money, what was learned, and its people. */
export function ProjectSidebar({
  project,
  counts,
  money,
  rows,
  memory,
  participants,
  person,
  navigate,
}: {
  /** The value its entries are grouped under. */
  project: string;
  counts: Progress;
  money: Row[];
  rows: Row[];
  /** Whether decisions and insights have a page of their own. */
  memory: boolean | undefined;
  participants: ReadonlySet<string>;
  person: (id: string) => ReactElement;
  navigate: Navigate;
}): ReactElement {
  return (
    <aside className={css("", s.sidebar)}>
      <Bar counts={counts} />
      {[
        { label: "Money", items: money },
        {
          label: "Decided",
          items: rows.filter((row) => row.entityType === "decision"),
        },
        {
          label: "Learned",
          items: rows.filter((row) => row.entityType === "insight"),
        },
        {
          label: "Notes and documents",
          items: rows.filter((row) =>
            ["note", "document"].includes(row.entityType),
          ),
        },
      ].map(({ label, items }) => (
        <section key={label}>
          <h2 className={css("", s.eyebrow)}>{label}</h2>
          {items.length ? (
            items.map((item) => (
              <div
                key={`${item.entityType}:${item.id}`}
                className={css("", s.task)}
              >
                <Link
                  standalone
                  navigate={navigate}
                  to={
                    memory && ["decision", "insight"].includes(item.entityType)
                      ? `${studioWorkspacePath(getStudioRouterBasePath(), "conversation-memory:memory")}?${new URLSearchParams({ project, selected: item.id, ...(overturned(item) && { standing: "all" }) })}`
                      : entry(item)
                  }
                >
                  {overturned(item) ? (
                    <>
                      <s>{entityTitle(item)}</s> · Overturned
                    </>
                  ) : (
                    entityTitle(item)
                  )}
                </Link>
              </div>
            ))
          ) : (
            <p className={css("", s.small)}>None yet</p>
          )}
        </section>
      ))}
      <section className={css("", s.stack)}>
        <h2 className={css("", s.eyebrow)}>People</h2>
        <div className={css("", s.line)}>{[...participants].map(person)}</div>
      </section>
    </aside>
  );
}
