import type { RouterHistory } from "@tanstack/react-router";
import type { StudioMediaCounts } from "../../src/editor-contracts";
import {
  studioDocumentsPath,
  studioGroupingPath,
  studioImagesPath,
  type StudioPathTarget,
} from "../../src/studio-paths";
import type { LibraryNavigation } from "./grouping-url-query";

/** The Library's groupings and media pages, and which of them is open. */
export function studioLibraryNavigation(input: {
  history: RouterHistory;
  studioBasePath: string;
  routeTarget: StudioPathTarget;
  groupings: LibraryNavigation["groupings"]["items"];
  activeGrouping: string | null;
  mediaCounts: StudioMediaCounts | undefined;
}): LibraryNavigation {
  const { history, studioBasePath, routeTarget, groupings } = input;
  return {
    groupings: {
      items: groupings,
      active: input.activeGrouping,
      onSelect: (key) => history.push(studioGroupingPath(studioBasePath, key)),
    },
    media: {
      counts: input.mediaCounts ?? {},
      active:
        routeTarget.kind === "images" || routeTarget.kind === "documents"
          ? routeTarget.kind
          : null,
      onSelect: (page) =>
        history.push(
          page === "images"
            ? studioImagesPath(studioBasePath)
            : studioDocumentsPath(studioBasePath),
        ),
    },
  };
}
