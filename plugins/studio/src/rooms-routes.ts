import {
  roomReadContract,
  roomSeenContract,
  roomSeenInputSchema,
  roomSendContract,
  roomSendInputSchema,
  roomsListContract,
  roomWaitContract,
  type BusResult,
} from "@brains/contracts";
import type { WebRouteDefinition } from "@brains/sdk/internal/interface-runtime";
import { jsonResponse } from "./editor-response";
import type { ApiRoute } from "./editor-route-guard";
import type { StudioContext } from "./studio-context";

/**
 * The rooms people talk in, read and written as the person signed in.
 * Whichever plugin carries the rooms answers; a brain without one has none.
 */
export function roomsRoutes({
  api,
  getContext,
}: {
  api: ApiRoute;
  getContext: () => StudioContext;
}): WebRouteDefinition[] {
  const ask = (): StudioContext["messaging"] => getContext().messaging;
  return [
    api("GET", "rooms", { level: "trusted" }, async (_request, access) => {
      const { userId } = access.principal;
      const result = await ask().request(roomsListContract, { userId });
      return result.status === "unavailable"
        ? jsonResponse({ rooms: [] })
        : answer(result);
    }),
    api(
      "GET",
      "room-messages",
      { level: "trusted" },
      async (request, access) => {
        const query = new URL(request.url).searchParams;
        const { userId } = access.principal;
        const parsed = roomReadContract.schema.safeParse({
          userId,
          roomId: query.get("room"),
          before: query.get("before") ?? undefined,
        });
        return parsed.success
          ? answer(await ask().request(roomReadContract, parsed.data))
          : invalid();
      },
    ),
    api("GET", "room-news", { level: "trusted" }, async (request, access) => {
      const query = new URL(request.url).searchParams;
      const { userId } = access.principal;
      const parsed = roomWaitContract.schema.safeParse({
        userId,
        roomId: query.get("room"),
        seen: query.get("seen") ?? undefined,
      });
      return parsed.success
        ? answer(await ask().request(roomWaitContract, parsed.data))
        : invalid();
    }),
    api(
      "POST",
      "room-seen",
      { level: "trusted", sameOrigin: "json" },
      async (request, access) => {
        const parsed = roomSeenInputSchema.safeParse(
          await request.json().catch(() => null),
        );
        const { userId } = access.principal;
        return parsed.success
          ? answer(
              await ask().request(roomSeenContract, { ...parsed.data, userId }),
            )
          : invalid();
      },
    ),
    api(
      "POST",
      "room-messages",
      { level: "trusted", sameOrigin: "json" },
      async (request, access) => {
        const parsed = roomSendInputSchema.safeParse(
          await request.json().catch(() => null),
        );
        const { userId } = access.principal;
        return parsed.success
          ? answer(
              await ask().request(roomSendContract, { ...parsed.data, userId }),
            )
          : invalid();
      },
    ),
  ];
}

const invalid = (): Response =>
  jsonResponse({ error: "Invalid room request" }, 400);

/** Why it failed stays in the brain's log; the person can only try again. */
function answer<T>(result: BusResult<T>): Response {
  return result.status === "answered"
    ? jsonResponse(result.data)
    : jsonResponse({ error: "The room cannot be reached right now" }, 503);
}
