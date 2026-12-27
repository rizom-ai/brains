import type { StudioWorkspaceInfo } from "./api";
import { z } from "@brains/utils/zod";
import { studioPageQuerySchema } from "@brains/contracts/studio-page-context";

export interface PagePresentation {
  tool: string;
  revision: () => number;
  query: Readonly<Record<string, string>>;
  show: (query: Record<string, string>) => void;
}
const receipt = z.object({
  pageView: z.strictObject({
    query: studioPageQuerySchema,
    total: z.number().int().nonnegative(),
  }),
});

/** A single live turn only. Neither history nor assistant text can navigate. */
export function presentedQuery(
  page: Pick<PagePresentation, "tool" | "query">,
  results: readonly {
    toolName: string;
    args?: Record<string, unknown> | undefined;
    error?: unknown;
    data?: unknown;
  }[],
): Record<string, string> | undefined {
  const requested = results.filter(
    (r) => r.toolName === page.tool && r.args?.["present"] === true,
  );
  const result = requested[0];
  if (!result || requested.length !== 1 || results.some((r) => r.error)) return;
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
  // A presentation may narrow the selection, not silently remove a filter.
  for (const [key, value] of Object.entries(page.query)) {
    if (
      !["view", "sort", "offset", "limit"].includes(key) &&
      query[key] !== value
    )
      return;
  }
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
    const query = presentedQuery(
      { tool: presentTool, query: current?.query ?? {} },
      results,
    );
    return query ? [{ id, query }] : [];
  });
  return candidates.length === 1 ? candidates[0] : undefined;
}
