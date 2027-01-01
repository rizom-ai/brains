import { handleRefine } from "./editor-refine";
import {
  permissionToVisibilityScope,
  type WebRouteDefinition,
} from "@brains/sdk/internal/interface-runtime";
import type { UserPermissionLevel } from "@brains/sdk/interfaces";
import {
  directorySyncStatusContract,
  entryLinkResolveContract,
} from "@brains/contracts";
import { parseEntryAddress } from "@brains/utils/entry-address";
import { cleanupRoutes } from "./cleanup-routes";
import { normalizeStudioBasePath } from "./studio-paths";
import { jsonResponse } from "./editor-response";
import { studioRouteGuards } from "./editor-route-guard";
import { commentsRoutes } from "./comments-routes";
import { changeRoutes } from "./change-routes";
import { ENTRY_MAX_BODY_BYTES, entityRoutes } from "./entity-routes";
import { paletteRoutes } from "./palette-routes";
import { roomsRoutes } from "./rooms-routes";
import { sharingRoutes } from "./sharing-routes";
import { shellRoutes } from "./shell-routes";
import { workspaceRoutes } from "./workspace-routes";
import { handleListTypes } from "./editor-type-list";
import { handleGetSchema } from "./editor-schema";
import { handleFormFile } from "./form-file";
import { handleFormTrial } from "./form-trial";
import { collectionMembersPage } from "./collections";
import { studioGroupingPageSchema } from "./grouping-query";
import { handleGroupingRead } from "./editor-groupings";
import { handlePreviewDestination } from "./editor-entity-create";
import { handleGetImagePreview } from "./editor-entity-read";
import {
  handleGetDocumentDetails,
  handleGetDocumentFile,
  handleListDocuments,
  handleUpdateDocumentDetails,
} from "./editor-document-details";
import {
  handleGetImageDetails,
  handleListImages,
  handleUpdateImageDetails,
} from "./editor-image-details";
import {
  handleAskAgent,
  handleAssist,
  handleListAgents,
} from "./editor-assist";
import {
  getTypeCapabilities,
  requireEntityAction,
  studioMutationOptions,
} from "./editor-access";
import {
  changeProjectCarrier,
  projectCarrierChangeSchema,
} from "./project-carrier";
import type {
  StudioRequestAccess,
  StudioRequestAccessResolution,
  EditorRouteOptions,
} from "./editor-contracts";
import { sectionQuerySchema } from "./section-contract";
import type { StudioContext } from "./studio-context";

export type {
  StudioRequestAccess,
  StudioTypeCapabilities,
  EditorRouteOptions,
} from "./editor-contracts";

/**
 * Routes for the first-party Studio editor: the React shell, its bundled
 * assets, install metadata and entity API. Shell and API requests require
 * an authenticated session; writes go through the entity service so
 * the entity DB stays the single authoritative writer.
 */
export function createEditorRoutes(
  options: EditorRouteOptions,
): WebRouteDefinition[] {
  const {
    routePath,
    getContext,
    resolveAuthPrincipal,
    getEntityDisplay,
    workspaceRegistry,
  } = options;
  const normalizedBase = normalizeStudioBasePath(routePath);
  const apiPath = (suffix: string): string => `${normalizedBase}/api/${suffix}`;

  const resolveRequestAccess = async (
    request: Request,
  ): Promise<StudioRequestAccessResolution> => {
    const principal = await resolveAuthPrincipal(request);
    if (principal?.status !== "active") {
      return { state: "unauthenticated" };
    }
    const visibilityScope = permissionToVisibilityScope(
      principal.permissionLevel,
    );
    return {
      state: "allowed",
      access: {
        principal,
        actor: {
          kind: "user",
          userId: principal.userId,
          ...(principal.canonicalId
            ? { canonicalId: principal.canonicalId }
            : {}),
        },
        permissionLevel: principal.permissionLevel,
        visibilityScope,
        isAnchor: principal.isAnchor,
      },
    };
  };

  const requireAccess = async (
    request: Request,
  ): Promise<StudioRequestAccess | Response> => {
    const resolution = await resolveRequestAccess(request);
    if (resolution.state === "unauthenticated") {
      return jsonResponse({ error: "Authentication required" }, 401);
    }
    return resolution.access;
  };

  const { api, requireTrustedAccess } = studioRouteGuards(
    requireAccess,
    apiPath,
  );

  return [
    ...shellRoutes({
      normalizedBase,
      getContext,
      options,
      resolveRequestAccess,
    }),
    api(
      "POST",
      "push",
      { level: "trusted", sameOrigin: "json" },
      async (request, access): Promise<Response> => {
        return (
          options.push?.(request, access.principal) ??
          jsonResponse({ available: false })
        );
      },
    ),
    ...roomsRoutes({
      api,
      getContext,
      routePath,
      assignments: options.assignments,
      roomPreferences: options.roomPreferences,
      roomPlan: options.roomPlan,
    }),
    ...commentsRoutes({ api, getContext }),
    ...(options.changes
      ? changeRoutes({ api, getContext, feed: options.changes })
      : []),
    ...cleanupRoutes({
      api,
      getContext,
      recordAuditEvent: options.recordAuditEvent,
    }),
    ...sharingRoutes({
      api,
      getContext,
      options,
      requireAccess,
      requireTrustedAccess,
    }),
    api(
      "GET",
      "types",
      { level: "active" },
      async (_request, access): Promise<Response> => {
        return handleListTypes(
          getContext(),
          getEntityDisplay(),
          workspaceRegistry,
          access,
          options.getGroupingDefinitions,
        );
      },
    ),
    ...paletteRoutes({
      api,
      getContext,
      routePath,
      getEntityDisplay,
      workspaceRegistry,
    }),
    // A link to another brain's entry, followed from the editor: its page,
    // as agent-discovery last heard of it or asks for now.
    api(
      "GET",
      "entry-link",
      { level: "trusted" },
      async (request, access): Promise<Response> => {
        return handleEntryLink(getContext(), request, access.permissionLevel);
      },
    ),
    ...workspaceRoutes({ api, getContext, workspaceRegistry, options }),
    api(
      "POST",
      "project-carrier",
      { level: "trusted", sameOrigin: "json" },
      async (request, access): Promise<Response> => {
        const change = projectCarrierChangeSchema.safeParse(
          await request.json().catch(() => undefined),
        );
        if (!change.success)
          return jsonResponse({ error: "Invalid carrier change" }, 400);
        // As the page offers it: to whoever may update a project.
        const denied = await requireEntityAction(
          getContext(),
          "project",
          "update",
          access,
        );
        if (denied) return denied;
        const outcome = await changeProjectCarrier(
          getContext(),
          {
            member: `user:${access.principal.userId}`,
            admin: access.permissionLevel === "admin",
            visibilityScope: access.visibilityScope,
            options: studioMutationOptions(access),
          },
          change.data,
        );
        return outcome.ok
          ? jsonResponse({ ok: true })
          : jsonResponse({ error: outcome.error }, outcome.status);
      },
    ),
    api("GET", "members", { level: "trusted" }, async (): Promise<Response> => {
      return jsonResponse({ members: (await options.listMembers?.()) ?? [] });
    }),
    api(
      "GET",
      "home",
      { level: "trusted" },
      async (request, access): Promise<Response> => {
        if (!options.loadHome)
          return jsonResponse({ error: "Home is unavailable" }, 404);
        return jsonResponse(await options.loadHome(access, request.signal));
      },
    ),
    api(
      "GET",
      "section",
      { level: "trusted" },
      async (request, access): Promise<Response> => {
        if (!options.loadSection)
          return jsonResponse({ error: "Sections are unavailable" }, 404);
        const query = sectionQuerySchema.safeParse(
          Object.fromEntries(new URL(request.url).searchParams),
        );
        if (!query.success)
          return jsonResponse({ error: "Unknown section" }, 400);
        return jsonResponse(
          await options.loadSection(access, query.data, request.signal),
        );
      },
    ),
    api(
      "POST",
      "form-trial",
      {
        level: "trusted",
        sameOrigin: "json",
        // The draft on trial is a whole entry, not saved yet.
        maxBodyBytes: ENTRY_MAX_BODY_BYTES,
      },
      async (request): Promise<Response> => {
        return handleFormTrial(getContext(), request);
      },
    ),
    api(
      "POST",
      "form-file",
      {
        level: "trusted",
        sameOrigin: "json",
        // The form's table goes with the file, with every text it holds.
        maxBodyBytes: ENTRY_MAX_BODY_BYTES,
      },
      async (request): Promise<Response> => {
        return handleFormFile(getContext(), request);
      },
    ),
    api(
      "GET",
      "schema",
      { level: "trusted" },
      async (request, access): Promise<Response> => {
        const principal = request.headers.get("X-Studio-Principal");
        if (principal !== null && principal !== access.principal.userId)
          return jsonResponse({ error: "Selection unavailable" }, 404);
        return handleGetSchema(getContext(), request, access, options);
      },
    ),
    api(
      "GET",
      "images",
      { level: "trusted" },
      async (request, access): Promise<Response> => {
        return handleGetImagePreview(getContext(), request, access);
      },
    ),
    api(
      "GET",
      "image-details",
      { level: "trusted" },
      async (request, access): Promise<Response> => {
        return handleGetImageDetails(getContext(), request, access);
      },
    ),
    api(
      "GET",
      "image-library",
      { level: "trusted" },
      async (request, access): Promise<Response> => {
        return handleListImages(getContext(), request, access);
      },
    ),
    api(
      "PUT",
      "image-details",
      { level: "trusted", sameOrigin: "json" },
      async (request, access): Promise<Response> => {
        return handleUpdateImageDetails(
          getContext(),
          request,
          access,
          options.recordAuditEvent,
        );
      },
    ),
    api(
      "GET",
      "document",
      { level: "trusted" },
      async (request, access): Promise<Response> => {
        return handleGetDocumentFile(getContext(), request, access);
      },
    ),
    api(
      "GET",
      "document-library",
      { level: "trusted" },
      async (request, access): Promise<Response> => {
        return handleListDocuments(getContext(), request, access);
      },
    ),
    api(
      "GET",
      "document-details",
      { level: "trusted" },
      async (request, access): Promise<Response> => {
        return handleGetDocumentDetails(getContext(), request, access);
      },
    ),
    api(
      "PUT",
      "document-details",
      { level: "trusted", sameOrigin: "json" },
      async (request, access): Promise<Response> => {
        return handleUpdateDocumentDetails(
          getContext(),
          request,
          access,
          options.recordAuditEvent,
        );
      },
    ),
    api(
      "POST",
      "destination",
      { level: "trusted", sameOrigin: "json" },
      async (request, access): Promise<Response> => {
        return handlePreviewDestination(getContext(), request, access);
      },
    ),
    ...(["catalog", "members", "usage"] as const).map((mode) =>
      api("GET", `groups/${mode}`, { level: "trusted" }, (request, access) =>
        handleGroupingRead(
          getContext(),
          request,
          access,
          mode,
          options.getGroupingDefinitions,
        ),
      ),
    ),
    api(
      "GET",
      "collection-members",
      { level: "trusted" },
      async (request, access): Promise<Response> => {
        const params = new URL(request.url).searchParams;
        const entityType = params.get("type");
        const id = params.get("id");
        if (!entityType || !id)
          return jsonResponse({ error: "type and id are required" }, 400);
        const pagination = studioGroupingPageSchema.safeParse(
          Object.fromEntries(params),
        );
        if (!pagination.success)
          return jsonResponse({ error: "Invalid collection page" }, 400);
        const context = getContext();
        if (!(await getTypeCapabilities(context, entityType, access)))
          return jsonResponse(
            { error: `Unknown entity type: ${entityType}` },
            404,
          );
        const page = await collectionMembersPage(
          {
            context,
            access,
            entityDisplay: getEntityDisplay(),
            getDefinitions: options.getGroupingDefinitions,
          },
          entityType,
          id,
          pagination.data,
          request.signal,
        );
        if (page === "unavailable")
          return jsonResponse({ error: "Members are unavailable" }, 503);
        return page
          ? jsonResponse(page)
          : jsonResponse({ error: "Not a collection" }, 404);
      },
    ),
    ...(["GET", "POST"] as const).map((method) =>
      api(
        method,
        "library-context",
        method === "POST"
          ? { level: "trusted", sameOrigin: "json" }
          : { level: "trusted" },
        async (request, access): Promise<Response> =>
          options.libraryReader?.handle(request, access.principal) ??
          new Response("Private selections unavailable", { status: 404 }),
      ),
    ),
    ...entityRoutes({
      api,
      apiPath,
      getContext,
      getEntityDisplay,
      workspaceRegistry,
      options,
    }),
    api(
      "POST",
      "assist",
      { level: "trusted", sameOrigin: "json" },
      async (request, access): Promise<Response> => {
        return handleAssist(getContext(), request, access);
      },
    ),
    api(
      "GET",
      "agents",
      { level: "trusted" },
      async (request, access): Promise<Response> => {
        return handleListAgents(getContext(), request, access);
      },
    ),
    api(
      "POST",
      "ask-agent",
      { level: "trusted", sameOrigin: "json" },
      async (request, access): Promise<Response> => {
        return handleAskAgent(getContext(), request, access);
      },
    ),
    api(
      "POST",
      "refine",
      { level: "trusted", sameOrigin: "json" },
      async (request, access): Promise<Response> => {
        return handleRefine(getContext(), request, access, getEntityDisplay());
      },
    ),
    api(
      "GET",
      "sync-status",
      { level: "admin" },
      async (): Promise<Response> => {
        return handleSyncStatus(getContext());
      },
    ),
  ];
}

/**
 * Save-pipeline status for the instrument strip: where the last write is
 * in the entity db → file export → git commit chain. Directory-sync answers
 * over the message bus; when it (or git) is absent the payload degrades to
 * nulls and the strip simply doesn't render those stations.
 */
async function handleSyncStatus(context: StudioContext): Promise<Response> {
  const result = await context.messaging.request(
    directorySyncStatusContract,
    {},
  );
  if (result.status !== "answered") {
    return jsonResponse({ directorySync: null, git: null });
  }

  return jsonResponse({
    directorySync: {
      lastSync: result.data.lastSync,
      watching: result.data.watchEnabled,
    },
    git: result.data.git,
  });
}

/**
 * Where the entry another brain's address names is: a copy held here, as
 * the person may see it; its title and page; a shared entry's text; or that
 * the brain shows no such entry or did not answer. A brain without
 * agent-discovery keeps no other brains, so none answers.
 */
async function handleEntryLink(
  context: StudioContext,
  request: Request,
  userPermissionLevel: UserPermissionLevel,
): Promise<Response> {
  const address = (
    new URL(request.url).searchParams.get("address") ?? ""
  ).trim();
  if (parseEntryAddress(address)?.brain === undefined) {
    return jsonResponse(
      { error: "Name another brain's entry: @brain/type/id" },
      400,
    );
  }
  // Studio opens a copy held here, and shows a shared entry's text.
  const result = await context.messaging.request(entryLinkResolveContract, {
    address,
    userPermissionLevel,
    readable: true,
  });
  return jsonResponse(
    result.status === "answered" ? result.data : { status: "not-answering" },
  );
}
