import type { RegisteredRouter } from "@tanstack/react-router";
import { useEffect } from "react";
import { STUDIO_ACCOUNT_WORKSPACE_ID } from "../../src/account-workspace";
import {
  studioWorkspacePath,
  type StudioPathTarget,
} from "../../src/studio-paths";
import type { StudioWorkspaceInfo } from "./api";
import { ownPageHref } from "./own-page";

/**
 * Leads an address to the page that shows it: a workspace's section on the
 * Account, or the page a kind of entry has of its own. Returns that page's
 * address while it is being led there.
 */
export function useStudioRedirects(input: {
  router: Pick<RegisteredRouter, "history">;
  studioBasePath: string;
  routeTarget: StudioPathTarget;
  routeSearch: string;
  askRoomId: string | null;
  workspaces: StudioWorkspaceInfo[];
  activeWorkspace: StudioWorkspaceInfo | undefined;
}): string | null {
  const {
    router,
    studioBasePath,
    routeTarget,
    routeSearch,
    askRoomId,
    workspaces,
    activeWorkspace,
  } = input;
  // A workspace placed on the Account opens as its section there, keeping
  // the query it was opened with.
  const placedOnAccount =
    activeWorkspace?.section === "account" ? activeWorkspace.id : null;
  useEffect(() => {
    if (!placedOnAccount) return;
    const search = new URLSearchParams(routeSearch);
    search.set("section", placedOnAccount);
    router.history.replace(
      `${studioWorkspacePath(studioBasePath, STUDIO_ACCOUNT_WORKSPACE_ID)}?${search.toString()}`,
    );
  }, [placedOnAccount, routeSearch, router, studioBasePath]);
  const ownPagePath =
    askRoomId === null
      ? ownPageHref(workspaces, routeTarget, routeSearch, studioBasePath)
      : null;
  useEffect(() => {
    if (ownPagePath !== null)
      router.history.replace(ownPagePath, router.history.location.state);
  }, [ownPagePath, router]);
  return ownPagePath;
}
