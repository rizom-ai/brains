/** @jsxImportSource react */
import { Button } from "@brains/app-ui-react";
import { OperatorActionButton } from "@brains/operator-view-react";
import { STUDIO_OPERATOR_COMPONENTS } from "./app-controls";
import { runDeclarativeWorkspaceAction } from "./mutations";
import { invalidateAfterWorkspaceAction } from "./queries";
import { noteAudienceLabel } from "./studio-home-model";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  lazy,
  Suspense,
  useState,
  type ReactElement,
  type ReactNode,
} from "react";
import { studioRoomPath } from "../../src/chat-workspace";
import type { StudioChatDraftStore } from "./studio-chat-drafts";
const Talk = lazy(async () => ({
  default: (await import("./studio-ask-beside")).StudioAskBeside,
}));
import { isRecord } from "@brains/utils/is-record";
import { studioEntityPath, studioWorkspacePath } from "../../src/studio-paths";
import {
  ApiError,
  type StudioNavigation,
  type EntitySummary,
  type StudioMember,
} from "./api";
import { Create } from "./chat-projects";
import { OpportunityReview } from "./opportunity-review";
import { isPlainLinkClick } from "./link-click";
import {
  readBriefs,
  readProjectMembers,
  overturned,
  projectNextStep,
  projectProgress,
  type Progress,
} from "./project-home-model";
import { home as s } from "./project-home.styles";
import { useStudioApi } from "./studio-api-context";
import { editorClassName as css } from "./studio-editor.styles";
import { getStudioRouterBasePath } from "./studio-router";
import { entityTitle, studioPrincipalId } from "./ui-utils";

const boardId = "action-board:board";
const labels = { take: "to take", todo: "to do", doing: "doing", done: "done" };
const colors = {
  take: "var(--console-accent)",
  todo: "var(--console-rule-strong)",
  doing: "var(--console-text)",
  done: "var(--console-ok)",
};
const order = ["take", "todo", "doing", "done"] as const;
type Row = EntitySummary;
type Navigate = (url: string) => void;
interface Props {
  chat: { apiPath: string; draftStore: StudioChatDraftStore } | undefined;
  navigation: StudioNavigation;
  search: string;
  navigate: Navigate;
}
function projectUrl(id?: string): string {
  const base = studioWorkspacePath(
    getStudioRouterBasePath(),
    "studio:projects",
  );
  return id ? `${base}?${new URLSearchParams({ id })}` : base;
}
function entry(row: Row): string {
  return studioEntityPath(getStudioRouterBasePath(), row.entityType, row.id);
}
function text(row: Row, key: string): string {
  const value = row.frontmatter[key];
  return typeof value === "string" ? value : "";
}
function people(row: Row, field: string): string[] {
  const values = row.frontmatter[field];
  if (!Array.isArray(values)) return [];
  return values.flatMap((value: unknown) => {
    const id = isRecord(value) ? (value["id"] ?? value["name"]) : value;
    return typeof id === "string" && id ? [id] : [];
  });
}
function Link({
  to,
  navigate,
  children,
}: {
  to: string;
  navigate: Navigate;
  children: ReactNode;
}): ReactElement {
  return (
    <a
      href={to}
      className={css("", s.link)}
      onClick={(event) => {
        if (isPlainLinkClick(event)) {
          event.preventDefault();
          navigate(to);
        }
      }}
    >
      {children}
    </a>
  );
}
function Bar({ counts }: { counts: Progress }): ReactElement {
  const total = order.reduce((sum, key) => sum + counts[key].length, 0);
  if (!total) return <span className={css("", s.small)}>No tasks yet</span>;
  return (
    <div className={css("", s.stack)}>
      <svg
        className={css("", s.bar)}
        aria-hidden="true"
        viewBox={`0 0 ${total} 1`}
        preserveAspectRatio="none"
      >
        {order.map((key, i) => (
          <rect
            key={key}
            x={order
              .slice(0, i)
              .reduce((sum, part) => sum + counts[part].length, 0)}
            y={0}
            height={1}
            width={counts[key].length}
            fill={colors[key]}
          />
        ))}
      </svg>
      <span className={css("", s.small)}>
        {order
          .filter((key) => counts[key].length)
          .map((key) => `${counts[key].length} ${labels[key]}`)
          .join(" · ")}
      </span>
    </div>
  );
}

export default function ProjectHome({
  chat,
  navigation,
  search,
  navigate,
}: Props): ReactElement {
  const api = useStudioApi();
  const principal = studioPrincipalId();
  const grouping = navigation.groupings.find(
    (g) => g.key === navigation.projectGrouping,
  );
  const permissions = navigation.types.find(
    (t) => t.entityType === "project",
  )?.capabilities;
  const params = new URLSearchParams(search);
  const id = params.get("id");
  const opportunity = params.get("opportunity");
  const creating =
    (params.has("new") || !!opportunity) && permissions?.canCreate;
  const page = useQuery({
    queryKey: [
      "studio",
      "project-home",
      principal,
      grouping?.key,
      id,
      params.get("value"),
    ],
    enabled: !!principal && !!grouping && !creating,
    gcTime: 0,
    retry: false,
    queryFn: async ({ signal }) => {
      if (!grouping) throw new Error("No project grouping");
      const all = await readBriefs(api, grouping.key, signal);
      const briefs = all.filter(
        (b) =>
          (!id || id === b.id) &&
          (!params.has("value") ||
            params.get("value") === b.frontmatter["value"]) &&
          (!grouping.rules?.values ||
            grouping.rules.values.includes(text(b, "value"))),
      );
      const members = new Map<string, Row[]>();
      const pending = [...briefs];
      // At most three member pages in flight, even on a large Team brain.
      await Promise.all(
        Array.from({ length: Math.min(3, briefs.length) }, async () => {
          for (let brief = pending.shift(); brief; brief = pending.shift())
            members.set(brief.id, await readProjectMembers(api, brief, signal));
        }),
      );
      return briefs.map((brief) => ({
        brief,
        rows: members.get(brief.id) ?? [],
      }));
    },
  });
  const roster = useQuery({
    queryKey: ["studio", "project-roster", principal],
    queryFn: () => api.fetchMembers(),
    enabled: !!principal,
    gcTime: 0,
    retry: false,
  });
  const rosterRows = roster.isError ? [] : (roster.data ?? []);
  const detail = !!id || params.has("value");
  const [talking, setTalking] = useState<string>();
  const current =
    detail && !creating && !page.isError ? page.data?.[0]?.brief : undefined;
  const talkKey = JSON.stringify([principal, current?.id]);
  const showTalk = !!current && talking === talkKey && !!chat;
  const carried =
    page.data?.filter(({ brief }) => people(brief, "carrier").length) ?? [];
  const free =
    page.data?.filter(({ brief }) => !people(brief, "carrier").length) ?? [];
  const common = {
    principal,
    roster: rosterRows,
    navigate,
    canCarry: !!permissions?.canUpdate,
    board: navigation.workspaces.some((w) => w.id === boardId),
  };
  const overview = (): ReactElement => (
    <>
      <div className={css("", s.eyebrow)}>Home</div>
      <div className={css("", s.headline)}>
        <h1 className={css("", s.heading)}>Projects</h1>
        {permissions?.canCreate && grouping && (
          <Button onClick={() => navigate(`${projectUrl()}?new=1`)}>
            + New project
          </Button>
        )}
      </div>
      <p className={css("", s.intro)}>
        A running list of what we carry together. Pick a task or carry a
        project.
      </p>
    </>
  );
  return (
    <div className={css("", s.page, showTalk && s.talking)}>
      {showTalk && (
        <div className={css("", s.beside)}>
          <Suspense fallback={<p role="status">Opening conversation…</p>}>
            <Talk
              key={talkKey}
              chatApiPath={chat.apiPath}
              draftStore={chat.draftStore}
              entityType="project"
              entityId={current.id}
              title={entityTitle(current)}
              typeLabel="project"
              savedBody={text(current, "goal")}
              unsaved={false}
              selection={null}
              onClearSelection={() => undefined}
              fields={[]}
              agents={[]}
              onApply={() => "Open the brief to edit it."}
              onClose={() => setTalking(undefined)}
              onOpenInChat={(room) => navigate(studioRoomPath(room))}
            />
          </Suspense>
        </div>
      )}
      {detail || creating ? (
        <div className={css("", s.eyebrow)}>
          <Link to={projectUrl()} navigate={navigate}>
            Projects
          </Link>{" "}
          /{" "}
          {creating
            ? "New"
            : page.data?.[0]
              ? text(page.data[0].brief, "phase")
              : "Overview"}
        </div>
      ) : (
        overview()
      )}
      {!grouping || !principal ? (
        <p role="alert">
          Projects are unavailable. Check the grouping and your access.
        </p>
      ) : opportunity ? (
        creating &&
        grouping.types.includes("opportunity") &&
        navigation.workspaces.some(
          (w) => w.id === "opportunity-agenda:opportunities",
        ) &&
        navigation.types.some(
          (t) => t.entityType === "opportunity" && t.capabilities.canUpdate,
        ) ? (
          <OpportunityReview
            key={JSON.stringify([principal, opportunity, grouping.key])}
            id={opportunity}
            group={grouping}
            principal={principal}
            hasBoard={common.board}
            roster={rosterRows}
            opened={(newId) => navigate(projectUrl(newId))}
            cancel={() =>
              navigate(
                studioWorkspacePath(
                  getStudioRouterBasePath(),
                  "opportunity-agenda:opportunities",
                ),
              )
            }
          />
        ) : (
          <p role="alert">
            Starting a project from this opportunity isn’t available.
          </p>
        )
      ) : creating ? (
        <div className={css("", s.form)}>
          <h1 className={css("", s.heading)}>New project</h1>
          <Create
            grouping={grouping.key}
            allowed={grouping.rules?.values}
            opened={(newId) => navigate(projectUrl(newId))}
          />
        </div>
      ) : page.isError ? (
        <div role="alert">
          Couldn’t load projects.{" "}
          <Button onClick={() => void page.refetch()}>Retry</Button>
        </div>
      ) : !page.data ? (
        <p role="status">Loading projects…</p>
      ) : detail ? (
        page.data[0] ? (
          <Project
            key={talkKey}
            talk={
              chat
                ? (): void => setTalking(showTalk ? undefined : talkKey)
                : undefined
            }
            memory={navigation.workspaces.some(
              (w) => w.id === "conversation-memory:memory",
            )}
            {...common}
            {...page.data[0]}
            detail
          />
        ) : (
          <p role="status">This project is unavailable or archived.</p>
        )
      ) : !page.data.length ? (
        <p className={css("", s.empty)}>
          No projects yet. Create a brief to bring related work together.
        </p>
      ) : (
        <>
          {[
            { title: "Projects", items: carried },
            { title: "Without a carrier", items: free },
          ].map(({ title, items }) =>
            items.length ? (
              <section className={css("", s.section)} key={title}>
                <h2 className={css("", s.eyebrow)}>
                  {title} · {items.length}
                </h2>
                <div
                  className={css("", s.row, s.columns, s.eyebrow)}
                  aria-hidden="true"
                >
                  <span>Project</span>
                  <span>Carried by</span>
                  <span>Next step</span>
                  <span>Tasks</span>
                  <span>Money</span>
                </div>
                {items.map((item) => (
                  <Project
                    key={item.brief.id}
                    {...common}
                    {...item}
                    detail={false}
                  />
                ))}
              </section>
            ) : null,
          )}
        </>
      )}
    </div>
  );
}

/** Render the real Board form, including audience and the server-bound project. */
function NewTask({
  project,
  principal,
}: {
  project: string;
  principal: string | undefined;
}): ReactElement | null {
  const api = useStudioApi();
  const cache = useQueryClient();
  const board = useQuery({
    queryKey: ["studio", "project-create-card", principal, project],
    queryFn: () => api.fetchWorkspace(boardId, { project }),
    gcTime: 0,
    retry: false,
  });
  const action = board.data?.data.view.primaryAction;
  if (
    board.isError ||
    action?.actionId !== "create" ||
    !isRecord(action.input) ||
    action.input["project"] !== project
  )
    return null;
  return (
    <OperatorActionButton
      action={{ ...action, label: "+ New card" }}
      components={STUDIO_OPERATOR_COMPONENTS}
      formHint={
        noteAudienceLabel(action.input["expectedVisibility"]) ?? undefined
      }
      onAction={async (request) => {
        if (!principal || principal !== studioPrincipalId())
          throw new Error("Sign in again before creating a card.");
        const result = await runDeclarativeWorkspaceAction(api, {
          workspaceId: boardId,
          action: request,
        });
        await Promise.all([
          invalidateAfterWorkspaceAction(cache, boardId),
          cache.invalidateQueries({
            queryKey: ["studio", "project-home", principal],
          }),
        ]);
        return result;
      }}
    />
  );
}

interface ProjectProps {
  talk?: (() => void) | undefined;
  memory?: boolean;
  brief: Row;
  rows: Row[];
  detail: boolean;
  principal: string | undefined;
  roster: StudioMember[];
  board: boolean;
  canCarry: boolean;
  navigate: Navigate;
}
function Project({
  talk,
  memory,
  brief,
  rows,
  detail,
  principal,
  roster,
  board,
  canCarry,
  navigate,
}: ProjectProps): ReactElement {
  const api = useStudioApi();
  const cache = useQueryClient();
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState("");
  const carrier = people(brief, "carrier")[0];
  const me = roster.find((m) => m.id === principal);
  const project = text(brief, "value");
  const counts = projectProgress(rows);
  const money = rows.filter((row) => row.entityType === "opportunity");
  const next = projectNextStep(brief, rows);
  const boardUrl = studioWorkspacePath(getStudioRouterBasePath(), boardId);
  const person = (id: string): ReactElement => {
    const member = roster.find((m) => `user:${m.id}` === id);
    const name =
      member?.id === principal && member
        ? "You"
        : (member?.name ?? (id.startsWith("user:") ? "Team member" : id));
    return (
      <span key={id} className={css("", s.person)}>
        <span aria-hidden="true" className={css("", s.avatar)}>
          {name[0]?.toUpperCase()}
        </span>
        {name}
      </span>
    );
  };
  const claim = async (card?: Row): Promise<void> => {
    if (pending || !me || studioPrincipalId() !== principal) return;
    setPending(true);
    setMessage("");
    try {
      if (card) {
        await api.runWorkspaceAction(boardId, {
          actionId: "take",
          input: { id: card.id, project },
        });
        await invalidateAfterWorkspaceAction(cache, boardId);
      } else {
        const current = await api.fetchEntity("project", brief.id);
        if (
          people(current, "carrier").length ||
          text(current, "phase") === "archived" ||
          studioPrincipalId() !== principal
        )
          throw new ApiError(409, "Project changed");
        await api.updateEntity({
          entityType: "project",
          id: brief.id,
          frontmatter: { ...current.frontmatter, carrier: [`user:${me.id}`] },
          baseContentHash: current.contentHash,
          body: current.body,
        });
      }
      setMessage(card ? "You took this task." : "You carry this project.");
    } catch (error) {
      setMessage(
        error instanceof ApiError && error.status === 409
          ? card
            ? "This card was taken or changed. Nothing was reassigned."
            : "This project changed. Check who carries it."
          : "Couldn’t confirm the change. Check the latest version before retrying.",
      );
    } finally {
      await cache.invalidateQueries({
        queryKey: ["studio", "project-home", principal],
      });
      setPending(false);
    }
  };
  const ownership = carrier ? (
    person(carrier)
  ) : canCarry && me ? (
    <Button disabled={pending} onClick={() => void claim()}>
      Carry this
    </Button>
  ) : (
    <span>Unassigned</span>
  );
  const title = entityTitle(brief);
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
            <Link navigate={navigate} to={projectUrl(brief.id)}>
              {title}
            </Link>
          </h3>
          <p className={css("", s.small)}>{text(brief, "goal")}</p>
        </div>
        <div>
          {ownership}
          {status}
        </div>
        <span>{next || "No next step yet"}</span>
        <Bar counts={counts} />
        <span className={css("", s.small)}>
          {money.length
            ? `${money.length} ${money.length === 1 ? "opportunity" : "opportunities"}`
            : "No opportunity yet"}
        </span>
      </article>
    );
  const tasks = [...counts.todo, ...counts.doing];
  const participants = new Set([
    ...(carrier ? [carrier] : []),
    ...rows.flatMap((row) => people(row, "assignedTo")),
  ]);
  const list = (items: Row[], take = false): ReactElement => (
    <div>
      {items.map((card) => (
        <div key={card.id} className={css("", s.spread, s.task)}>
          <div className={css("", s.stack)}>
            <span className={css("", s.taskTitle)}>
              <Link
                navigate={navigate}
                to={
                  board
                    ? `${boardUrl}?${new URLSearchParams({ project, card: card.id })}`
                    : entry(card)
                }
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
          {take && board && me ? (
            <Button disabled={pending} onClick={() => void claim(card)}>
              Take
            </Button>
          ) : (
            <div className={css("", s.line)}>
              {people(card, "assignedTo").map(person)}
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
          {board && (
            <Button
              onClick={() =>
                navigate(`${boardUrl}?${new URLSearchParams({ project })}`)
              }
            >
              Board
            </Button>
          )}
        </div>
      </div>
      <p className={css("", s.intro)}>{text(brief, "goal")}</p>
      <div className={css("", s.line)}>
        {carrier && "Carried by"}
        {ownership}
      </div>
      {status}
      <div className={css("", s.split)}>
        <div>
          <div className={css("", s.next)}>
            <h2 className={css("", s.eyebrow)}>Next step</h2>
            <div className={css("", s.step)}>{next || "No next step yet"}</div>
          </div>
          <section className={css("", s.section)}>
            <div className={css("", s.headline)}>
              <h2 className={css("", s.eyebrow)}>
                To take · {counts.take.length}
              </h2>
              {board && <NewTask project={project} principal={principal} />}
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
            <h2 className={css("", s.eyebrow)}>In progress · {tasks.length}</h2>
            {tasks.length ? (
              list(tasks)
            ) : (
              <p className={css("", s.small)}>No work in progress.</p>
            )}
          </section>
          {!!counts.done.length && (
            <details className={css("", s.section)}>
              <summary>Done · {counts.done.length}</summary>
              {list(counts.done)}
            </details>
          )}
        </div>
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
                      navigate={navigate}
                      to={
                        memory &&
                        ["decision", "insight"].includes(item.entityType)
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
            <div className={css("", s.line)}>
              {[...participants].map(person)}
            </div>
          </section>
        </aside>
      </div>
    </>
  );
}
