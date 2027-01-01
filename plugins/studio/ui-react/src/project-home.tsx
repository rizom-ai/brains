/** @jsxImportSource react */
import { Button } from "@brains/app-ui-react";
import {
  OperatorSegmentedButton,
  OperatorSegmentedGroup,
} from "@brains/operator-view-react";
import { useQuery } from "@tanstack/react-query";
import { lazy, Suspense, useState, type ReactElement } from "react";
import { studioRoomPath } from "../../src/chat-workspace";
import type { StudioChatDraftStore } from "./studio-chat-drafts";
const Talk = lazy(async () => ({
  default: (await import("./studio-ask-beside")).StudioAskBeside,
}));
import { studioWorkspacePath } from "../../src/studio-paths";
import type { EntitySummary as Row, StudioNavigation } from "./api";
import { Create } from "./chat-projects";
import { usePublishPhoneBar } from "./phone-bar";
import { usePhoneLayout } from "./use-phone-layout";
import { Project } from "./project";
import { Briefing } from "./project-briefing";
import { ProjectBoard } from "./project-board";
import { ProjectKnowledge } from "./project-knowledge";
import {
  boardId,
  inboxId,
  Link,
  projectUrl,
  type Navigate,
} from "./project-links";
import { ProjectViews } from "./project-views";
import { workspaceUrlHref } from "./workspace-url-query";
import { OpportunityReview } from "./opportunity-review";
import {
  readBriefs,
  readProjectMembers,
  peopleOf,
  text,
} from "./project-home-model";
import { home as s } from "./project-home.styles";
import { readOnlyDraft } from "./ask-panel-model";
import { useStudioApi } from "./studio-api-context";
import { StudioStatus } from "./studio-status";
import { editorClassName as css } from "./studio-editor.styles";
import { getStudioRouterBasePath } from "./studio-router";
import {
  entityTitle,
  studioPrincipalId,
  studioPrincipalIsAdmin,
} from "./ui-utils";
import { TeamPulse } from "./team-pulse";

interface Props {
  chat: { apiPath: string; draftStore: StudioChatDraftStore } | undefined;
  navigation: StudioNavigation;
  search: string;
  navigate: Navigate;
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
  // Among all projects, the same address says how they are laid out.
  const onBoard = !detail && perspective === "board";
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
  const phone = usePhoneLayout();
  const [barOwner] = useState(() => Symbol("projects"));
  const newProject = permissions?.canCreate && grouping && (
    <Button type="button" onClick={() => navigate(`${projectUrl()}?new=1`)}>
      + New project
    </Button>
  );
  // The list gives its heading and action to the phone bar. On a project
  // the bar shows the way back, leaving the full heading to wrap on the page.
  const listing = !detail && !creating;
  const back = {
    label: "Projects",
    onBack: (): void => navigate(projectUrl()),
  };
  usePublishPhoneBar(
    barOwner,
    !phone
      ? null
      : listing
        ? {
            title: "Projects",
            action: newProject,
            mode: newProject ? "labelled" : undefined,
          }
        : { back },
  );
  const overview = (): ReactElement => (
    <>
      <div className={css("", s.headline)}>
        {!phone && <h1 className={css("", s.heading)}>Projects</h1>}
        <div className={css("", s.line)}>
          <OperatorSegmentedGroup role="group" aria-label="Projects view" flush>
            {(["list", "board"] as const).map((value) => (
              <OperatorSegmentedButton
                key={value}
                aria-pressed={(value === "board") === onBoard}
                onClick={() =>
                  navigate(
                    value === "board"
                      ? `${projectUrl()}?view=board`
                      : projectUrl(),
                  )
                }
              >
                {value === "board" ? "Board" : "List"}
              </OperatorSegmentedButton>
            ))}
          </OperatorSegmentedGroup>
          {!phone && newProject}
        </div>
      </div>
      <p className={css("", s.intro)}>
        A running list of what we carry together. Pick a task or carry a
        project.
      </p>
      {!onBoard && !page.isError && page.data && page.data.length > 0 && (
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
  const projectPage = (
    <div className={css("", s.page, showTalk && s.talking)}>
      {listing && overview()}
      {!listing && (!phone || !creating) && (
        <div className={css("", s.eyebrow)}>
          {!phone && (
            <>
              <Link to={projectUrl()} navigate={navigate}>
                Projects
              </Link>{" "}
              /{" "}
            </>
          )}
          {creating ? "New" : current ? text(current, "phase") : "Overview"}
        </div>
      )}
      {!grouping || !principal ? (
        <StudioStatus tone="error" placement="section">
          Projects are unavailable. Check the grouping and your access.
        </StudioStatus>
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
          <StudioStatus tone="error" placement="section">
            Starting a project from this opportunity isn’t available.
          </StudioStatus>
        )
      ) : creating ? (
        <div className={css("", s.form, s.stack)}>
          <h1 className={css("", s.heading)}>New project</h1>
          <Create
            grouping={grouping.key}
            allowed={grouping.rules?.values}
            opened={(newId) => navigate(projectUrl(newId))}
          />
        </div>
      ) : page.isError ? (
        <StudioStatus
          tone="error"
          placement="section"
          onRetry={() => void page.refetch()}
        >
          Could not load projects.
        </StudioStatus>
      ) : !page.data ? (
        <StudioStatus tone="busy" placement="section">
          Loading projects…
        </StudioStatus>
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
                  <StudioStatus tone="error" placement="section">
                    This project view is unavailable.
                  </StudioStatus>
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
          <StudioStatus placement="section">
            This project is unavailable or archived.
          </StudioStatus>
        )
      ) : !page.data.length ? (
        <StudioStatus placement="section">
          No projects yet.
          {permissions?.canCreate &&
            " Create a brief to bring related work together."}
        </StudioStatus>
      ) : onBoard ? (
        <ProjectBoard
          projects={page.data}
          roster={rosterRows}
          navigate={navigate}
        />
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
  return (
    <div className={css("", s.frame)}>
      {projectPage}
      {showTalk && (
        <Suspense
          fallback={
            <StudioStatus tone="busy" placement="page">
              Loading conversation…
            </StudioStatus>
          }
        >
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
      )}
    </div>
  );
}
