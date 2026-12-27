/** @jsxImportSource react */
import { useEffect, useRef, useState, type ReactElement } from "react";
import { useQuery } from "@tanstack/react-query";
import { Button, useAppFetch } from "@brains/app-ui-react";
import { createChatClient } from "@brains/contracts/chat";
import { STUDIO_CHAT_WORKSPACE_ID } from "../../src/chat-workspace";
import { studioCollectionPath, studioEntityPath } from "../../src/studio-paths";
import type { LibraryContext } from "../../src/library-context";
import { collectionSearch } from "./collection-url-query";
import { getStudioRouterBasePath } from "./studio-router";
import type { StudioWorkspaceInfo } from "./api";
import type { SelectWorkspace } from "./use-studio-navigation-actions";
import { studioPrincipalId } from "./ui-utils";
import { useStudioApi } from "./studio-api-context";
import { StudioStatus } from "./studio-status";
import { selectionFollowup } from "./selection-followup";
import {
  LibraryView,
  PresentationSwitch,
  type LibraryMode,
} from "./library-view";
import { usePhoneLayout } from "./use-phone-layout";

export function AskSelection({
  workspaces,
  select,
  selection,
}: {
  workspaces: StudioWorkspaceInfo[];
  select: SelectWorkspace;
  selection: LibraryContext;
}): ReactElement | null {
  const api = useStudioApi(),
    fetch = useAppFetch(),
    principal = studioPrincipalId();
  const [state, setState] = useState<"idle" | "starting" | "error">("idle");
  const mounted = useRef(false);
  useEffect(() => {
    mounted.current = true;
    return (): void => {
      mounted.current = false;
    };
  }, []);
  const apiPath = workspaces.find(
    (w) => w.id === STUDIO_CHAT_WORKSPACE_ID,
  )?.chatApiPath;
  if (!apiPath || !principal) return null;
  const start = async (): Promise<void> => {
    if (state === "starting") return;
    setState("starting");
    const active = (): boolean =>
      mounted.current && principal === studioPrincipalId();
    try {
      const id = await api.saveLibraryContext(principal, selection);
      if (!active()) return;
      // Open a new, private context directly. Never adopt or replace the general Chat draft.
      const { conversationId } = await createChatClient({
        apiPath,
        fetch,
      }).openContextSession({
        version: 1,
        sourceId: "studio-library",
        itemId: id,
        titleSeed:
          `Library · ${workspaces.find((w) => w.id === selection.provider)?.label ?? selection.entityType}`.slice(
            0,
            48,
          ),
      });
      if (active())
        select(STUDIO_CHAT_WORKSPACE_ID, { session: conversationId });
    } catch {
      // Either write may have succeeded before its response was lost. Show
      // the same uncertain result without exposing server details or retrying.
      if (active()) setState("error");
    }
  };
  return (
    <>
      <Button
        type="button"
        variant="ghost"
        disabled={state === "starting"}
        onClick={() => void start()}
      >
        Ask in Chat
      </Button>
      {state === "error" && (
        <StudioStatus tone="error">
          Could not confirm the private conversation. Check Chat before trying
          again.
        </StudioStatus>
      )}
    </>
  );
}

export function PrivateSelection({
  id,
  session,
  workspaces,
  navigate,
  question,
}: {
  id: string;
  session: string;
  workspaces: StudioWorkspaceInfo[];
  navigate: (href: string) => void;
  question: string;
}): ReactElement {
  const api = useStudioApi(),
    phone = usePhoneLayout(),
    principal = studioPrincipalId();
  const [choice, setChoice] = useState<{
    question: string;
    mode: LibraryMode;
  }>();
  const current = useQuery({
    queryKey: ["studio", "private-selection", principal, session, id],
    gcTime: 0,
    staleTime: 0,
    refetchOnWindowFocus: true,
    retry: false,
    enabled: Boolean(principal),
    queryFn: ({ signal }) =>
      api.readLibraryContext(principal ?? "", id, signal),
  });
  const data = current.data;
  const workspace = workspaces.find((w) => w.id === data?.selection.provider);
  const lifecycle = workspace?.lifecycle;
  if (current.isFetching)
    return <StudioStatus>Checking the private selection…</StudioStatus>;
  if (
    !principal ||
    current.isError ||
    !data ||
    !lifecycle?.libraryViews ||
    lifecycle.entityType !== data.selection.entityType
  )
    return (
      <StudioStatus tone="error">
        Private selection unavailable. Open it again from Library.
      </StudioStatus>
    );
  const { selection, total, modes } = data;
  const intent = selectionFollowup(question, modes);
  const mode =
    choice?.question === question
      ? choice.mode
      : intent && "mode" in intent
        ? intent.mode
        : selection.mode;
  const base = getStudioRouterBasePath();
  const params = new URLSearchParams(collectionSearch(selection.query));
  params.set("display", mode);
  const href = `${studioCollectionPath(base, selection.entityType)}?${params}`;
  return (
    <section aria-label="Private Library selection">
      <h2>
        {workspace?.label} · {total}
      </h2>
      <p>
        {[
          "Private selection",
          selection.query.projectId ? "This project" : "",
          selection.query.place,
          selection.query.q,
          selection.query.status,
        ]
          .filter(Boolean)
          .join(" · ")}
      </p>
      {intent && "unsupported" in intent && (
        <p>This selection has no {intent.unsupported} view.</p>
      )}
      {intent && "clarify" in intent && <p>Which view would you like?</p>}
      <PresentationSwitch
        views={lifecycle.libraryViews}
        mode={mode}
        onChange={(next) => setChoice({ question, mode: next })}
      />
      <Button type="button" variant="ghost" onClick={() => navigate(href)}>
        Open in Library
      </Button>
      {mode === "list" && (
        <>
          <ul>
            {data.preview.map((row) => (
              <li key={row.id}>
                <Button
                  type="button"
                  variant="ghost"
                  onClick={() =>
                    navigate(
                      studioEntityPath(base, selection.entityType, row.id),
                    )
                  }
                >
                  {row.title}
                </Button>
              </li>
            ))}
          </ul>
          {total > data.preview.length && (
            <p>
              Showing the first {data.preview.length} of {total}.
            </p>
          )}
        </>
      )}
      {mode !== "list" && (
        <LibraryView
          key={mode}
          workspaceId={selection.provider}
          entityType={selection.entityType}
          lifecycle={lifecycle}
          phone={phone}
          query={selection.query}
          mode={mode}
          open={(entry, type) => navigate(studioEntityPath(base, type, entry))}
        />
      )}
    </section>
  );
}
