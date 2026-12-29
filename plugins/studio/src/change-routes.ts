import { isVisibleWithinScope } from "@brains/contracts";
import type { WebRouteDefinition } from "@brains/sdk/internal/interface-runtime";
import type { EntryNews } from "./change-contract";
import type { ChangeFeed, EntryChange } from "./change-feed";
import type { StudioRequestAccess } from "./editor-contracts";
import { jsonResponse } from "./editor-response";
import type { ApiRoute } from "./editor-route-guard";
import { readWorkEntity } from "./group-notes";
import type { StudioContext } from "./studio-context";

/** How long a page waits before it is told that nothing changed. */
const WAIT_MS = 25_000;

/**
 * What changed in the brain, for the page that is open. A person hears only
 * of entries they can read; of any other they are not told that it exists.
 */
export function changeRoutes({
  api,
  getContext,
  feed,
}: {
  api: ApiRoute;
  getContext: () => StudioContext;
  feed: ChangeFeed;
}): WebRouteDefinition[] {
  return [
    api("GET", "changes", { level: "trusted" }, async (request, access) => {
      const seen = new URL(request.url).searchParams.get("seen") ?? undefined;
      const news = await feed.wait(seen, WAIT_MS, request.signal);
      const distinct = [
        ...new Map(
          news.changes.map((change) => [
            `${change.entityType}\n${change.entityId}`,
            change,
          ]),
        ).values(),
      ];
      const readable = await Promise.all(
        distinct.map((change) => canHear(getContext(), change, access)),
      );
      return jsonResponse({
        seen: news.seen,
        missed: news.missed,
        ...(readable.includes(false) && { recheck: true }),
        changes: distinct
          .filter((_, index) => readable[index])
          .map(({ entityType, entityId }) => ({ entityType, entityId })),
      } satisfies EntryNews);
    }),
  ];
}

async function canHear(
  context: StudioContext,
  { entityType, entityId, deletedAt }: EntryChange,
  access: StudioRequestAccess,
): Promise<boolean> {
  if (deletedAt) return isVisibleWithinScope(deletedAt, access.visibilityScope);
  if (!context.entityService.getEntityTypes().includes(entityType))
    return false;
  return (
    (await readWorkEntity(context, access, { entityType, id: entityId })) !==
    null
  );
}
