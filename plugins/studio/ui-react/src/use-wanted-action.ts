import { useRouter, useRouterState } from "@tanstack/react-router";
import { useEffect, useState } from "react";

const ASKED = /^#?action-(.+)$/;

/** A page's action whose form its visitor came for. */
export interface WantedAction {
  name: string;
  /** Another for each time it was asked for: its form opens once for each. */
  visit: number;
}

/**
 * The action the address asks for, as ⌘K's do, on the workspace it names.
 * The address stops asking at once, so reading the page again or going back
 * to it opens nothing; on another page nothing is asked.
 */
export function useWantedAction(
  workspaceId: string | null,
): WantedAction | null {
  const { history } = useRouter();
  const asked = useRouterState({
    select: ({ location }) => ASKED.exec(location.hash)?.[1] ?? null,
  });
  const [wanted, setWanted] = useState<WantedAction | null>(null);
  useEffect(() => (): void => setWanted(null), [workspaceId]);
  useEffect(() => {
    if (asked === null || workspaceId === null) return;
    setWanted((last) => ({ name: asked, visit: (last?.visit ?? 0) + 1 }));
    const { pathname, search, state } = history.location;
    history.replace(`${pathname}${search}`, state, { ignoreBlocker: true });
  }, [asked, workspaceId, history]);
  return wanted;
}
