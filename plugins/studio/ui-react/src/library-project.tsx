/** @jsxImportSource react */
import type { ReactElement } from "react";
import { useQuery } from "@tanstack/react-query";
import { Button, NativeSelect } from "@brains/app-ui-react";
import { studioWorkspacePath } from "../../src/studio-paths";
import type { StudioAppViewProps } from "./app-view-props";
import { studioPrincipalId, entityTitle } from "./ui-utils";
import { getStudioRouterBasePath } from "./studio-router";
import { workspaceUrlHref } from "./workspace-url-query";
import { useStudioApi } from "./studio-api-context";
import { readBriefs } from "./project-home-model";
import { studioKeys } from "./queries";
import { editorClassName } from "./studio-editor.styles";
import { collectionControlStyles as styles } from "./studio-collection-controls.styles";

/** Use the provider's real page, including its forms, approval flow and receipts. */
export function projectBoard(
  view: StudioAppViewProps,
  card?: string,
): { href: string; open: () => void } | undefined {
  const project = view.libraryProject;
  if (
    !project ||
    view.readError ||
    project.id !== view.collectionQuery.projectId ||
    project.grouping !== view.projectGrouping
  )
    return;
  const workspace = view.workspaces.find(
    (w) =>
      w.lifecycle?.entityType === view.entityType &&
      w.lifecycle.libraryViews?.projectBoard &&
      w.urlQuery,
  );
  if (workspace?.opens?.entityType !== view.entityType) return;
  const query = {
    project: project.value,
    projectKey: project.grouping,
    projectScope: project.id,
    ...(card && { [workspace.opens.queryKey]: card }),
  };
  return {
    href: workspaceUrlHref(
      studioWorkspacePath(getStudioRouterBasePath(), workspace.id),
      query,
    ),
    open: () => view.selectWorkspace(workspace.id, query),
  };
}

export function LibraryProjectScope({
  view,
}: {
  view: StudioAppViewProps;
}): ReactElement | null {
  const api = useStudioApi(),
    principal = studioPrincipalId();
  const query = view.collectionQuery,
    active = query.projectId !== undefined;
  const group = view.groupings?.items.find(
    (g) =>
      g.key === view.projectGrouping &&
      view.entityType &&
      g.types.includes(view.entityType),
  );
  const key = group?.key;
  const briefs = useQuery({
    queryKey: [
      ...studioKeys.entities("project"),
      "library-picker",
      principal,
      key,
    ],
    enabled: !!principal && !!key,
    retry: false,
    gcTime: 0,
    queryFn: ({ signal }) => {
      if (!key || !principal || principal !== studioPrincipalId())
        throw Error("Project unavailable");
      return readBriefs(api, key, signal, principal);
    },
  });
  const options = briefs.isError
    ? []
    : (briefs.data ?? []).filter(
        (b) =>
          !group?.rules?.values ||
          group.rules.values.includes(String(b.frontmatter["value"])),
      );
  if (!active && !options.length) return null;
  const board = projectBoard(view);
  const selected =
    query.projectId === "" ? "unavailable" : (query.projectId ?? "");
  const current = view.libraryProject;
  const change = (projectId: string): void =>
    view.onCollectionQueryChange({
      ...query,
      projectId: projectId || undefined,
      scope: "collection",
      prefix: null,
      offset: 0,
    });
  return (
    <div className={editorClassName("", styles.projectScope)}>
      <label className={editorClassName("", styles.projectLabel)}>
        Project
        <NativeSelect
          aria-label="Project"
          xstyle={styles.projectSelect}
          value={selected}
          onChange={(event) => change(event.currentTarget.value)}
        >
          <option value="">All projects</option>
          {active && !options.some((b) => b.id === query.projectId) && (
            <option disabled value={selected}>
              {current?.title ??
                (view.readError ? "Unavailable project" : "Selected project")}
            </option>
          )}
          {options.map((brief) => {
            const title = entityTitle(brief),
              value = String(brief.frontmatter["value"]);
            return (
              <option key={brief.id} value={brief.id}>
                {title === value ? title : `${title} · ${value}`}
              </option>
            );
          })}
        </NativeSelect>
      </label>
      {board && (
        <Button type="button" variant="ghost" onClick={board.open}>
          Open project Board
        </Button>
      )}
    </div>
  );
}
