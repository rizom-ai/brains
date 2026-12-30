/** @jsxImportSource react */
import type { RouterHistory } from "@tanstack/react-router";
import type { ReactElement } from "react";
import type { StudioGrouping } from "../../src/grouping-definitions-contract";
import type { StudioGroupingQuery } from "../../src/grouping-query";
import {
  studioDocumentsPath,
  studioEntityPath,
  studioGroupingPath,
  studioImagesPath,
} from "../../src/studio-paths";
import type { EntityTypeInfo } from "./api";
import { groupingSearch } from "./grouping-url-query";
import { StudioDocumentsView } from "./studio-documents-view";
import { StudioGroupingView } from "./studio-groupings";
import { StudioImagesView } from "./studio-images-view";
import { noPublic, principalRole } from "./studio-principal";
import type { EntityOpener } from "./use-entity-opener";

/** The images or the documents, and the open one, kept in the address. */
export function StudioMediaPage(props: {
  kind: "images" | "documents";
  history: RouterHistory;
  studioBasePath: string;
  routeSearch: string;
}): ReactElement {
  const { kind, history, studioBasePath, routeSearch } = props;
  const pathTo = kind === "images" ? studioImagesPath : studioDocumentsPath;
  const picked = new URLSearchParams(routeSearch).get("id");
  const pick = (id: string | null): void => {
    // Choosing the open one again leaves nothing.
    if (id !== picked) history.push(pathTo(studioBasePath, id ?? undefined));
  };
  const openEntry = (nextType: string, id: string): void =>
    history.push(studioEntityPath(studioBasePath, nextType, id));
  return kind === "images" ? (
    <StudioImagesView
      imageId={picked}
      onPick={pick}
      // What was written about a deleted image goes with it.
      onDeleted={() =>
        history.replace(pathTo(studioBasePath), undefined, {
          ignoreBlocker: true,
        })
      }
      onOpen={openEntry}
    />
  ) : (
    <StudioDocumentsView
      role={principalRole()}
      noPublic={noPublic("document")}
      documentId={picked}
      onPick={pick}
      onOpen={openEntry}
    />
  );
}

/** One grouping's values and entries, kept in the address. */
export function StudioGroupingPage(props: {
  grouping: StudioGrouping;
  query: StudioGroupingQuery;
  types: EntityTypeInfo[];
  history: RouterHistory;
  studioBasePath: string;
  pendingOpenState: EntityOpener["pendingOpenState"];
}): ReactElement {
  const {
    grouping: activeGrouping,
    query: groupQuery,
    types,
    history,
    studioBasePath,
    pendingOpenState,
  } = props;
  return (
    <StudioGroupingView
      basePath={studioBasePath}
      grouping={activeGrouping}
      types={types}
      query={groupQuery}
      onChange={(next, options) => {
        const href = `${studioGroupingPath(studioBasePath, activeGrouping.key)}${groupingSearch(next)}`;
        const stepped =
          next.value !== groupQuery.value || next.offset !== groupQuery.offset;
        history[stepped && options?.replace !== true ? "push" : "replace"](
          href,
        );
      }}
      onOpen={(nextType, id) => {
        const pathname = studioEntityPath(studioBasePath, nextType, id);
        pendingOpenState.current = { pathname, save: { kind: "idle" } };
        history.push(pathname, {
          studioGroupingPath: `${studioGroupingPath(studioBasePath, activeGrouping.key)}${groupingSearch(groupQuery)}`,
        });
      }}
    />
  );
}
