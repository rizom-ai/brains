/** @jsxImportSource react */
import type { ReactElement } from "react";
import type { EntitySummary as Row, StudioMember } from "./api";
import {
  peopleOf,
  projectNextStep,
  projectProgress,
  text,
} from "./project-home-model";
import { home as s } from "./project-home.styles";
import { Link, projectUrl, type Navigate } from "./project-links";
import { Bar } from "./project-progress-bar";
import { editorClassName as css } from "./studio-editor.styles";
import { entityTitle } from "./ui-utils";

const COLUMNS = [
  { phase: "planned", label: "Planned" },
  { phase: "active", label: "Active" },
  { phase: "completed", label: "Completed" },
] as const;

/** The projects by how far they are; the phase is set on the project's page. */
export function ProjectBoard(props: {
  projects: readonly { brief: Row; rows: Row[] }[];
  roster: readonly StudioMember[];
  navigate: Navigate;
}): ReactElement {
  const nameOf = (id: string): string =>
    props.roster.find((member) => `user:${member.id}` === id)?.name ??
    (id.startsWith("user:") ? "A team member" : id);
  return (
    <div className={css("", s.board)}>
      {COLUMNS.map(({ phase, label }) => {
        const projects = props.projects.filter(
          ({ brief }) => text(brief, "phase") === phase,
        );
        return (
          <section
            key={phase}
            className={css("", s.column)}
            aria-label={label}
            data-project-phase={phase}
          >
            <h2 className={css("", s.eyebrow)}>
              {label} · {projects.length}
            </h2>
            {projects.length === 0 && <p className={css("", s.small)}>None.</p>}
            {projects.map(({ brief, rows }) => {
              const carriers = peopleOf(brief, "carrier").map(nameOf);
              const next = projectNextStep(brief, rows);
              return (
                <article key={brief.id} className={css("", s.card)}>
                  <strong>
                    <Link to={projectUrl(brief.id)} navigate={props.navigate}>
                      {entityTitle(brief)}
                    </Link>
                  </strong>
                  <p className={css("", s.small)}>
                    {carriers.length > 0
                      ? `Carried by ${carriers.join(", ")}`
                      : "Without a carrier"}
                  </p>
                  {next && <p className={css("", s.small)}>{next.step}</p>}
                  <Bar counts={projectProgress(rows)} />
                </article>
              );
            })}
          </section>
        );
      })}
    </div>
  );
}
