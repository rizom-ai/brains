/** @jsxImportSource react */
import { StudioStatus } from "./studio-status";
import type { ReactElement } from "react";
import { studioCollectionPath } from "../../src/studio-paths";
import type { EntitySummary as Row, StudioNavigation } from "./api";
import { overturned } from "./project-home-model";
import { home as s } from "./project-home.styles";
import { entry, Link, type Navigate } from "./project-links";
import { editorClassName as css } from "./studio-editor.styles";
import { getStudioRouterBasePath } from "./studio-router";
import { entityTitle } from "./ui-utils";

/** What is known in a project: its library, or what conversations led to. */
export function ProjectKnowledge({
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
        <StudioStatus tone="info">
          {conversation
            ? "No decisions or insights linked yet."
            : "No linked entries yet."}
        </StudioStatus>
      )}
    </nav>
  );
}
