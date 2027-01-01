/** @jsxImportSource react */
import type { ReactElement, ReactNode } from "react";
import { studioEntityPath, studioWorkspacePath } from "../../src/studio-paths";
import type { EntitySummary as Row } from "./api";
import { isPlainLinkClick } from "./link-click";
import { home as s } from "./project-home.styles";
import { editorClassName as css } from "./studio-editor.styles";
import { getStudioRouterBasePath } from "./studio-router";

export const boardId = "action-board:board";
export const inboxId = "unified-inbox:inbox";

export type Navigate = (url: string) => void;

export function projectUrl(id?: string): string {
  const base = studioWorkspacePath(
    getStudioRouterBasePath(),
    "studio:projects",
  );
  return id ? `${base}?${new URLSearchParams({ id })}` : base;
}

export function entry(row: Row): string {
  return studioEntityPath(getStudioRouterBasePath(), row.entityType, row.id);
}

export function Link({
  to,
  navigate,
  standalone,
  children,
}: {
  to: string;
  navigate: Navigate;
  standalone?: boolean;
  children: ReactNode;
}): ReactElement {
  return (
    <a
      href={to}
      className={css("", s.link, standalone && s.rowLink)}
      onClick={(event) => {
        if (isPlainLinkClick(event)) {
          event.preventDefault();
          navigate(to);
        }
      }}
    >
      {children}
    </a>
  );
}
