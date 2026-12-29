import type { WebRouteDefinition } from "@brains/sdk/internal/interface-runtime";
import { resolveStudioChatApiPath } from "./chat-workspace";
import type { EditorRouteOptions } from "./editor-contracts";
import { jsonResponse } from "./editor-response";
import type { ApiRoute, RequireAccess } from "./editor-route-guard";
import { clearFromBrains } from "./other-brains";
import { publishedFile, publishedRecords } from "./published-library";
import {
  manageRecordSharing,
  sharedFile,
  sharedRecords,
} from "./record-sharing";
import { searchSharedRecords } from "./shared-search";
import type { StudioContext } from "./studio-context";

/**
 * What a session reads of entries other people shared with it, what the
 * brain publishes, and how an Admin shares a record.
 */
export function sharingRoutes({
  api,
  getContext,
  options,
  requireAccess,
  requireTrustedAccess,
}: {
  api: ApiRoute;
  getContext: () => StudioContext;
  options: Pick<EditorRouteOptions, "sharedChat" | "recordAuditEvent">;
  requireAccess: RequireAccess;
  requireTrustedAccess: RequireAccess;
}): WebRouteDefinition[] {
  return [
    api(
      "GET",
      "shared-records",
      { level: "active" },
      async (request, access): Promise<Response> => {
        const context = getContext();
        return sharedRecords(
          context,
          request,
          access,
          Boolean(
            options.sharedChat &&
            access.permissionLevel !== "public" &&
            resolveStudioChatApiPath(context),
          ),
        );
      },
    ),
    // Keep search terms out of URLs, access logs and browser history.
    api(
      "POST",
      "shared-search",
      { level: "active", sameOrigin: "json" },
      async (request, access): Promise<Response> => {
        return searchSharedRecords(
          getContext(),
          request,
          access,
          requireAccess,
        );
      },
    ),
    api(
      "POST",
      "shared-chat",
      { level: "trusted", sameOrigin: "json" },
      async (request, access): Promise<Response> => {
        const context = getContext();
        if (!options.sharedChat || !resolveStudioChatApiPath(context))
          return jsonResponse({ error: "Private chat is not configured" }, 404);
        return options.sharedChat(request, access, requireTrustedAccess);
      },
    ),
    api(
      "GET",
      "shared-file",
      { level: "active" },
      async (request, access): Promise<Response> => {
        return sharedFile(getContext(), request, access);
      },
    ),
    // Read-only on Public scope, whatever the session's role.
    api(
      "GET",
      "published-records",
      { level: "active" },
      async (request): Promise<Response> => {
        return publishedRecords(getContext(), request);
      },
    ),
    api(
      "GET",
      "published-file",
      { level: "active" },
      async (request): Promise<Response> => {
        return publishedFile(getContext(), request);
      },
    ),
    api(
      "POST",
      "record-sharing",
      { level: "admin", sameOrigin: "json" },
      async (request, access): Promise<Response> => {
        return manageRecordSharing(getContext(), request, access);
      },
    ),
    api(
      "POST",
      "clear-from-brains",
      { level: "admin", sameOrigin: "json" },
      async (request, access): Promise<Response> => {
        return clearFromBrains(
          getContext(),
          request,
          access,
          options.recordAuditEvent,
        );
      },
    ),
  ];
}
