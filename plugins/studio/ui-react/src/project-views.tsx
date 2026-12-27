/** @jsxImportSource react */
import type { ReactElement } from "react";
import { Button } from "@brains/app-ui-react";
import type { LibraryProject, StudioWorkspaceInfo } from "./api";
import type { SelectWorkspace } from "./use-studio-navigation-actions";
import { home as s } from "./project-home.styles";
import { editorClassName as css } from "./studio-editor.styles";

interface ProjectViewsProps {
  project: LibraryProject;
  selected: string;
  chat: boolean;
  workspaces: StudioWorkspaceInfo[];
  admitted: readonly string[];
  select: SelectWorkspace;
}

/** Ordered project slots. The provider still owns the actual page and actions. */
export function ProjectViews({
  project,
  selected,
  chat,
  workspaces,
  admitted,
  select,
}: ProjectViewsProps): ReactElement {
  const board = workspaces.find(
    (w) =>
      w.urlQuery &&
      w.lifecycle?.libraryViews?.projectBoard &&
      w.lifecycle.entityType &&
      admitted.includes(w.lifecycle.entityType),
  );
  const calendar = workspaces.find(
    (w) =>
      w.urlQuery &&
      w.opens?.projectCalendar &&
      admitted.includes(w.opens.entityType),
  );
  const local = (view: string): void =>
    select("studio:projects", {
      id: project.id,
      ...(view !== "overview" && { view }),
    });
  const slots: { label: string; open: () => void }[] = [
    { label: "Overview", open: () => local("overview") },
    ...(chat
      ? [{ label: "Conversation", open: (): void => local("conversation") }]
      : []),
    { label: "Knowledge", open: () => local("knowledge") },
    ...(board
      ? [
          {
            label: "Board",
            open: (): void =>
              select(board.id, {
                projectScope: project.id,
                projectKey: project.grouping,
                project: project.value,
              }),
          },
        ]
      : []),
    ...(calendar
      ? [
          {
            label: "Calendar",
            open: (): void => select(calendar.id, { projectScope: project.id }),
          },
        ]
      : []),
  ];
  return (
    <nav aria-label="Project views" className={css("", s.line, s.views)}>
      {slots.map(({ label, open }) => {
        const active = selected === label.toLowerCase();
        return (
          <Button
            key={label}
            type="button"
            variant={active ? "outline" : "ghost"}
            aria-current={active ? "page" : undefined}
            onClick={open}
          >
            {label}
          </Button>
        );
      })}
    </nav>
  );
}
