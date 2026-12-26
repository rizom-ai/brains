import { Button } from "@brains/app-ui-react";
import { z } from "@brains/utils/zod";
import { useEffect, useRef, type ReactElement } from "react";
import { historyEntry, tabPlace } from "./tab-places";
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
  const nav = useRef<HTMLElement>(null);
  const entry = historyEntry();
  const key = entry && `global-shortcut:${entry}`;
  useEffect(() => {
    const place = tabPlace(key, z.string());
    if (!place.saved || !nav.current) return;
    const link = Array.from(nav.current.querySelectorAll("a")).find(
      (a) => a.getAttribute("href") === place.saved,
    );
    if (link && document.activeElement === document.body) {
      link.focus();
      place.save("");
    }
  }, [key]);
  if (!links.length) return null;
  return (
    <nav
      ref={nav}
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
                tabPlace(key, z.string()).save(href);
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
