/** @jsxImportSource react */
import { Button, Textarea } from "@brains/app-ui-react";
import { useState, type ReactElement } from "react";
import { useQueryClient } from "@tanstack/react-query";
import type { EntityDetail, EntitySummary as Row, StudioMember } from "./api";
import { useStudioApi } from "./studio-api-context";
import { entityTitle, studioPrincipalId } from "./ui-utils";
import { Alignment } from "./work-outlook";
import { WorkDraft } from "./work-draft";
import { acrossProjects, type WorkProject } from "./work-cycle";
import { teamPulse, reviewGuide } from "./work-drafts";
import { home as s } from "./project-home.styles";
import { editorClassName as css } from "./studio-editor.styles";
export function TeamPulse({
  projects,
  roster,
}: {
  projects: WorkProject[];
  roster: StudioMember[];
}): ReactElement {
  const today = new Date().toISOString().slice(0, 10);
  const overview = acrossProjects(projects);
  const pulse = teamPulse(projects, today);
  return (
    <details className={css("", s.section)}>
      <summary>
        Team pulse · {overview.open} distinct open cards across{" "}
        {projects.length} projects
      </summary>
      <p className={css("", s.small)}>
        Rolling seven days. Only work you can see. A shared card is counted once
        above. These overlaps are not estimates of availability.
      </p>
      <Alignment projects={projects} />
      {overview.shared.map(({ card, projects: briefs }) => (
        <p key={card.id}>
          <strong>{entityTitle(card)}</strong> ·{" "}
          {briefs.map((b) => entityTitle(b)).join(" / ")}
        </p>
      ))}
      {roster.map((m) => {
        const involved = overview.owners.get(`user:${m.id}`);
        if (!involved || involved.size < 2) return null;
        return (
          <p key={m.id}>
            {m.name} ·{" "}
            {projects
              .filter((p) => involved.has(p.brief.id))
              .map((p) => entityTitle(p.brief))
              .join(" / ")}
          </p>
        );
      })}
      {pulse.split("\n\n").map((block, index) => (
        <div key={index} className={css("", s.task)}>
          {block
            .split("\n")
            .map((line, i) =>
              i === 0 ? (
                <strong key={i}>{line}</strong>
              ) : (
                <div key={i}>{line}</div>
              ),
            )}
        </div>
      ))}
      <div className={css("", s.stack)}>
        <WorkDraft
          type="review"
          kind="pulse"
          date={today}
          label="Review weekly pulse"
          initial={`Team pulse · ${today}`}
          body={pulse}
        />
        <WorkDraft
          type="playbook"
          label="Make a review playbook"
          initial="Weekly team review"
          body={reviewGuide}
        />
      </div>
    </details>
  );
}
export function LivingBrief({
  brief,
  rows,
}: {
  brief: Row;
  rows: Row[];
}): ReactElement {
  const api = useStudioApi(),
    principal = studioPrincipalId(),
    cache = useQueryClient();
  const [base, set] = useState<EntityDetail>();
  const [message, tell] = useState("");
  const [text, edit] = useState("");
  async function prepare(): Promise<void> {
    if (!principal) return;
    tell("Checking the brief…");
    try {
      const fresh = await api.fetchEntity("project", brief.id);
      if (
        fresh.updated !== brief.updated ||
        fresh.id !== brief.id ||
        principal !== studioPrincipalId()
      ) {
        tell("Refresh the project before reviewing.");
        return;
      }
      set(fresh);
      edit(teamPulse([{ brief, rows }], new Date().toISOString().slice(0, 10)));
      tell("");
    } catch {
      // No stale fallback for a private brief.
      tell("Could not open the latest brief.");
    }
  }
  if (!base)
    return (
      <div>
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={!!message}
          onClick={() => void prepare()}
        >
          Suggest brief update
        </Button>
        <small role="status">{message}</small>
      </div>
    );
  return (
    <form
      className={css("", s.stack)}
      onSubmit={async (e) => {
        e.preventDefault();
        if (
          message ||
          !text.trim() ||
          !principal ||
          principal !== studioPrincipalId()
        )
          return;
        tell("Saving…");
        try {
          await api.updateEntity({
            entityType: "project",
            id: base.id,
            baseContentHash: base.contentHash,
            frontmatter: base.frontmatter,
            body: [base.body.trimEnd(), text.trim()]
              .filter(Boolean)
              .join("\n\n"),
          });
          tell("Appended to brief.");
          await cache.invalidateQueries({
            queryKey: ["studio", "project-home", principal],
          });
        } catch {
          // The brief may have changed or the save may already have landed.
          tell(
            "Check the latest brief before trying again. Your draft remains here.",
          );
        }
      }}
    >
      <strong>Proposed addition · {entityTitle(brief)}</strong>
      <p>
        Remove details that not everyone reading this brief should see. This
        adds to the instructions, not the goal or ownership.
      </p>
      <Textarea
        aria-label="Suggested addition"
        rows={8}
        value={text}
        disabled={!!message}
        onChange={(e) => edit(e.target.value)}
      />
      <label>
        <input type="checkbox" required /> I checked this text for all readers
        of this brief.
      </label>
      <div className={css("", s.line)}>
        <Button type="submit" size="sm" disabled={!!message || !text.trim()}>
          Append to brief
        </Button>
        <Button
          type="button"
          variant="ghost"
          disabled={message === "Saving…"}
          onClick={() => {
            set(undefined);
            tell("");
          }}
        >
          Close
        </Button>
      </div>
      <small role="status">{message}</small>
    </form>
  );
}
