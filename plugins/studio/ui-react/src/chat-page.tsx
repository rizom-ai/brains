import * as stylex from "@stylexjs/stylex";
import { chatPageStyles as styles } from "./chat-page.styles";
import { Button } from "@brains/app-ui-react";
import type { ChatSession } from "@brains/contracts/chat";
import { useQuery } from "@tanstack/react-query";
import {
  useEffect,
  useEffectEvent,
  useRef,
  useState,
  type ReactElement,
} from "react";
import { studioChatWorkspacePath } from "../../src/chat-workspace";
import type { StudioAppViewProps } from "./app-view-props";
import { pageQuery } from "./ask-panel-model";
import {
  chatPageTarget,
  type ChatPageTarget,
  type PageResults,
} from "./page-presentation";
import { useStudioApi } from "./studio-api-context";
import { StudioStatus } from "./studio-status";
import type { StudioChatHandoff } from "../../src/chat-handoff-contract";
import { declarativeStudioPageHead } from "./studio-page-head";
import { StudioWorkspacePane } from "./studio-workspace-pane";
import { ApiError } from "./api";
import { isWithdrawn, readErrorMessage } from "./read-error";
import { studioPrincipalId } from "./ui-utils";
import { useTabletLayout } from "./use-phone-layout";
import type { WorkspaceActions } from "./use-workspace-actions";

export interface ChatPageHost extends Pick<
  StudioAppViewProps,
  "openWorkspaceEntity" | "openWorkspaceLaunch" | "projectGrouping"
> {
  visit: string | null;
  /** Opaque visits live with Studio, not the mounted chat or browser storage. */
  places?: Map<string, ChatPagePlace>;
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
export interface ChatPagePlace {
  principal: string;
  session: string;
  target: ChatPageTarget;
  /** The visit it took the place of, for "Go back". */
  previous?: string;
}

/** Only a random visit key travels through browser history. Restoring it never restores data or authorizes a read. */
export function useChatPage(
  props: ChatPageProps,
  session: ChatSession | undefined,
  privateChat: boolean,
  conversationsOpen: boolean,
): {
  page: ReactElement | null;
  notice: ReactElement | null;
  showPage: boolean;
  /** The page takes the place of the conversations, unless a phone lists them. */
  hidesList: boolean;
  hideThread: boolean;
  blocked: boolean;
  /** Returns to the view before this one, and says whether it could. */
  goBack: () => boolean;
  viewing:
    | { page: string; query: Record<string, string>; pageVersion?: string }
    | undefined;
  onPageRead: ((session: string, results: PageResults) => void) | undefined;
} {
  const api = useStudioApi();
  const narrow = useTabletLayout();
  const principal = studioPrincipalId();
  const host = props.pageHost;
  const [local] = useState(() => new Map<string, ChatPagePlace>());
  const places = host?.places ?? local;
  const [offer, setOffer] = useState<ChatPagePlace & { automatic: boolean }>();
  const [held, setHeld] = useState(false);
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
  const place = visit ? places.get(visit) : undefined;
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
        throw new ApiError(403, "Page unavailable");
      const result = await api.fetchWorkspace(provider.id, current.query, {
        signal,
        principal,
      });
      if (result.id !== provider.id || principal !== studioPrincipalId())
        throw new ApiError(403, "Page changed");
      return { ...result.data, pageVersion: result.pageVersion };
    },
  });
  const data = isWithdrawn(read.error) ? undefined : read.data;
  const visible = !!current && !!provider;
  const blocked = !!visit && (!visible || !data);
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
    places.set(key, {
      session: props.sessionId,
      principal,
      target,
      ...(current && visit && { previous: visit }),
    });
    if (places.size > 40) {
      const first = places.keys().next().value;
      if (first) places.delete(first);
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
      !current ||
      !place ||
      !principal ||
      principal !== studioPrincipalId() ||
      !props.sessionId ||
      here.current.visit !== visit ||
      editing()
    )
      return false;
    const { previous } = place;
    const prior = previous ? places.get(previous) : undefined;
    if (
      previous &&
      (prior?.principal !== principal || prior.session !== props.sessionId)
    )
      return false;
    revision.current++;
    const base = studioChatWorkspacePath(props.studioBasePath, props.sessionId);
    props.navigate(previous ? `${base}&panel=${previous}` : base, {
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
      (!here.current.active && props.sessionId !== null)
    )
      return;
    const target = chatPageTarget(props.workspaces, results);
    if (!target) return;
    // What the person did on the page meanwhile wins; the view is offered then.
    const unmoved =
      here.current.visit === visit && started === revision.current;
    setHeld(false);
    if (!unmoved || narrow || !active || editing())
      setOffer({
        target,
        principal,
        session: id,
        automatic: unmoved && !narrow && !active,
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
      <>
        <Button
          type="button"
          variant="outline"
          onClick={() => {
            const writing = editing();
            setHeld(writing);
            if (!writing) move(offer.target);
          }}
        >
          Open {proposed.label}
          {current?.id === proposed.id ? " view" : ""}
        </Button>
        {held && (
          <p role="status" {...stylex.props(styles.held)}>
            Save or close your text on the page first.
          </p>
        )}
      </>
    ) : null;
  const listed = narrow && conversationsOpen;
  const page =
    visible && host ? (
      <div
        {...stylex.props(
          styles.page,
          narrow && (showChat || listed) && styles.hidden,
        )}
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
              workspaceError={read.error ? readErrorMessage(read.error) : null}
              onRetryRead={() => void read.refetch()}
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
            <StudioStatus
              tone={read.isError ? "error" : "busy"}
              placement="section"
            >
              {read.isError
                ? "Page unavailable. Close it to continue."
                : "Loading page…"}
            </StudioStatus>
          )}
        </div>
      </div>
    ) : null;
  const notice: ReactElement | null =
    button ??
    (visit && !visible ? (
      <Button type="button" onClick={() => move()}>
        Page unavailable · Close page
      </Button>
    ) : visible && narrow ? (
      <Button type="button" onClick={() => setShowChat(false)}>
        View {provider.label}
      </Button>
    ) : null);
  return {
    page,
    notice: notice && <div {...stylex.props(styles.notice)}>{notice}</div>,
    showPage: visible,
    hidesList: visible && !listed,
    hideThread: visible && narrow && (listed || !showChat),
    blocked,
    goBack,
    viewing: current
      ? {
          page: current.id,
          query: current.query,
          ...(data?.pageVersion && { pageVersion: data.pageVersion }),
        }
      : undefined,
    onPageRead:
      !blocked && eligible && (active || !props.sessionId)
        ? onPageRead
        : undefined,
  };
}
