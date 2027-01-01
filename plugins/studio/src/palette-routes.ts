import type { WebRouteDefinition } from "@brains/sdk/internal/interface-runtime";
import { z } from "@brains/utils/zod";
import { resolveStudioChatApiPath } from "./chat-workspace";
import { toStudioWorkspaceActor } from "./editor-access";
import type { EditorRouteOptions } from "./editor-contracts";
import { jsonResponse } from "./editor-response";
import type { ApiRoute } from "./editor-route-guard";
import { studioJumpDestinations } from "./jump-destinations";
import { paletteEntries, paletteGroups } from "./palette";
import { recentLocations } from "./palette-contract";

/** What the ⌘K palette lists, and the entries related to a question. */
export function paletteRoutes({
  api,
  getContext,
  routePath,
  getEntityDisplay,
  workspaceRegistry,
}: { api: ApiRoute } & Pick<
  EditorRouteOptions,
  "getContext" | "routePath" | "getEntityDisplay" | "workspaceRegistry"
>): WebRouteDefinition[] {
  return [
    // ⌘K: the pages and entries a trusted member or an admin may open.
    api(
      "GET",
      "palette",
      { level: "trusted" },
      async (request, access): Promise<Response> => {
        const context = getContext();
        const entityDisplay = getEntityDisplay();
        const query = (new URL(request.url).searchParams.get("q") ?? "")
          .trim()
          .slice(0, 200);
        const destinations = await studioJumpDestinations({
          context,
          routePath,
          permissionLevel: access.permissionLevel,
          workspaceRegistry,
          hasChat: resolveStudioChatApiPath(context) !== undefined,
          entityDisplay,
        });
        // Commands and pages remain available even while the index warms.
        const entries = await paletteEntries({
          context,
          routePath,
          query,
          access,
          entityDisplay,
        }).catch(() => []);
        const actions = await workspaceRegistry.listPaletteActions(
          toStudioWorkspaceActor(access),
        );
        return jsonResponse(
          paletteGroups({ query, destinations, entries, actions, routePath }),
        );
      },
    ),
    // Keep questions and recent locations out of URLs. No commands or chat turn.
    api(
      "POST",
      "related-entries",
      { level: "trusted", sameOrigin: "json" },
      async (request, access): Promise<Response> => {
        const input = z
          .union([
            z.strictObject({ query: z.string().trim().min(2).max(12_000) }),
            z.strictObject({ link: z.string().trim().min(2).max(200) }),
            z.strictObject({
              recent: recentLocations,
              principal: z.string().min(1),
            }),
          ])
          .safeParse(await request.json().catch(() => null));
        if (!input.success)
          return jsonResponse({ error: "Invalid search query" }, 400);
        if (
          "principal" in input.data &&
          input.data.principal !== access.principal.userId
        )
          return jsonResponse({ error: "Selection unavailable" }, 404);
        const query =
          "query" in input.data
            ? input.data.query
            : "link" in input.data
              ? input.data.link
              : "";
        try {
          const entries = await paletteEntries({
            context: getContext(),
            routePath,
            query,
            ...("recent" in input.data
              ? { recent: input.data.recent }
              : { related: "query" in input.data }),
            access,
            entityDisplay: getEntityDisplay(),
          });
          return jsonResponse(
            paletteGroups({ query, entries, destinations: [] }),
          );
        } catch {
          // The caller can retry a failed search; a successful empty one is different.
          return jsonResponse({ error: "Entry search is unavailable" }, 503);
        }
      },
    ),
  ];
}
