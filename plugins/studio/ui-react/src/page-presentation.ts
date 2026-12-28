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

/** The page Chat opens: the one the brain presented last, open already or not. */
export function chatPageTarget(
  pages: readonly Pick<
    StudioWorkspaceInfo,
    "id" | "asks" | "urlQuery" | "presentTool"
  >[],
  results: PageResults,
): ChatPageTarget | undefined {
  const shows = pages.filter((page) => page.asks && page.urlQuery);
  const tool = results
    .filter(
      (result) =>
        result.args?.["present"] === true &&
        shows.some((page) => page.presentTool === result.toolName),
    )
    .at(-1)?.toolName;
  const [page, another] = shows.filter((shown) => shown.presentTool === tool);
  if (!tool || !page || another) return;
  const query = presentedQuery({ tool }, results);
  return query && { id: page.id, query };
}
