import type { StudioWorkspaceInfo } from "./api";
import { z } from "@brains/utils/zod";
import { studioPageQuerySchema } from "@brains/contracts/studio-page-context";

export interface PagePresentation {
  tool: string;
  revision: () => number;
  query: Readonly<Record<string, string>>;
  show: (query: Record<string, string>) => void;
  /** The page changed while the brain read, so the view is a link, not a move. */
  offer: (query: Record<string, string>) => void;
}
const receipt = z.object({
  pageView: z.strictObject({
    query: studioPageQuerySchema,
    total: z.number().int().nonnegative(),
  }),
});

/**
 * The view the brain read for the page: its whole selection, also where it
 * leaves out or replaces a filter, since that is what the answer describes. A
 * read it had to correct counts once, as corrected. A single live turn only:
 * neither history nor assistant text can navigate.
 */
export function presentedQuery(
  page: Pick<PagePresentation, "tool">,
  results: readonly {
    toolName: string;
    args?: Record<string, unknown> | undefined;
    error?: unknown;
    data?: unknown;
  }[],
): Record<string, string> | undefined {
  const result = results
    .filter((r) => r.toolName === page.tool && r.args?.["present"] === true)
    .at(-1);
  if (!result || result.error) return;
  const query = receipt.safeParse(result.data).data?.pageView.query;
  if (
    !query ||
    !Object.keys(query).length ||
    Object.keys(query).some(
      (k) =>
        !/^\w[\w.-]*$/.test(k) ||
        ["id", "__proto__", "constructor", "prototype"].includes(k) ||
        !query[k],
    )
  )
    return;
  return query;
}

export type PageResults = Parameters<typeof presentedQuery>[1];
export interface ChatPageTarget {
  id: string;
  query: Record<string, string>;
}

export function chatPageTarget(
  pages: readonly Pick<
    StudioWorkspaceInfo,
    "id" | "asks" | "urlQuery" | "presentTool"
  >[],
  results: PageResults,
  current?: ChatPageTarget,
): ChatPageTarget | undefined {
  const candidates = pages.flatMap(({ id, asks, urlQuery, presentTool }) => {
    if (!asks || !urlQuery || !presentTool || (current && current.id !== id))
      return [];
    const query = presentedQuery({ tool: presentTool }, results);
    return query ? [{ id, query }] : [];
  });
  return candidates.length === 1 ? candidates[0] : undefined;
}
