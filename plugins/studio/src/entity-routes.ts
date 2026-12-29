import type { WebRouteDefinition } from "@brains/sdk/internal/interface-runtime";
import {
  trackPeerContent,
  type StudioWorkspaceRegistry,
} from "@brains/sdk/internal/service-runtime";
import { collectionMemberCounts } from "./collections";
import { handleResolveConflict } from "./editor-conflicts";
import type { EditorRouteOptions } from "./editor-contracts";
import { handleCreateEntity } from "./editor-entity-create";
import {
  handleGetEntities,
  handleGetEntityHierarchy,
} from "./editor-entity-read";
import { handleDeleteEntity, handleUpdateEntity } from "./editor-entity-update";
import { jsonResponse } from "./editor-response";
import type { ApiRoute } from "./editor-route-guard";
import { handleSaveVersion } from "./editor-translations";
import { handleUpload, UPLOAD_MAX_BODY_BYTES } from "./editor-upload";
import type { StudioContext } from "./studio-context";
import { SaveReceipts } from "./save-receipts";

/**
 * A save carries the whole entry: at most 5 MB as a file, of which JSON may
 * write every byte in six, as `\u00e9`, and its other fields.
 */
export const ENTRY_MAX_BODY_BYTES: number = 32 * 1024 * 1024;

/**
 * The Library's entries: reading, saving, translating, creating, deleting and
 * uploading them, and settling a save that conflicts.
 */
export function entityRoutes({
  api,
  apiPath,
  getContext,
  getEntityDisplay,
  workspaceRegistry,
  options,
}: {
  api: ApiRoute;
  apiPath: (suffix: string) => string;
  getContext: () => StudioContext;
  getEntityDisplay: EditorRouteOptions["getEntityDisplay"];
  workspaceRegistry: StudioWorkspaceRegistry;
  options: Pick<
    EditorRouteOptions,
    "recordAuditEvent" | "getGroupingDefinitions" | "defaultNoteVisibility"
  >;
}): WebRouteDefinition[] {
  const receipts = new SaveReceipts();
  return [
    api(
      "GET",
      "hierarchy",
      { level: "trusted" },
      async (request, access): Promise<Response> => {
        const context = getContext();
        return handleGetEntityHierarchy(
          context,
          request,
          access,
          workspaceRegistry,
          (type, entities) =>
            collectionMemberCounts(
              {
                context,
                access,
                entityDisplay: getEntityDisplay(),
                getDefinitions: options.getGroupingDefinitions,
              },
              type,
              entities,
            ),
          options.getGroupingDefinitions,
        );
      },
    ),
    api(
      "GET",
      "entities",
      { level: "trusted" },
      async (request, access): Promise<Response> => {
        const context = getContext();
        const principal = request.headers.get("X-Studio-Principal");
        if (principal !== null && principal !== access.principal.userId)
          return jsonResponse({ error: "Selection unavailable" }, 404);
        if (new URL(request.url).searchParams.has("receipt"))
          return receipts.read(context, request, access);
        return handleGetEntities(
          context,
          request,
          access,
          (type, entities) =>
            collectionMemberCounts(
              {
                context,
                access,
                entityDisplay: getEntityDisplay(),
                getDefinitions: options.getGroupingDefinitions,
              },
              type,
              entities,
            ),
          options.defaultNoteVisibility,
        );
      },
    ),
    api(
      "PUT",
      "entities",
      {
        level: "trusted",
        sameOrigin: "json",
        maxBodyBytes: ENTRY_MAX_BODY_BYTES,
      },
      async (request, access): Promise<Response> => {
        return receipts.write(request, access, (confirm) =>
          handleUpdateEntity(
            getContext(),
            request,
            access,
            options.recordAuditEvent,
            confirm,
          ),
        );
      },
    ),
    // A language version of an entry, written beside it.
    api(
      "PUT",
      "translations",
      {
        level: "trusted",
        sameOrigin: "json",
        maxBodyBytes: ENTRY_MAX_BODY_BYTES,
      },
      async (request, access): Promise<Response> => {
        // It says what the entry read here says, so it stays where that does.
        return trackPeerContent(() =>
          handleSaveVersion(
            getContext(),
            request,
            access,
            options.recordAuditEvent,
          ),
        );
      },
    ),
    // An editor settles a save of their own that lost to a newer version.
    api(
      "POST",
      "conflicts",
      { level: "trusted", sameOrigin: "json" },
      async (request, access): Promise<Response> => {
        return handleResolveConflict(getContext(), request, access);
      },
    ),
    api(
      "POST",
      "entities",
      {
        level: "trusted",
        sameOrigin: "json",
        maxBodyBytes: ENTRY_MAX_BODY_BYTES,
      },
      async (request, access): Promise<Response> => {
        // An entry made from another one read here stays where that does.
        return receipts.write(request, access, (confirm) =>
          trackPeerContent(() =>
            handleCreateEntity(
              getContext(),
              request,
              access,
              options.recordAuditEvent,
              workspaceRegistry,
              options.getGroupingDefinitions,
              confirm,
            ),
          ),
        );
      },
    ),
    api(
      "DELETE",
      "entities",
      { level: "trusted", sameOrigin: "json" },
      async (request, access): Promise<Response> => {
        return handleDeleteEntity(
          getContext(),
          request,
          access,
          options.recordAuditEvent,
        );
      },
    ),
    api(
      "POST",
      "upload",
      {
        level: "trusted",
        sameOrigin: "request",
        maxBodyBytes: UPLOAD_MAX_BODY_BYTES,
      },
      async (request, access): Promise<Response> => {
        return handleUpload(
          getContext(),
          request,
          apiPath("upload"),
          access,
          options.recordAuditEvent,
        );
      },
    ),
  ];
}
