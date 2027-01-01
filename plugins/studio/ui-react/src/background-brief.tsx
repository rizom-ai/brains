/** @jsxImportSource react */
import { StudioStatus } from "./studio-status";
import { Button, Input, NativeSelect } from "@brains/app-ui-react";
import { useQuery } from "@tanstack/react-query";
import { useState, type ReactElement } from "react";
import type { PlanView, PlanAction } from "../../src/room-plan-contract";
import type { Finding } from "../../src/project-monitor";
import { useStudioApi } from "./studio-api-context";
import { studioPrincipalId, entityTitle } from "./ui-utils";
import type { EntitySummary } from "./api";
import { collectionMemberStyles as s } from "./studio-collection-members.styles";
import { editorClassName as css } from "./studio-editor.styles";
import { WorkDraft } from "./work-draft";
const reasons: Record<Finding["reason"], string> = {
  follow: "Your commitment needs attention",
  waiting: "Check prerequisites",
  blocked: "Blocked",
  released: "Prerequisites complete · consider starting",
  resolved: "Commitment completed",
  stalled: "No change in 14 days",
  tight: "Due within a week with a blocker or no recent change",
  late: "Past due",
  decision: "Current decision updated this week",
  progress: "Completed task updated this week",
  milestone: "Target approaching or past",
  review: "Assignment awaiting review",
  idle: "No visible project changes in 14 days",
};
const types: Partial<Record<Finding["reason"], string>> = {
  idle: "project",
  decision: "decision",
  milestone: "milestone",
  review: "assignment",
};
interface Project {
  id: string;
  name: string;
  rows: EntitySummary[];
}
export function BackgroundBrief({
  plan,
  projects,
  save,
  pending,
  open,
}: {
  plan: PlanView;
  projects: Project[];
  save: (action: PlanAction) => Promise<boolean>;
  pending: boolean;
  open: (project: Project) => ReactElement;
}): ReactElement {
  const api = useStudioApi(),
    owner = studioPrincipalId(),
    schedule = plan.monitoring;
  const [expanded, expand] = useState(false);
  const query = useQuery({
    queryKey: [
      "studio",
      "background-brief",
      owner,
      schedule?.id,
      schedule?.last,
    ],
    enabled: !!owner && !!schedule && !schedule.session && expanded,
    retry: false,
    gcTime: 0,
    refetchInterval: 300000,
    queryFn: async () => {
      if (!owner || !schedule || owner !== studioPrincipalId())
        throw new Error("Account changed");
      return (
        (await api.rooms.roomPlan(owner, { kind: "report", id: schedule.id }))
          .report ?? null
      );
    },
  });
  const report =
    query.isError || query.isFetching || !expanded ? null : query.data;
  const project = projects.find((p) => p.id === report?.project);
  function lines(items: Finding[]): string[] {
    return items.flatMap(({ reason, id }) => {
      const row = project?.rows.find(
        (r) => r.id === id && r.entityType === (types[reason] ?? "action-item"),
      );
      return row ? [`${reasons[reason]} · ${entityTitle(row)}`] : [];
    });
  }
  const date = (at: number): string => new Date(at).toLocaleString();
  if (schedule?.session)
    return (
      <p>
        Following evidence in Chat until {date(schedule.expires)}. Stop
        following there before setting up a briefing.
      </p>
    );
  return (
    <details onToggle={(e) => expand(e.currentTarget.open)}>
      <summary>
        {schedule
          ? "Background briefing · " +
            (schedule.failed ? "check unavailable" : date(schedule.last))
          : "Set up a background briefing"}
      </summary>
      {!schedule ? (
        <form
          className={css("", s.stack)}
          onSubmit={(e) => {
            e.preventDefault();
            const data = new FormData(e.currentTarget);
            const first = new Date(String(data.get("first"))).getTime();
            const weekly = first + Number(data.get("offset")) * 86400000;
            if (first > Date.now() && first <= Date.now() + 86400000)
              void save({
                kind: "monitor",
                revision: plan.revision,
                project: String(data.get("project")),
                first,
                weekly,
              });
          }}
        >
          <label>
            Project
            <NativeSelect name="project" required>
              <option value="">Choose a project</option>
              {projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </NativeSelect>
          </label>
          <label>
            First daily briefing · next 24 hours
            <Input
              name="first"
              type="datetime-local"
              required
              min={local(Date.now() + 60000)}
              max={local(Date.now() + 86400000)}
            />
          </label>
          <label>
            First weekly review
            <NativeSelect name="offset">
              {Array.from({ length: 7 }, (_, i) => (
                <option key={i} value={i}>
                  {i ? `${i} day${i === 1 ? "" : "s"} later` : "Same day"}
                </option>
              ))}
            </NativeSelect>
          </label>
          <small>
            Private checks every 15 minutes for 28 days, even with Studio
            closed. Up to 500 visible records. Fixed intervals may shift with
            daylight saving. Missed editions are skipped. No AI, posts or shared
            writes.
          </small>
          <Button type="submit" size="sm" disabled={pending}>
            Start private checks
          </Button>
        </form>
      ) : (
        <div className={css("", s.stack)}>
          <small>
            Next daily · {date(schedule.daily)} · Weekly ·{" "}
            {date(schedule.weekly)} · Stops {date(schedule.expires)}
          </small>
          {query.isFetching ? (
            "Checking access…"
          ) : report && project ? (
            <>
              {open(project)}
              <small>
                Only still-visible, relevant items appear. Dates and titles
                reflect the latest visible records.
              </small>
              {[
                {
                  label: "Latest check",
                  edition: { items: report.current, at: report.last },
                },
                { label: "Daily briefing", edition: report.morning },
                { label: "Weekly review", edition: report.week },
              ].map(({ label, edition }) => {
                const list = lines(edition?.items ?? []);
                return (
                  <div key={label}>
                    <strong>{label}</strong>
                    {edition ? (
                      <>
                        <small> · {date(edition.at)}</small>
                        {list.length ? (
                          <ul>
                            {list.map((line, i) => (
                              <li key={i}>{line}</li>
                            ))}
                          </ul>
                        ) : (
                          <p>No current items to show.</p>
                        )}
                        {label === "Weekly review" &&
                          project.rows[0] &&
                          list.length > 0 && (
                            <WorkDraft
                              type="review"
                              kind="pulse"
                              brief={project.rows[0]}
                              label="Review before saving"
                              initial={`${project.name} · weekly review`}
                              body={list.join("\n")}
                            />
                          )}
                      </>
                    ) : (
                      <p>Not prepared yet.</p>
                    )}
                  </div>
                );
              })}
            </>
          ) : (
            <StudioStatus tone="error">
              Briefing unavailable. Refresh to check access.
            </StudioStatus>
          )}
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={pending}
            onClick={() =>
              void save({
                kind: "unmonitor",
                revision: plan.revision,
                id: schedule.id,
              })
            }
          >
            Stop and forget checks
          </Button>
        </div>
      )}
    </details>
  );
}
function local(at: number): string {
  return new Date(at - new Date(at).getTimezoneOffset() * 60000)
    .toISOString()
    .slice(0, 16);
}
