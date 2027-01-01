import {
  connectionPath,
  connectionViewSchema,
  type ConnectionInstance,
  type ConnectionType,
  type ConnectionView,
} from "@brains/contracts/owner-connection";
import { useQueries } from "@tanstack/react-query";
import { studioWorkspacePath } from "../../src/studio-paths";
import type { SectionLine } from "../../src/section-contract";
import type { StudioWorkspaceInfo } from "./api";
import { useStudioApi } from "./studio-api-context";
import { getStudioRouterBasePath } from "./studio-router";

const STATE_WORDS: Record<ConnectionInstance["state"], string> = {
  saved: "Saved",
  started: "Listener started",
  paused: "Paused",
  stopped: "Needs attention",
  blocked: "Blocked by policy",
};

/** How a connection stands, in the service's own words where it has any. */
export function connectionStanding({
  state,
  status,
}: ConnectionInstance): string {
  return status?.text ?? STATE_WORDS[state];
}

/** One that is paused was paused by someone; one still syncing will say so. */
function isBroken({ state, status }: ConnectionInstance): boolean {
  return status
    ? !status.ok && !status.pending
    : state === "stopped" || state === "blocked";
}

const REFRESH_MS = 30_000;

/**
 * The connections that do not work, from the pages that manage them. Each
 * service answers for its own, so they are asked from here as those pages do.
 */
export function useConnectionAttention(
  workspaces: readonly StudioWorkspaceInfo[],
): { lines: SectionLine[]; pending: boolean } {
  const api = useStudioApi();
  const asked = workspaces.flatMap((page) =>
    (page.connections ?? []).map((type) => ({ page, type })),
  );
  const answers = useQueries({
    queries: asked.map(({ type }) => ({
      queryKey: ["studio", "connection-attention", type.id],
      queryFn: async ({
        signal,
      }: {
        signal: AbortSignal;
      }): Promise<ConnectionView> => {
        const response = await api.fetch(connectionPath(type.id), {
          mode: "same-origin",
          cache: "no-store",
          redirect: "error",
          signal,
        });
        if (!response.ok) throw new Error("Unavailable");
        return connectionViewSchema.parse(await response.json());
      },
      refetchInterval: REFRESH_MS,
    })),
  });
  return {
    pending: answers.some(({ isPending }) => isPending),
    lines: asked.flatMap(({ page, type }, index) =>
      linesOf(page, type, answers[index]),
    ),
  };
}

function linesOf(
  page: StudioWorkspaceInfo,
  type: ConnectionType,
  answer: { data?: ConnectionView | undefined; isError: boolean } | undefined,
): SectionLine[] {
  const place = {
    href: studioWorkspacePath(getStudioRouterBasePath(), page.id),
    page: page.id,
  };
  if (answer?.isError)
    return [
      {
        ...place,
        id: type.id,
        title: type.title,
        detail: "Its state could not be read",
      },
    ];
  return (answer?.data?.instances ?? []).filter(isBroken).map((instance) => ({
    ...place,
    id: `${type.id}:${instance.id}`,
    title: instance.name ?? type.title,
    detail: connectionStanding(instance),
    tone: "warn",
  }));
}
