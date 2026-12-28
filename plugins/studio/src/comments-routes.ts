import {
  commentActContract,
  commentActionSchema,
  commentListContract,
  commentWaitContract,
  type BusResult,
  type CommentPerson,
} from "@brains/contracts";
import type { WebRouteDefinition } from "@brains/sdk/internal/interface-runtime";
import type { StudioRequestAccess } from "./editor-contracts";
import { readEditorEntity } from "./editor-entity-read";
import { jsonResponse } from "./editor-response";
import type { ApiRoute } from "./editor-route-guard";
import type { StudioContext } from "./studio-context";

/**
 * Comments on a passage of an entry, read and written as the person signed
 * in. Whichever plugin keeps comments answers, and decides who may; a brain
 * without one has none, and says so, so the editor offers none.
 */
export function commentsRoutes({
  api,
  getContext,
}: {
  api: ApiRoute;
  getContext: () => StudioContext;
}): WebRouteDefinition[] {
  const ask = (): StudioContext["messaging"] => getContext().messaging;
  return [
    api("GET", "comments", { level: "trusted" }, async (request, access) => {
      const entry = entryOf(request);
      if (!entry) return invalid();
      const result = await ask().request(commentListContract, {
        ...entry,
        person: personOf(access),
      });
      // Who is reading, so the page offers them only what they may do.
      const reader = {
        me: access.principal.userId,
        admin: access.permissionLevel === "admin",
      };
      if (result.status === "unavailable") {
        return jsonResponse({
          available: false,
          threads: [],
          proposals: [],
          ...reader,
        });
      }
      return result.status === "answered"
        ? jsonResponse({
            available: true,
            seen: result.data.seen,
            threads: result.data.threads,
            proposals: result.data.proposals,
            ...reader,
          })
        : refused(result);
    }),
    // Answers when the threads of the entry change, or after a while.
    api(
      "GET",
      "comment-news",
      { level: "trusted" },
      async (request, access) => {
        const entry = entryOf(request);
        if (!entry) return invalid();
        // News of an entry is for whoever can read the entry.
        const readable = await readEditorEntity(getContext(), {
          entityType: entry.entityType,
          id: entry.entityId,
          visibilityScope: access.visibilityScope,
        });
        if (!readable) return jsonResponse({ error: "No such entry" }, 404);
        const seen = new URL(request.url).searchParams.get("seen");
        const parsed = commentWaitContract.schema.safeParse({
          ...entry,
          seen: seen ?? undefined,
        });
        if (!parsed.success) return invalid();
        return refused(await ask().request(commentWaitContract, parsed.data));
      },
    ),
    api(
      "POST",
      "comments",
      { level: "trusted", sameOrigin: "json" },
      async (request, access) => {
        const owner = request.headers.get("X-Studio-Principal");
        if (owner !== null && owner !== access.principal.userId)
          return jsonResponse(
            { error: "Account changed. Reopen the entry." },
            403,
          );
        const action = commentActionSchema.safeParse(
          await request.json().catch(() => undefined),
        );
        if (!action.success) return invalid();
        return refused(
          await ask().request(commentActContract, {
            action: action.data,
            person: personOf(access),
          }),
        );
      },
    ),
  ];
}

function personOf(access: StudioRequestAccess): CommentPerson {
  return {
    userId: access.principal.userId,
    displayName: access.principal.displayName,
    permissionLevel: access.permissionLevel,
  };
}

function entryOf(
  request: Request,
): { entityType: string; entityId: string } | undefined {
  const query = new URL(request.url).searchParams;
  const entityType = query.get("type");
  const entityId = query.get("id");
  return entityType && entityId ? { entityType, entityId } : undefined;
}

const invalid = (): Response =>
  jsonResponse({ error: "Invalid comment request" }, 400);

const STATUS: Partial<Record<string, number>> = {
  not_found: 404,
  permission_denied: 403,
  conflict: 409,
  invalid_input: 400,
};

/** What was answered, or why not, in the words the keeper of comments gave. */
function refused<T>(result: BusResult<T>): Response {
  if (result.status === "answered") return jsonResponse(result.data);
  if (result.status === "failed") {
    const status = STATUS[result.error.code];
    if (status) return jsonResponse({ error: result.error.message }, status);
  }
  return jsonResponse({ error: "Comments cannot be reached right now" }, 503);
}
