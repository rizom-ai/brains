/** @jsxImportSource react */
import { Button, NativeSelect } from "@brains/app-ui-react";
import type { ReactElement, ReactNode } from "react";
import { studioWorkspacePath } from "../../src/studio-paths";
import type { EntitySummary as Row, StudioMember } from "./api";
import { AssignmentHandoff } from "./assignment-handoff";
import { coordination, linkableDecision } from "./project-coordination";
import {
  carrierView,
  type CarrierStep,
  peopleOf,
  projectNextStep,
  projectProgress,
  text,
} from "./project-home-model";
import { home as s } from "./project-home.styles";
import {
  boardId,
  entry,
  inboxId,
  Link,
  projectUrl,
  type Navigate,
} from "./project-links";
import { NewTask, useNewCard } from "./project-new-task";
import { ProjectPlan } from "./project-plan";
import { Bar } from "./project-progress-bar";
import { ProjectSidebar } from "./project-sidebar";
import { editorClassName as css } from "./studio-editor.styles";
import { getStudioRouterBasePath } from "./studio-router";
import { TaskProposal } from "./task-proposal";
import { LivingBrief } from "./team-pulse";
import { entityTitle } from "./ui-utils";
import { useProjectChanges } from "./use-project-changes";
import { WorkDraft } from "./work-draft";
import { WorkOutlook } from "./work-outlook";
import { workspaceUrlHref } from "./workspace-url-query";

interface ProjectProps {
  views?: ReactNode;
  content?: ReactNode;
  talk?: (() => void) | undefined;
  memory?: boolean;
  brief: Row;
  rows: Row[];
  detail: boolean;
  principal: string | undefined;
  roster: StudioMember[];
  board: boolean;
  canTake: boolean;
  canCarry: boolean;
  admin: boolean;
  inbox: boolean;
  navigate: Navigate;
}

/** One project: a row among the others, or its own page. */
export function Project({
  views,
  content,
  talk,
  memory,
  brief,
  rows,
  detail,
  principal,
  roster,
  board,
  canTake,
  canCarry,
  admin,
  inbox,
  navigate,
}: ProjectProps): ReactElement {
  const me = roster.find((m) => m.id === principal);
  const mine = me ? `user:${me.id}` : undefined;
  const view = carrierView(brief, { member: mine, admin, canAct: canCarry });
  const carrier = view.state === "carried" ? view.by : undefined;
  const project = text(brief, "value");
  const { pending, message, claim, change } = useProjectChanges({
    brief,
    project,
    principal,
    me,
    mine,
    carrier,
  });
  const newCard = useNewCard(text(brief, "value"), principal, detail && board);
  const counts = projectProgress(rows);
  const money = rows.filter((row) => row.entityType === "opportunity");
  const next = projectNextStep(brief, rows);
  const boardUrl = (card?: string): string =>
    workspaceUrlHref(studioWorkspacePath(getStudioRouterBasePath(), boardId), {
      project,
      projectScope: brief.id,
      projectKey: text(brief, "grouping"),
      card,
    });
  const nameOf = (id: string): string => {
    const member = roster.find((m) => `user:${m.id}` === id);
    return member?.id === principal && member
      ? "You"
      : (member?.name ?? (id.startsWith("user:") ? "Team member" : id));
  };
  const person = (id: string): ReactElement => {
    const name = nameOf(id);
    return (
      <span key={id} className={css("", s.person)}>
        <span aria-hidden="true" className={css("", s.avatar)}>
          {name[0]?.toUpperCase()}
        </span>
        {name}
      </span>
    );
  };
  const step = (
    name: CarrierStep,
    label: string,
    quiet = false,
  ): ReactElement | null =>
    view.steps.includes(name) ? (
      <Button
        key={name}
        disabled={pending}
        {...(quiet ? { variant: "outline" as const } : {})}
        onClick={() => void change(name)}
      >
        {label}
      </Button>
    ) : null;
  // An admin names anyone on the roster, from the project's own page.
  const others = roster.filter((m) => `user:${m.id}` !== carrier);
  const assign =
    detail && view.steps.includes("assign") && others.length ? (
      <NativeSelect
        aria-label={carrier ? "Change the carrier" : "Assign a carrier"}
        xstyle={s.assign}
        disabled={pending}
        value=""
        onChange={(event) => {
          const member = event.currentTarget.value;
          if (member) void change("assign", member);
        }}
      >
        <option value="">{carrier ? "Change carrier…" : "Assign to…"}</option>
        {others.map((m) => (
          <option key={m.id} value={`user:${m.id}`}>
            {m.name}
          </option>
        ))}
      </NativeSelect>
    ) : null;
  const ownership =
    view.state === "carried" ? (
      <>
        {person(view.by)}
        {/* Taking a project from someone else is done on its own page. */}
        {view.by === mine
          ? step("release", "Stop carrying", true)
          : detail && step("release", "Remove carrier", true)}
        {assign}
      </>
    ) : view.state === "asked" ? (
      <>
        <span className={css("", s.small)}>
          {view.by === mine
            ? "You asked to carry this · waiting for an admin"
            : `${nameOf(view.by)} asked to carry this`}
        </span>
        {step("withdraw", "Withdraw", true)}
        {inbox && view.steps.includes("approve") ? (
          <Link
            standalone
            navigate={navigate}
            to={studioWorkspacePath(getStudioRouterBasePath(), inboxId)}
          >
            Open inbox
          </Link>
        ) : (
          <>
            {step("approve", "Approve")}
            {step("decline", "Decline", true)}
          </>
        )}
      </>
    ) : view.steps.length ? (
      <>
        {step("assign", "Carry this")}
        {step("ask", "Ask to carry")}
        {assign}
      </>
    ) : (
      <span>Unassigned</span>
    );
  const title = entityTitle(brief);
  const source = next?.from && (
    <p className={css("", s.small)}>From {entityTitle(next.from)}</p>
  );
  const status = (
    <div role="status" className={css("", s.small)}>
      {message}
    </div>
  );
  if (!detail)
    return (
      <article className={css("", s.row)}>
        <div>
          <h3 className={css("", s.rowTitle)}>
            <Link standalone navigate={navigate} to={projectUrl(brief.id)}>
              {title}
            </Link>
          </h3>
          <p className={css("", s.small)}>{text(brief, "goal")}</p>
        </div>
        <div className={css("", s.stack)}>
          <div className={css("", s.line)}>{ownership}</div>
          {status}
        </div>
        <div>
          {next?.step ?? "No next step yet"}
          {source}
        </div>
        <div className={css("", s.stack)}>
          <Bar counts={counts} />
          {board && (
            <Link standalone navigate={navigate} to={boardUrl()}>
              View tasks
            </Link>
          )}
        </div>
        <span className={css("", s.small)}>
          {money.length
            ? `${money.length} ${money.length === 1 ? "opportunity" : "opportunities"}`
            : "No opportunity yet"}
        </span>
      </article>
    );
  const report = coordination(rows, new Date().toISOString().slice(0, 10));
  const tasks = [
    ...counts.todo.filter((card) => peopleOf(card, "assignedTo").length),
    ...counts.doing,
    ...counts.blocked,
  ];
  const participants = new Set([
    ...(carrier ? [carrier] : []),
    ...rows.flatMap((row) => peopleOf(row, "assignedTo")),
  ]);
  const list = (items: Row[], take = false): ReactElement => (
    <div>
      {items.map((card) => (
        <div key={card.id} className={css("", s.spread, s.task)}>
          <div className={css("", s.stack)}>
            <span className={css("", s.taskTitle)}>
              <Link
                standalone
                navigate={navigate}
                to={board ? boardUrl(card.id) : entry(card)}
              >
                {entityTitle(card)}
              </Link>
            </span>
            <span className={css("", s.small)}>
              {text(card, "status") === "blocked"
                ? "Blocked"
                : text(card, "status") === "doing"
                  ? "Doing"
                  : text(card, "status") === "done"
                    ? "Done"
                    : "To do"}
              {text(card, "dueDate") && ` · Due ${text(card, "dueDate")}`}
            </span>
          </div>
          {take && canTake && me ? (
            <Button disabled={pending} onClick={() => void claim(card)}>
              Take
            </Button>
          ) : (
            <div className={css("", s.line)}>
              {peopleOf(card, "assignedTo").map(person)}
            </div>
          )}
        </div>
      ))}
    </div>
  );
  return (
    <>
      <div className={css("", s.headline)}>
        <h1 className={css("", s.heading)}>{title}</h1>
        <div className={css("", s.line)}>
          {talk && (
            <Button data-studio-ask-toggle="" variant="outline" onClick={talk}>
              Talk about this project
            </Button>
          )}
          <Button variant="ghost" onClick={() => navigate(entry(brief))}>
            Open brief
          </Button>
        </div>
      </div>
      <p className={css("", s.intro)}>{text(brief, "goal")}</p>
      <div className={css("", s.line)}>
        {carrier && "Carried by"}
        {ownership}
      </div>
      {status}
      {views}
      {content ?? (
        <div className={css("", s.split)}>
          <div>
            <div className={css("", s.next)}>
              <h2 className={css("", s.eyebrow)}>Next step</h2>
              <div className={css("", s.step)}>
                {next?.step ?? "No next step yet"}
              </div>
              {source}
            </div>
            <details className={css("", s.section)}>
              <summary className={css("", s.summary)}>
                Project records & brief
              </summary>
              <div className={css("", s.stack)}>
                {rows
                  .filter((row) =>
                    ["review", "assignment", "milestone"].includes(
                      row.entityType,
                    ),
                  )
                  .map((row) => (
                    <div key={`${row.entityType}:${row.id}`}>
                      <Link navigate={navigate} to={entry(row)}>
                        {entityTitle(row)}
                      </Link>{" "}
                      · {row.entityType} · {text(row, "status")}{" "}
                      {peopleOf(row, "owner").map(person)}
                      {row.entityType === "assignment" && (
                        <AssignmentHandoff record={row} />
                      )}
                    </div>
                  ))}
                <WorkDraft
                  type="milestone"
                  label="New milestone"
                  brief={brief}
                  initial=""
                  body=""
                />
                <WorkDraft
                  type="assignment"
                  label="New assignment"
                  brief={brief}
                  initial=""
                  body=""
                />
                <WorkDraft
                  type="review"
                  label="New progress review"
                  brief={brief}
                  initial=""
                  body=""
                />
                {canCarry && <LivingBrief brief={brief} rows={rows} />}
              </div>
            </details>
            <ProjectPlan
              rows={rows}
              project={project}
              boardInstalled={board}
              open={(row) => navigate(entry(row))}
            />
            <details className={css("", s.section)}>
              <summary className={css("", s.summary)}>
                Project health · {report.risks.length} tasks to check
              </summary>
              <p className={css("", s.small)}>
                Open tasks per person, not capacity. Shared work counts for each
                person. Dates use UTC.
              </p>
              <WorkOutlook
                rows={rows}
                link={(r) => (
                  <Link navigate={navigate} to={entry(r)}>
                    {entityTitle(r)}
                  </Link>
                )}
              />
              {[...report.load].map(([id, n]) => (
                <div className={css("", s.spread, s.task)} key={id}>
                  {person(id)} <strong>{n}</strong>
                </div>
              ))}
              <p>Unclaimed · {report.unclaimed}</p>
              {report.risks.map(({ card, reasons }) => (
                <div key={card.id} className={css("", s.task)}>
                  <Link navigate={navigate} to={entry(card)}>
                    {entityTitle(card)}
                  </Link>{" "}
                  · {reasons.join(" · ")}
                </div>
              ))}
              <h3 className={css("", s.eyebrow)}>Decision follow-through</h3>
              {!report.decisions.length && <p>No current decisions here.</p>}
              {report.decisions.map(({ decision, cards }) => (
                <div key={decision.id} className={css("", s.task)}>
                  <Link standalone navigate={navigate} to={entry(decision)}>
                    {entityTitle(decision)}
                  </Link>
                  {cards.length ? (
                    list(cards)
                  ) : (
                    <p>No linked task visible in this project.</p>
                  )}
                  {newCard?.audience === "shared" &&
                    linkableDecision(decision) && (
                      <TaskProposal
                        title={entityTitle(decision)}
                        decision={decision.id}
                        project={project}
                      />
                    )}
                </div>
              ))}
            </details>
            <section className={css("", s.section)}>
              <div className={css("", s.headline)}>
                <h2 className={css("", s.eyebrow)}>
                  To take · {counts.take.length}
                </h2>
                {newCard && (
                  <NewTask
                    card={newCard}
                    principal={principal}
                    grouping={text(brief, "grouping")}
                  />
                )}
              </div>
              {counts.take.length ? (
                list(counts.take, true)
              ) : (
                <p className={css("", s.small)}>
                  Nothing waiting for someone to take it.
                </p>
              )}
            </section>
            <section className={css("", s.section)}>
              <h2 className={css("", s.eyebrow)}>
                In progress · {tasks.length}
              </h2>
              {tasks.length ? (
                list(tasks)
              ) : (
                <p className={css("", s.small)}>No work in progress.</p>
              )}
            </section>
            {!!counts.done.length && (
              <details className={css("", s.section)}>
                <summary className={css("", s.summary)}>
                  Done · {counts.done.length}
                </summary>
                {list(counts.done)}
              </details>
            )}
          </div>
          <ProjectSidebar
            project={project}
            counts={counts}
            money={money}
            rows={rows}
            memory={memory}
            participants={participants}
            person={person}
            navigate={navigate}
          />
        </div>
      )}
    </>
  );
}
