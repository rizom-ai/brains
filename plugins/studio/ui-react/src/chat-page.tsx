import * as stylex from "@stylexjs/stylex";
import { chatPageStyles as styles } from "./chat-page.styles";
import { Button } from "@brains/app-ui-react";
import type { ChatSession } from "@brains/contracts/chat";
import { useQuery } from "@tanstack/react-query";
import {
  useEffect,
  useEffectEvent,
  useRef,
  useReducer,
  useState,
  type ReactElement,
} from "react";
import { studioChatWorkspacePath } from "../../src/chat-workspace";
import type { StudioAppViewProps } from "./app-view-props";
import { pageQuery } from "./ask-panel-model";
import { studioWorkspacePath } from "../../src/studio-paths";
import { workspaceUrlHref } from "./workspace-url-query";
import {
  chatPageTarget,
  type ChatPageTarget,
  type PageResults,
} from "./page-presentation";
import { useStudioApi } from "./studio-api-context";
import type { StudioChatHandoff } from "../../src/chat-handoff-contract";
import { declarativeStudioPageHead } from "./studio-page-head";
import { StudioWorkspacePane } from "./studio-workspace-pane";
import { studioPrincipalId } from "./ui-utils";
import { useTabletLayout } from "./use-phone-layout";
import type { WorkspaceActions } from "./use-workspace-actions";

export interface ChatPageHost extends Pick<
  StudioAppViewProps,
  "openWorkspaceEntity" | "openWorkspaceLaunch" | "projectGrouping"
> {
  visit: string | null;
  perform: WorkspaceActions["performDeclarativeAction"];
}
export interface ChatPageProps extends Pick<
  StudioAppViewProps,
  "workspaces" | "types" | "selectWorkspace"
> {
  pageHost?: ChatPageHost;
  studioBasePath: string;
  sessionId: string | null;
  roomId?: string | null;
  handoff: StudioChatHandoff | null;
  navigate: (
    href: string,
    options?: { preserveWork?: boolean; state?: Record<string, unknown> },
  ) => void;
}
interface Place {
  principal: string;
  session: string;
  target: ChatPageTarget;
  previous?: string;
  version?: string;
}

/** Only a random visit key travels through browser history. Restoring it never restores data or authorizes a read. */
export function useChatPage(
  props: ChatPageProps,
  session: ChatSession | undefined,
  privateChat: boolean,
): {
  page: ReactElement | null;
  notice: ReactElement | null;
  showPage: boolean;
  hideThread: boolean;
  blocked: boolean;
  goBack: () => boolean;
  viewing:
    | { page: string; query: Record<string, string>; pageVersion: string }
    | undefined;
  onPageRead: ((session: string, results: PageResults) => void) | undefined;
} {
  const api = useStudioApi();
  const narrow = useTabletLayout();
  const principal = studioPrincipalId();
  const host = props.pageHost;
  const places = useRef(new Map<string, Place>());
  const [offer, setOffer] = useState<
    Place & { automatic: boolean; separate: boolean }
  >();
  const [showChat, setShowChat] = useState(false);
  const revision = useRef(0);
  const frame = useRef<HTMLDivElement>(null);
  const eligible = !!host && !!principal && !props.roomId && !props.handoff;
  const active =
    eligible &&
    privateChat &&
    session?.id === props.sessionId &&
    !session.shared &&
    !session.archived &&
    !session.contextHandoff;
  const visit = host?.visit;
  const place = visit ? places.current.get(visit) : undefined;
  const current =
    active &&
    place?.session === props.sessionId &&
    place.principal === principal
      ? place.target
      : undefined;
  const provider =
    current &&
    props.workspaces.find(
      (w) => w.id === current.id && w.presentTool && w.asks && w.urlQuery,
    );
  const read = useQuery({
    queryKey: [
      "studio",
      "workspace",
      current?.id,
      current?.query,
      principal,
      props.sessionId,
      visit,
    ],
    enabled: !!provider && !!current,
    retry: false,
    gcTime: 0,
    staleTime: 0,
    refetchOnWindowFocus: true,
    queryFn: async ({ signal }) => {
      if (
        !current ||
        !provider ||
        !principal ||
        principal !== studioPrincipalId()
      )
        throw new Error("Page unavailable");
      const result = await api.fetchWorkspace(provider.id, current.query, {
        signal,
        principal,
      });
      if (result.id !== provider.id || principal !== studioPrincipalId())
        throw new Error("Page changed");
      if (!result.pageVersion) throw new Error("Page version unavailable");
      if (!signal.aborted && place) place.version ??= result.pageVersion;
      return { ...result.data, pageVersion: result.pageVersion };
    },
  });
  const data = read.isError ? undefined : read.data;
  const visible = !!current && !!provider;
  const [, updateVisit] = useReducer((revision: number) => revision + 1, 0);
  const changed = !!(
    visible &&
    place &&
    data &&
    place.version !== data.pageVersion
  );
  const blocked = !!visit && (!visible || !data || changed);
  useEffect(() => {
    if (changed) {
      revision.current++;
      setOffer(undefined);
    }
  }, [changed]);
  const here = useRef({ session: props.sessionId, visit, eligible, active });
  if (
    here.current.visit !== visit ||
    (here.current.session !== null && here.current.session !== props.sessionId)
  )
    revision.current++;
  here.current = { session: props.sessionId, visit, eligible, active };
  useEffect(() => {
    setShowChat(false);
    setOffer(undefined);
  }, [visit, principal]);
  function move(target?: ChatPageTarget): void {
    if (
      !principal ||
      principal !== studioPrincipalId() ||
      !props.sessionId ||
      (target && !here.current.active) ||
      here.current.session !== props.sessionId ||
      here.current.visit !== visit
    )
      return;
    const base = studioChatWorkspacePath(props.studioBasePath, props.sessionId);
    if (!target) {
      props.navigate(base, { preserveWork: true });
      return;
    }
    const key = crypto.randomUUID();
    places.current.set(key, {
      session: props.sessionId,
      principal,
      target,
      ...(visit && { previous: visit }),
    });
    if (places.current.size > 40) {
      const first = places.current.keys().next().value;
      if (first) places.current.delete(first);
    }
    props.navigate(`${base}&panel=${key}`, { preserveWork: true });
  }
  const editing = (): boolean =>
    !!frame.current?.querySelector(
      "textarea, [contenteditable=true], [role=dialog], form input:not([type=search])",
    ) ||
    Array.from(
      frame.current?.querySelectorAll<HTMLInputElement>("input[type=search]") ??
        [],
    ).some((field) => field.value !== field.defaultValue);
  function goBack(): boolean {
    if (
      !active ||
      !current ||
      !principal ||
      principal !== studioPrincipalId() ||
      !props.sessionId ||
      editing() ||
      here.current.visit !== visit
    )
      return false;
    const prior = place?.previous
      ? places.current.get(place.previous)
      : undefined;
    if (
      place?.previous &&
      (prior?.principal !== principal || prior.session !== props.sessionId)
    )
      return false;
    revision.current++;
    const base = studioChatWorkspacePath(props.studioBasePath, props.sessionId);
    props.navigate(place?.previous ? `${base}&panel=${place.previous}` : base, {
      preserveWork: true,
    });
    return true;
  }
  const started = revision.current;
  const onPageRead = (id: string, results: PageResults): void => {
    if (
      !eligible ||
      !principal ||
      principal !== studioPrincipalId() ||
      !here.current.eligible ||
      here.current.session !== id ||
      here.current.visit !== visit ||
      started !== revision.current ||
      (!here.current.active && props.sessionId !== null)
    )
      return;
    const target = chatPageTarget(props.workspaces, results, current);
    if (!target) return;
    if (narrow || !active || editing())
      setOffer({
        target,
        principal,
        session: id,
        automatic: !narrow && !active,
        separate: editing(),
      });
    else move(target);
  };
  const proposed =
    active &&
    offer?.principal === principal &&
    offer.session === props.sessionId
      ? props.workspaces.find((w) => w.id === offer.target.id && w.presentTool)
      : undefined;
  // The first turn adopts its session before the sessions and readers queries settle.
  const adopt = useEffectEvent(() => {
    if (offer?.automatic && proposed && !narrow && !visit && !editing()) {
      setOffer(undefined);
      move(offer.target);
    }
  });
  useEffect(() => {
    adopt();
  }, [proposed, offer, narrow, visit]);
  const button =
    proposed && offer ? (
      offer.separate ? (
        <Button asChild variant="outline">
          <a
            href={workspaceUrlHref(
              studioWorkspacePath(props.studioBasePath, proposed.id),
              offer.target.query,
            )}
            target="_blank"
            rel="noopener"
          >
            Open {proposed.label} in a new tab
          </a>
        </Button>
      ) : (
        <Button
          type="button"
          variant="outline"
          onClick={() =>
            editing()
              ? setOffer({ ...offer, separate: true })
              : move(offer.target)
          }
        >
          Open {proposed.label}
        </Button>
      )
    ) : null;
  const page =
    visible && host ? (
      <div
        {...stylex.props(styles.page, narrow && showChat && styles.hidden)}
        role="region"
        aria-label={provider.label}
        ref={frame}
        onInputCapture={() => revision.current++}
        onClickCapture={() => revision.current++}
      >
        <div {...stylex.props(styles.bar)}>
          {narrow ? (
            <Button
              type="button"
              variant="ghost"
              onClick={() => setShowChat(true)}
            >
              Back to Chat
            </Button>
          ) : (
            <span>Open in this chat</span>
          )}
          <Button
            type="button"
            variant="ghost"
            disabled={read.isFetching}
            onClick={() => {
              if (!editing()) void read.refetch();
            }}
          >
            Refresh
          </Button>
          <Button type="button" variant="ghost" onClick={() => move()}>
            Close page
          </Button>
        </div>
        <div {...stylex.props(styles.body)}>
          {data ? (
            <StudioWorkspacePane
              key={provider.id}
              besideChat
              activeWorkspaceId={provider.id}
              workspaceError={null}
              declarativeWorkspaceData={data}
              workspaceQuery={current.query}
              model={{
                declarativeHead: declarativeStudioPageHead(provider, data.view),
              }}
              openWorkspaceEntity={host.openWorkspaceEntity}
              openWorkspaceLaunch={host.openWorkspaceLaunch}
              performDeclarativeAction={(action) =>
                host.perform(action, provider.id)
              }
              onWorkspaceQueryChange={(_, query) =>
                move({ id: provider.id, query: pageQuery(query) })
              }
              workspaces={props.workspaces}
              selectWorkspace={props.selectWorkspace}
              projectGrouping={host.projectGrouping}
              types={props.types}
            />
          ) : (
            <p role="status">
              {read.isError
                ? "Page unavailable. Close it to continue."
                : "Opening page…"}
            </p>
          )}
        </div>
      </div>
    ) : null;
  const notice: ReactElement | null = changed ? (
    <div role="status">
      The page changed. Check the new order before referring to a row.{" "}
      {narrow && (
        <Button type="button" onClick={() => setShowChat(false)}>
          View {provider.label}
        </Button>
      )}
      <Button
        type="button"
        onClick={() => {
          place.version = data.pageVersion;
          updateVisit();
        }}
      >
        Use updated page
      </Button>
    </div>
  ) : (
    (button ??
    (visit && !visible ? (
      <Button type="button" onClick={() => move()}>
        Page unavailable · Close page
      </Button>
    ) : visible && narrow ? (
      <Button type="button" onClick={() => setShowChat(false)}>
        View {provider.label}
      </Button>
    ) : null))
  );
  return {
    page,
    notice,
    showPage: visible,
    hideThread: visible && narrow && !showChat,
    blocked,
    goBack,
    viewing:
      current && data
        ? {
            page: current.id,
            query: current.query,
            pageVersion: data.pageVersion,
          }
        : undefined,
    onPageRead:
      !blocked && eligible && (active || !props.sessionId)
        ? onPageRead
        : undefined,
  };
}
