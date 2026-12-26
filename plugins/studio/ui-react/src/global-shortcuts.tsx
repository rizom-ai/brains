import { Button } from "@brains/app-ui-react";
import type { ReactElement } from "react";
import type { StudioWorkspaceInfo } from "./api";
import { isPlainLinkClick } from "./link-click";
import { home } from "./project-home.styles";
import { editorClassName } from "./studio-editor.styles";
import { globalDestinations } from "./studio-navigation-model";
import { getStudioRouterBasePath } from "./studio-router";

export function GlobalShortcuts({
  workspaces,
  navigate,
  includeProjects = false,
}: {
  workspaces: readonly StudioWorkspaceInfo[];
  navigate: (href: string) => void;
  includeProjects?: boolean;
}): ReactElement | null {
  const links = globalDestinations(
    workspaces,
    getStudioRouterBasePath(),
    includeProjects,
  );
  if (!links.length) return null;
  return (
    <nav
      aria-label="Open a view"
      className={editorClassName("", home.line, home.shortcuts)}
    >
      {links.map(({ id, label, href }) => (
        <Button key={id} asChild variant="outline">
          <a
            href={href}
            onClick={(event) => {
              if (isPlainLinkClick(event)) {
                event.preventDefault();
                navigate(href);
              }
            }}
          >
            {label}
          </a>
        </Button>
      ))}
    </nav>
  );
}
