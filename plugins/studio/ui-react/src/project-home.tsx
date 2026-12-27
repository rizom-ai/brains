/** @jsxImportSource react */
import { Button, NativeSelect } from "@brains/app-ui-react";
import { NewCardAction } from "./studio-workspace-pane";
import { runDeclarativeWorkspaceAction } from "./mutations";
import { invalidateAfterWorkspaceAction } from "./queries";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  lazy,
  Suspense,
  useState,
  type ComponentProps,
  type ReactElement,
  type ReactNode,
} from "react";
import { studioRoomPath } from "../../src/chat-workspace";
import type { StudioChatDraftStore } from "./studio-chat-drafts";
const Talk = lazy(async () => ({
  default: (await import("./studio-ask-beside")).StudioAskBeside,
}));
import { isRecord } from "@brains/utils/is-record";
import {
  studioCollectionPath,
  studioEntityPath,
  studioWorkspacePath,
} from "../../src/studio-paths";
import {
  ApiError,
  type StudioNavigation,
  type EntitySummary,
  type StudioMember,
  type StudioWorkspaceData,
} from "./api";
import { Create } from "./chat-projects";
import { GlobalShortcuts } from "./global-shortcuts";
import { ProjectViews } from "./project-views";
import { workspaceUrlHref } from "./workspace-url-query";
import { OpportunityReview } from "./opportunity-review";
import { isPlainLinkClick } from "./link-click";
import {
  carrierView,
  type CarrierStep,
  readBriefs,
  readProjectMembers,
  overturned,
  peopleOf,
  projectNextStep,
  projectProgress,
  type Progress,
} from "./project-home-model";
import { home as s } from "./project-home.styles";
import { readOnlyDraft } from "./ask-panel-model";
import { useStudioApi } from "./studio-api-context";
import { editorClassName as css } from "./studio-editor.styles";
import { getStudioRouterBasePath } from "./studio-router";
import {
  entityTitle,
  studioPrincipalId,
  studioPrincipalIsAdmin,
} from "./ui-utils";

import { coordination, linkableDecision } from "./project-coordination";
import { WorkOutlook } from "./work-outlook";
import { BackgroundBrief } from "./background-brief";
import { useRoomPlan } from "./use-room-plan";
import { AssignmentHandoff } from "./assignment-handoff";
import { ProjectPlan } from "./project-plan";
import { TeamPulse, LivingBrief } from "./team-pulse";
import { WorkDraft } from "./work-draft";
import { TaskProposal } from "./task-proposal";
const boardId = "action-board:board";
const inboxId = "unified-inbox:inbox";
const labels = {
  blocked: "blocked",
  todo: "to do",
  doing: "doing",
  done: "done",
};
const colors = {
  blocked: "var(--console-accent)",
  todo: "var(--console-rule-strong)",
  doing: "var(--console-text)",
  done: "var(--console-ok)",
};
const order = ["todo", "doing", "blocked", "done"] as const;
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
          .map(
            (key) =>
              `${counts[key].length} ${labels[key]}${key === "todo" && counts.take.length ? ` (${counts.take.length} to take)` : ""}`,
          )
          .join(" · ")}
      </span>
    </div>
  );
}

/** What the brain checks for them alone. Nothing where it cannot keep it. */
function Briefing({
  projects,
  navigate,
}: {
  projects: ComponentProps<typeof BackgroundBrief>["projects"];
  navigate: Navigate;
}): ReactElement | null {
  const { plan, save } = useRoomPlan();
  const [isWorking, setWorking] = useState(false);
  const [hasFailed, setFailed] = useState(false);
  if (!plan) return null;
  return (
    <>
      <BackgroundBrief
        key={plan.monitoring?.id ?? "setup"}
        plan={plan}
        projects={projects}
        pending={isWorking}
        save={async (action) => {
          setWorking(true);
          const isKept = await save(action);
          setWorking(false);
          setFailed(!isKept);
          return isKept;
        }}
        open={(project) => (
          <Link to={projectUrl(project.id)} navigate={navigate}>
            {project.name}
          </Link>
        )}
      />
      <small role="status">
        {hasFailed && "Could not confirm this. Check before trying again."}
      </small>
    </>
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
    refetchInterval: 300000,
    gcTime: 0,
    retry: false,
    queryFn: async ({ signal }) => {
      if (!grouping) throw new Error("No project grouping");
      const all = await readBriefs(api, grouping.key, signal, principal);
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
  const perspective = params.get("view") ?? "overview";
  const conversation = perspective === "conversation";
  const showTalk = !!current && (conversation || talking === talkKey) && !!chat;
  const toggleTalk = (): void => {
    if (conversation && current) navigate(projectUrl(current.id));
    setTalking(showTalk ? undefined : talkKey);
  };
  const carried =
    page.data?.filter(({ brief }) => peopleOf(brief, "carrier").length) ?? [];
  const free =
    page.data?.filter(({ brief }) => !peopleOf(brief, "carrier").length) ?? [];
  const common = {
    principal,
    roster: rosterRows,
    navigate,
    canCarry: !!permissions?.canUpdate,
    admin: studioPrincipalIsAdmin(),
    inbox: navigation.workspaces.some((w) => w.id === inboxId),
    board: navigation.workspaces.some((w) => w.id === boardId),
    // As the Board decides it: by role, or by what their groups may change.
    canTake:
      navigation.workspaces.some((w) => w.id === boardId) &&
      navigation.types.some(
        (t) => t.entityType === "action-item" && t.capabilities.canUpdate,
      ),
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
      <GlobalShortcuts workspaces={navigation.workspaces} navigate={navigate} />
      {!page.isError && page.data && page.data.length > 0 && (
        <Briefing
          projects={page.data.map(({ brief, rows }) => ({
            id: brief.id,
            name: entityTitle(brief),
            rows: [brief, ...rows],
          }))}
          navigate={navigate}
        />
      )}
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
              draft={readOnlyDraft(text(current, "goal"))}
              selection={null}
              onClearSelection={() => undefined}
              fields={[]}
              agents={[]}
              onClose={toggleTalk}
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
          <>
            <Project
              key={talkKey}
              talk={chat ? toggleTalk : undefined}
              views={
                current && (
                  <ProjectViews
                    selected={perspective}
                    project={{
                      id: current.id,
                      title: entityTitle(current),
                      grouping: grouping.key,
                      value: text(current, "value"),
                    }}
                    chat={!!chat}
                    workspaces={navigation.workspaces}
                    admitted={grouping.types}
                    select={(workspace, query) => {
                      setTalking(undefined);
                      navigate(
                        workspaceUrlHref(
                          studioWorkspacePath(
                            getStudioRouterBasePath(),
                            workspace,
                          ),
                          query ?? {},
                        ),
                      );
                    }}
                  />
                )
              }
              content={
                perspective === "overview" ? undefined : perspective ===
                    "knowledge" ||
                  (conversation && chat) ? (
                  <ProjectKnowledge
                    navigation={navigation}
                    navigate={navigate}
                    id={page.data[0].brief.id}
                    rows={page.data[0].rows}
                    conversation={conversation}
                  />
                ) : (
                  <p role="alert">This project view is unavailable.</p>
                )
              }
              memory={navigation.workspaces.some(
                (w) => w.id === "conversation-memory:memory",
              )}
              {...common}
              {...page.data[0]}
              detail
            />
          </>
        ) : (
          <p role="status">This project is unavailable or archived.</p>
        )
      ) : !page.data.length ? (
        <p className={css("", s.empty)}>
          No projects yet. Create a brief to bring related work together.
        </p>
      ) : (
        <>
          <TeamPulse projects={page.data} roster={rosterRows} />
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

type NewCard = NonNullable<
  StudioWorkspaceData["data"]["view"]["primaryAction"]
>;

function ProjectKnowledge({
  navigation,
  navigate,
  id,
  rows,
  conversation,
}: {
  navigation: StudioNavigation;
  navigate: Navigate;
  id: string;
  rows: Row[];
  conversation: boolean;
}): ReactElement | null {
  const group = navigation.groupings.find(
    (g) => g.key === navigation.projectGrouping,
  );
  const types = navigation.types.filter(
    (type) =>
      group?.types.includes(type.entityType) &&
      navigation.workspaces.some(
        (w) =>
          w.lifecycle?.libraryViews &&
          w.lifecycle.entityType === type.entityType,
      ),
  );
  // The project's cards are its Board, a tab of its own.
  const onBoard = (row: Row): boolean =>
    navigation.workspaces.some(
      ({ opens }) => opens?.projectBoard && opens.entityType === row.entityType,
    );
  const records = rows.filter((row) =>
    conversation
      ? ["decision", "insight", "conversation"].includes(row.entityType)
      : !onBoard(row) && !types.some((t) => t.entityType === row.entityType),
  );
  return (
    <nav aria-label="Project knowledge" className={css("", s.section)}>
      <h2 className={css("", s.subheading)}>
        {conversation ? "Decisions and insights" : "Knowledge"}
      </h2>
      {!conversation &&
        types.map((type) => (
          <div key={type.entityType}>
            <Link
              navigate={navigate}
              to={`${studioCollectionPath(getStudioRouterBasePath(), type.entityType)}?${new URLSearchParams({ scope: "collection", projectId: id })}`}
            >
              {type.label} ·{" "}
              {rows.filter((row) => row.entityType === type.entityType).length}
            </Link>
          </div>
        ))}
      {records.map((row) => (
        <div key={JSON.stringify([row.entityType, row.id])}>
          <Link navigate={navigate} to={entry(row)}>
            {entityTitle(row)}
          </Link>{" "}
          · {row.entityType}
          {overturned(row) ? " · Superseded" : ""}
        </div>
      ))}
      {!records.length && (conversation || !types.length) && (
        <p role="status">
          {conversation
            ? "No decisions or insights linked yet."
            : "No linked entries yet."}
        </p>
      )}
    </nav>
  );
}

/** The Board's own New card for this project, and who will read the card. */
function useNewCard(
  project: string,
  principal: string | undefined,
  enabled: boolean,
): { action: NewCard; audience: unknown } | undefined {
  const api = useStudioApi();
  const board = useQuery({
    queryKey: ["studio", "project-create-card", principal, project],
    queryFn: () => api.fetchWorkspace(boardId, { project }),
    enabled,
    gcTime: 0,
    retry: false,
  });
  const action = board.data?.data.view.primaryAction;
  return enabled &&
    !board.isError &&
    action?.actionId === "create" &&
    isRecord(action.input) &&
    action.input["project"] === project
    ? { action, audience: action.input["expectedVisibility"] }
    : undefined;
}

/** Render the real Board form, including audience and the server-bound project. */
function NewTask({
  card: { action },
  principal,
  grouping,
}: {
  grouping: string;
  card: { action: NewCard; audience: unknown };
  principal: string | undefined;
}): ReactElement {
  const api = useStudioApi();
  const cache = useQueryClient();
  return (
    <NewCardAction
      action={{ ...action, label: "+ New card" }}
      grouping={grouping}
      inProjectPage
      opened={false}
      onAction={async (request) => {
        if (!principal || principal !== studioPrincipalId())
          throw new Error("Sign in again before creating a card.");
        const result = await runDeclarativeWorkspaceAction(api, {
          workspaceId: boardId,
          action: request,
        });
        await invalidateAfterWorkspaceAction(cache, boardId);
        return result;
      }}
    />
  );
}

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
function Project({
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
  const api = useStudioApi();
  const cache = useQueryClient();
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState("");
  const me = roster.find((m) => m.id === principal);
  const mine = me ? `user:${me.id}` : undefined;
  const newCard = useNewCard(text(brief, "value"), principal, detail && board);
  const view = carrierView(brief, { member: mine, admin, canAct: canCarry });
  const carrier = view.state === "carried" ? view.by : undefined;
  const project = text(brief, "value");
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
  /** One change at a time; the list is read again whatever came of it. */
  const run = async (
    work: () => Promise<string>,
    refused: (error: ApiError) => string | undefined,
  ): Promise<void> => {
    if (pending || !me || studioPrincipalId() !== principal) return;
    setPending(true);
    setMessage("");
    try {
      setMessage(await work());
    } catch (error) {
      setMessage(
        (error instanceof ApiError ? refused(error) : undefined) ??
          "Couldn’t confirm the change. Check the latest version before retrying.",
      );
    } finally {
      await cache.invalidateQueries({
        queryKey: ["studio", "project-home", principal],
      });
      setPending(false);
    }
  };
  const claim = (card: Row): Promise<void> =>
    run(
      async () => {
        await api.runWorkspaceAction(boardId, {
          actionId: "take",
          input: { id: card.id, project },
        });
        await invalidateAfterWorkspaceAction(cache, boardId);
        return "You took this task.";
      },
      (error) =>
        error.status === 409
          ? "This card was taken or changed. Nothing was reassigned."
          : error.status === 403
            ? error.message
            : undefined,
    );
  const said: Record<CarrierStep, string> = {
    ask: "You asked to carry this project. An admin will decide.",
    withdraw: "You withdrew your request.",
    release:
      carrier === mine
        ? "You no longer carry this project."
        : "This project has no carrier now.",
    assign: "The carrier changed.",
    approve: "Approved.",
    decline: "Declined. The project stays without a carrier.",
  };
  const change = (step: CarrierStep, member?: string): Promise<void> =>
    run(
      async () => {
        await api.changeProjectCarrier({
          id: brief.id,
          action: step,
          ...(member ? { member } : {}),
        });
        return step === "assign" && !member
          ? "You carry this project."
          : said[step];
      },
      // The server says why: someone else asked, decided or took it first.
      (error) =>
        error.status === 403 || error.status === 409
          ? error.message
          : undefined,
    );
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
            <Link navigate={navigate} to={projectUrl(brief.id)}>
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
            <Link navigate={navigate} to={boardUrl()}>
              Board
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
              <summary>Project records & brief</summary>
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
              <summary>
                Project health · {report.risks.length} cards to check
              </summary>
              <p className={css("", s.small)}>
                Open cards per person, not capacity. Shared work counts for each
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
                  <Link navigate={navigate} to={entry(decision)}>
                    {entityTitle(decision)}
                  </Link>
                  {cards.length ? (
                    list(cards)
                  ) : (
                    <p>No linked card visible in this project.</p>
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
      )}
    </>
  );
}
