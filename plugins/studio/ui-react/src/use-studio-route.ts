import {
  useRouter,
  useRouterState,
  type HistoryState,
  type RegisteredRouter,
} from "@tanstack/react-router";
import { useMemo } from "react";
import {
  STUDIO_CHAT_ROUTE_PATH,
  STUDIO_CHAT_WORKSPACE_ID,
} from "../../src/chat-workspace";
import { parseStudioPath, type StudioPathTarget } from "../../src/studio-paths";
import { getStudioRouterBasePath } from "./studio-router";

export interface StudioRoute {
  router: RegisteredRouter;
  routePathname: string;
  routeSearch: string;
  routeState: HistoryState;
  studioBasePath: string;
  routeTarget: StudioPathTarget;
  /** The address asks for a new entry of the collection it is in. */
  createMode: boolean;
}

/** The address Studio is at, and what it points to. */
export function useStudioRoute(): StudioRoute {
  const router = useRouter();
  const routePathname = useRouterState({
    select: (state) => state.location.pathname,
  });
  const routeSearch = useRouterState({
    select: (state) => state.location.searchStr,
  });
  const routeState = useRouterState({
    select: (state) => state.location.state,
  });
  const studioBasePath = getStudioRouterBasePath();
  const routeTarget = useMemo(
    () =>
      routePathname === STUDIO_CHAT_ROUTE_PATH
        ? ({
            kind: "workspace",
            workspaceId: STUDIO_CHAT_WORKSPACE_ID,
          } as const)
        : parseStudioPath(routePathname, studioBasePath),
    [routePathname, studioBasePath],
  );
  const createMode = useMemo(
    () =>
      routeTarget.kind === "collection" &&
      new URLSearchParams(routeSearch).get("mode") === "create",
    [routeSearch, routeTarget],
  );
  return {
    router,
    routePathname,
    routeSearch,
    routeState,
    studioBasePath,
    routeTarget,
    createMode,
  };
}
