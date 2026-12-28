import { handleRefine } from "./editor-refine";
import { pageVersion } from "./page-reference";
import { paletteEntries, paletteGroups } from "./palette";
import { recentLocations } from "./palette-contract";
import { studioJumpDestinations } from "./jump-destinations";
import {
  issuerFromRequest,
  permissionToVisibilityScope,
  type WebRouteDefinition,
} from "@brains/sdk/internal/interface-runtime";
import { canWriteVisibility } from "@brains/sdk/internal/entity-runtime";
import {
  hasPermission,
  trackPeerContent,
} from "@brains/sdk/internal/service-runtime";
import { sdkErrorHttpStatus, toSdkError } from "@brains/contracts";
import type { studioAssetManifestSchema } from "./ui-assets";
import type { UserPermissionLevel } from "@brains/sdk/interfaces";
import {
  MCP_INTERACTION_ID,
  WEBDAV_INTERACTION_ID,
  directorySyncStatusContract,
  entryLinkResolveContract,
} from "@brains/contracts";
import { z } from "@brains/utils/zod";
import { parseEntryAddress } from "@brains/utils/entry-address";
import { renderEditorShellHtml, studioShellPolicy } from "./editor-shell";
import { studioAppRoutes } from "./installable";
import { cleanupRoutes } from "./cleanup-routes";
import { normalizeStudioBasePath } from "./studio-paths";
import {
  resolveStudioChatApiPath,
  STUDIO_CHAT_ROUTE_PATH,
} from "./chat-workspace";
import type { StudioWorkspaceRegistry } from "@brains/sdk/internal/service-runtime";
import { jsonResponse } from "./editor-response";
import { studioRouteGuards } from "./editor-route-guard";
import { commentsRoutes } from "./comments-routes";
import { changeRoutes } from "./change-routes";
import { roomsRoutes } from "./rooms-routes";
import { sharingRoutes } from "./sharing-routes";
import { readStudioAssetManifest, serveStudioAsset } from "./studio-assets";
import { handleListTypes } from "./editor-type-list";
import { handleGetSchema } from "./editor-schema";
import { handleFormFile } from "./form-file";
import { handleFormTrial } from "./form-trial";
import { collectionMembersPage, collectionMemberCounts } from "./collections";
import { handleGroupingRead } from "./editor-groupings";
import {
  defaultVisibility,
  handleCreateEntity,
  handlePreviewDestination,
} from "./editor-entity-create";
import {
  handleGetEntities,
  handleGetEntityHierarchy,
  handleGetImagePreview,
} from "./editor-entity-read";
import { handleDeleteEntity, handleUpdateEntity } from "./editor-entity-update";
import { handleSaveVersion } from "./editor-translations";
import { handleResolveConflict } from "./editor-conflicts";
import { handleUpload, UPLOAD_MAX_BODY_BYTES } from "./editor-upload";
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
  toStudioWorkspaceActor,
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
import type { StudioContext } from "./studio-context";
import { ownView } from "./group-notes";
import { projectMembership } from "./project-selection";

export type {
  StudioRequestAccess,
  StudioTypeCapabilities,
  EditorRouteOptions,
} from "./editor-contracts";

/**
 * A save carries the whole entry: at most 5 MB as a file, of which JSON may
 * write every byte in six, as `\u00e9`, and its other fields.
 */
const ENTRY_MAX_BODY_BYTES = 32 * 1024 * 1024;

const workspaceActionPayloadSchema = z.object({
  id: z.string().trim().min(1),
  action: z.unknown(),
});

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
  const shellPath = normalizedBase || "/";
  const brandName = (): string =>
    getContext().identity.getProfile().name.trim() || "Brain";
  const assetPrefix = `${normalizedBase}/assets`;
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

  const serveShell = async (request: Request): Promise<Response> => {
    const requestUrl = new URL(request.url);
    const nativeChat = requestUrl.pathname === STUDIO_CHAT_ROUTE_PATH;
    const returnTo = `${requestUrl.pathname}${requestUrl.search}`;
    const resolution = await resolveRequestAccess(request);
    if (resolution.state === "unauthenticated") {
      return new Response(null, {
        status: 302,
        headers: {
          Location: `/login?return_to=${encodeURIComponent(returnTo)}`,
          "Cache-Control": "no-store",
        },
      });
    }
    if (nativeChat && !resolveStudioChatApiPath(getContext())) {
      return new Response("Chat is not configured", { status: 404 });
    }
    const context = getContext();
    const dashboardHref = context.routeByRole("dashboard")?.fullPath;
    const [mcpUrl, davUrl] = await Promise.all(
      [MCP_INTERACTION_ID, WEBDAV_INTERACTION_ID].map((interactionId) =>
        resolveInteractionUrl(
          context,
          request,
          resolution.access.principal.role,
          interactionId,
        ),
      ),
    );
    let manifest: z.output<typeof studioAssetManifestSchema>;
    try {
      manifest = await readStudioAssetManifest();
    } catch {
      // A missing or invalid build must not advertise stale or mutable assets.
      return new Response("Studio editor UI assets not built", {
        status: 503,
        headers: { "Cache-Control": "no-store" },
      });
    }
    const levels = await Promise.all(
      ["note", "document"].map(async (type) => ({
        type,
        level: await defaultVisibility(context, resolution.access, type),
      })),
    );
    const noPublic = levels.flatMap(({ type, level }) =>
      level === "public" ? [] : [type],
    );
    const nonce = crypto.randomUUID();
    return new Response(
      renderEditorShellHtml({
        nonce,
        assetPath: `${assetPrefix}/${manifest.entrypoints.script}`,
        stylesheetPath: `${assetPrefix}/${manifest.entrypoints.stylesheet}`,
        basePath: shellPath,
        sharedNotes:
          noPublic.includes("note") ||
          (options.defaultNoteVisibility === "shared" &&
            canWriteVisibility(resolution.access.permissionLevel, "shared")),
        noPublic,
        sessionHref: `/logout?return_to=${encodeURIComponent(returnTo)}`,
        dashboardHref: `${dashboardHref ?? "/dashboard"}?view=public`,
        // A brain with a public site offers it from the account menu.
        siteHref: context.hasPlugin("site-builder")
          ? context.siteUrl
          : undefined,
        brandName: brandName(),
        principal: {
          id: resolution.access.principal.userId,
          displayName: resolution.access.principal.displayName,
          role: resolution.access.principal.role,
        },
        mcpUrl,
        davUrl,
      }),
      {
        headers: {
          "Content-Type": "text/html; charset=utf-8",
          "Cache-Control": "no-store",
          // No other site may frame Studio and overlay a click on it.
          "X-Frame-Options": "DENY",
          "Content-Security-Policy": studioShellPolicy(nonce),
        },
      },
    );
  };

  return [
    {
      path: STUDIO_CHAT_ROUTE_PATH,
      method: "GET",
      public: true,
      role: "studio-chat",
      handler: serveShell,
    },
    {
      path: shellPath,
      method: "GET",
      public: true,
      role: "studio",
      handler: serveShell,
    },
    {
      path: `${normalizedBase}/entities`,
      match: "prefix",
      method: "GET",
      public: true,
      handler: serveShell,
    },
    {
      path: `${normalizedBase}/groups`,
      match: "prefix",
      method: "GET",
      public: true,
      handler: serveShell,
    },
    {
      path: `${normalizedBase}/images`,
      method: "GET",
      public: true,
      handler: serveShell,
    },
    {
      path: `${normalizedBase}/documents`,
      method: "GET",
      public: true,
      handler: serveShell,
    },
    {
      path: `${normalizedBase}/workspaces`,
      match: "prefix",
      method: "GET",
      public: true,
      role: "studio-workspaces",
      handler: serveShell,
    },
    {
      path: assetPrefix,
      match: "prefix",
      method: "GET",
      public: true,
      handler: (request): Promise<Response> =>
        serveStudioAsset(request, assetPrefix),
    },
    ...studioAppRoutes(normalizedBase, () => ({
      name: brandName(),
      hasChat: Boolean(resolveStudioChatApiPath(getContext())),
    })),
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
        const destinations = studioJumpDestinations({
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
        const query = "query" in input.data ? input.data.query : "";
        try {
          const entries = await paletteEntries({
            context: getContext(),
            routePath,
            query,
            ...("recent" in input.data
              ? { recent: input.data.recent }
              : { related: true }),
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
    api(
      "GET",
      "workspace",
      { level: "active" },
      async (request, access): Promise<Response> => {
        return handleGetWorkspace(
          workspaceRegistry,
          request,
          access,
          getContext(),
          options.getGroupingDefinitions,
          options.pageOrders,
        );
      },
    ),
    api(
      "POST",
      "workspace",
      { level: "active", sameOrigin: "json" },
      async (request, access): Promise<Response> => {
        return handleWorkspaceAction(workspaceRegistry, request, access);
      },
    ),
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
        );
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
        return handleUpdateEntity(
          getContext(),
          request,
          access,
          options.recordAuditEvent,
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
        return trackPeerContent(() =>
          handleCreateEntity(
            getContext(),
            request,
            access,
            options.recordAuditEvent,
            workspaceRegistry,
            options.getGroupingDefinitions,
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

async function handleGetWorkspace(
  workspaceRegistry: StudioWorkspaceRegistry,
  request: Request,
  access: StudioRequestAccess,
  context: StudioContext,
  definitions: EditorRouteOptions["getGroupingDefinitions"],
  pageOrders: EditorRouteOptions["pageOrders"],
): Promise<Response> {
  const searchParams = new URL(request.url).searchParams;
  const id = searchParams.get("id");
  if (!id) {
    return jsonResponse({ error: "id query parameter is required" }, 400);
  }

  const workspace = workspaceRegistry.get(id);
  if (!workspace) {
    return jsonResponse({ error: `Unknown Studio workspace: ${id}` }, 404);
  }

  const actor = toStudioWorkspaceActor(access);
  if (!(await workspace.accessHandler(actor))) {
    return jsonResponse({ error: `Unknown Studio workspace: ${id}` }, 404);
  }

  try {
    if (workspace.ask?.presentTool && searchParams.getAll("project").length > 1)
      return jsonResponse({ error: "Invalid project selection" }, 400);
    const query = workspaceQueryFromSearchParams(searchParams);
    let project;
    if (searchParams.has("projectScope")) {
      const [scope, ...extra] = searchParams.getAll("projectScope");
      const calendar = workspace.opens?.projectCalendar;
      const type =
        calendar || workspace.opens?.projectBoard
          ? workspace.opens?.entityType
          : undefined;
      const unavailable = (): Response =>
        jsonResponse({ error: "Project view unavailable" }, 404);
      if (
        !scope ||
        extra.length ||
        searchParams.getAll("id").length !== 1 ||
        !type ||
        request.headers.get("X-Studio-Principal") !== access.principal.userId
      )
        return unavailable();
      const membership = await projectMembership(
        context,
        access,
        definitions,
        await ownView(context, access),
        scope,
        type,
      );
      if (membership instanceof Response) return membership;
      project = { id: scope, ...membership };
      if (calendar)
        query["projectScope"] = JSON.stringify({
          grouping: membership.grouping,
          value: membership.value,
        });
      else {
        if (
          query["project"] !== membership.value ||
          query["projectKey"] !== membership.grouping ||
          searchParams.getAll("project").length !== 1 ||
          searchParams.getAll("projectKey").length !== 1
        )
          return unavailable();
        delete query["projectScope"];
      }
    }
    const data = await workspace.dataProvider(actor, query, request.signal);
    const version = workspace.ask?.presentTool
      ? pageVersion(
          actor.userId,
          workspace.id,
          workspaceQueryFromSearchParams(searchParams),
          data,
        )
      : undefined;
    if (version) pageOrders?.keep(version, data);
    return jsonResponse({
      workspace: {
        id: workspace.id,
        ...(version && { pageVersion: version }),
        rendererName: workspace.rendererName,
        ...(project && { project }),
        data,
      },
    });
  } catch (error) {
    return workspaceFailure(error, request);
  }
}

/**
 * A workspace's failure in its public form, `{ error, code }`, with the status
 * its code names: never 502, which a proxy in front of the brain (Cloudflare)
 * replaces with its own page. The diagnostic is the declaring package's to
 * log, and the runtime has logged it there.
 */
function workspaceFailure(error: unknown, request: Request): Response {
  const { code, message } = toSdkError(
    error,
    request.signal.aborted ? "cancelled" : "handler_failed",
  ).toJSON();
  return jsonResponse({ error: message, code }, sdkErrorHttpStatus(code));
}

function workspaceQueryFromSearchParams(
  searchParams: URLSearchParams,
): Record<string, string> {
  const { id: _id, ...query } = Object.fromEntries(searchParams);
  return query;
}

async function handleWorkspaceAction(
  workspaceRegistry: StudioWorkspaceRegistry,
  request: Request,
  access: StudioRequestAccess,
): Promise<Response> {
  let payload: z.infer<typeof workspaceActionPayloadSchema>;
  try {
    payload = workspaceActionPayloadSchema.parse(await request.json());
  } catch {
    return jsonResponse({ error: "Invalid workspace action payload" }, 400);
  }

  const workspace = workspaceRegistry.get(payload.id);
  if (!workspace) {
    return jsonResponse(
      { error: `Unknown Studio workspace: ${payload.id}` },
      404,
    );
  }
  const actor = toStudioWorkspaceActor(access);
  if (!(await workspace.accessHandler(actor))) {
    return jsonResponse(
      { error: `Unknown Studio workspace: ${payload.id}` },
      404,
    );
  }
  if (!workspace.actionHandler) {
    return jsonResponse(
      { error: `Studio workspace ${payload.id} does not provide actions` },
      405,
    );
  }

  try {
    return jsonResponse({
      result: await workspace.actionHandler(
        payload.action,
        actor,
        request.signal,
      ),
    });
  } catch (error) {
    return workspaceFailure(error, request);
  }
}

/**
 * The address a client connects to for one of the brain's protocols — MCP for
 * AI tools, WebDAV for the drive — when the brain serves it over HTTP and the
 * person's role can use it. Built from the request's public origin, the same
 * one OAuth issues tokens for.
 */
async function resolveInteractionUrl(
  context: StudioContext,
  request: Request,
  role: UserPermissionLevel,
  interactionId: string,
): Promise<string | undefined> {
  const appInfo = await context.identity.getAppInfo().catch(() => undefined);
  const served = appInfo?.interactions.find(
    (interaction) =>
      interaction.id === interactionId && interaction.href.startsWith("/"),
  );
  if (!served || !hasPermission(role, served.visibility)) {
    return undefined;
  }
  return `${issuerFromRequest(request)}${served.href}`;
}
