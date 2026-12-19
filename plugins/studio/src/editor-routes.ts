import { definedFields } from "@brains/utils/strip-undefined";
import { handleRefine, refineTargetOf } from "./editor-refine";
import { paletteEntries, paletteGroups } from "./palette";
import { studioJumpDestinations } from "./jump-destinations";
import {
  issuerFromRequest,
  requireSameOriginJson,
  requireSameOriginRequest,
  permissionToVisibilityScope,
  type WebRouteDefinition,
} from "@brains/sdk/internal/interface-runtime";
import {
  canWriteVisibility,
  entityTypeClassificationSchema,
} from "@brains/sdk/internal/entity-runtime";
import { hasPermission } from "@brains/sdk/internal/service-runtime";
import { join } from "node:path";
import { sdkErrorHttpStatus, toSdkError } from "@brains/contracts";
import { studioAssetManifestSchema, studioAssetPathSchema } from "./ui-assets";
import type { UserPermissionLevel } from "@brains/sdk/interfaces";
import {
  MCP_INTERACTION_ID,
  WEBDAV_INTERACTION_ID,
  directorySyncStatusContract,
  entryLinkResolveContract,
  entityStartersContract,
  type EntityStarter,
} from "@brains/contracts";
import { z } from "@brains/utils/zod";
import { parseEntryAddress } from "@brains/utils/entry-address";
import {
  entityTypeLabels,
  isRawEntityType,
  studioTypeHierarchy,
  TRANSLATION_TYPE,
  zodFieldToStudioWidget,
  type StudioEntityDisplayMap,
} from "./config";
import { SITE_TEXT_TYPE, sectionFields } from "./section-fields";
import { renderEditorShellHtml } from "./editor-shell";
import { studioAppRoutes } from "./installable";
import { normalizeStudioBasePath } from "./studio-paths";
import {
  listBuiltInStudioWorkspaces,
  studioConnections,
  studioCapabilities,
} from "./account-workspace";
import {
  listBuiltInStudioChatWorkspaces,
  STUDIO_CHAT_ROUTE_PATH,
} from "./chat-workspace";
import type { StudioWorkspaceRegistry } from "@brains/sdk/internal/service-runtime";
import { jsonResponse } from "./editor-response";
import {
  publishedFile,
  publishedRecords,
  publishedShelves,
} from "./published-library";
import {
  manageRecordSharing,
  sharedRecords,
  sharedFile,
} from "./record-sharing";
import { searchSharedRecords } from "./shared-search";
import { handleFormFile } from "./form-file";
import { handleFormTrial } from "./form-trial";
import {
  collectionMembersPage,
  collectionMemberCounts,
  collectionTypes,
} from "./collections";
import { handleGroupingRead, studioGroupDescriptors } from "./editor-groupings";
import { GROUPING_DEFINITIONS_TYPE } from "./grouping-definitions-contract";
import { isGroupingContributorType } from "./studio-context";
import {
  handleCreateEntity,
  handleDeleteEntity,
  handleGetEntities,
  handleGetEntityHierarchy,
  handleGetImagePreview,
  handlePreviewDestination,
  handleUpdateEntity,
} from "./editor-entities";
import { handleSaveVersion } from "./editor-translations";
import { handleResolveConflict } from "./editor-conflicts";
import { handleUpload } from "./editor-upload";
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
  deriveTypeCapabilities,
  getTypeCapabilities,
  requireAdminCapability,
  requireTrustedCapability,
  toStudioWorkspaceActor,
} from "./editor-access";
import type {
  StudioEntityTypeInfo,
  StudioMediaCounts,
  StudioRequestAccess,
  StudioRequestAccessResolution,
  EditorRouteOptions,
} from "./editor-contracts";
import type { StudioContext } from "./studio-context";
import { postDraftAudiences } from "./post-draft";

export type {
  StudioRequestAccess,
  StudioTypeCapabilities,
  EditorRouteOptions,
} from "./editor-contracts";

const CONTENT_VISIBILITIES = ["public", "shared", "restricted"] as const;

export function resolveStudioChatApiPath(
  context: StudioContext,
): string | undefined {
  return context.routeByRole("chat-api")?.fullPath;
}

// Studio and web-chat share dist/ui in the bundled @rizom/brain. Studio's
// generated manifest maps its public asset names to package-owned files.
const uiAssetDirectory = join(import.meta.dir, "..", "dist", "ui");
const uiAssetManifestFile = join(
  uiAssetDirectory,
  "studio-asset-manifest.json",
);
async function readStudioAssetManifest(): Promise<
  z.output<typeof studioAssetManifestSchema>
> {
  return studioAssetManifestSchema.parse(
    await Bun.file(uiAssetManifestFile).json(),
  );
}

const workspaceActionPayloadSchema = z.object({
  id: z.string().trim().min(1),
  action: z.unknown(),
});

function isSafeStudioAssetPath(value: string): boolean {
  return studioAssetPathSchema.safeParse(value).success;
}

async function serveStudioAsset(
  request: Request,
  assetPrefix: string,
): Promise<Response> {
  const notFound = (): Response =>
    new Response("Studio UI asset not found", {
      status: 404,
      headers: { "Cache-Control": "no-store" },
    });
  const pathname = new URL(request.url).pathname;
  if (!pathname.startsWith(`${assetPrefix}/`)) {
    return notFound();
  }

  let publicPath: string;
  try {
    publicPath = decodeURIComponent(pathname.slice(assetPrefix.length + 1));
  } catch {
    return notFound();
  }
  if (!isSafeStudioAssetPath(publicPath)) {
    return notFound();
  }

  let manifest: z.output<typeof studioAssetManifestSchema>;
  try {
    manifest = await readStudioAssetManifest();
  } catch {
    // Missing builds fail closed, without caching the temporary error.
    return notFound();
  }

  const relativeFile = manifest.assets[publicPath];
  if (!relativeFile || !isSafeStudioAssetPath(relativeFile)) {
    return notFound();
  }
  const file = Bun.file(join(uiAssetDirectory, relativeFile));
  if (!(await file.exists())) {
    return notFound();
  }
  return new Response(file, {
    headers: {
      "Content-Type": relativeFile.endsWith(".map")
        ? "application/json; charset=utf-8"
        : relativeFile.endsWith(".css")
          ? "text/css; charset=utf-8"
          : "text/javascript; charset=utf-8",
      "Cache-Control": "public, max-age=31536000, immutable",
    },
  });
}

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

  const requireTrustedAccess = async (
    request: Request,
  ): Promise<StudioRequestAccess | Response> => {
    const access = await requireAccess(request);
    if (access instanceof Response) return access;
    return requireTrustedCapability(access) ?? access;
  };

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
    return new Response(
      renderEditorShellHtml({
        assetPath: `${assetPrefix}/${manifest.entrypoints.script}`,
        stylesheetPath: `${assetPrefix}/${manifest.entrypoints.stylesheet}`,
        basePath: shellPath,
        sharedNotes:
          options.defaultNoteVisibility === "shared" &&
          canWriteVisibility(resolution.access.permissionLevel, "shared"),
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
    {
      path: apiPath("push"),
      method: "POST",
      public: true,
      handler: async (request): Promise<Response> => {
        const access = await requireTrustedAccess(request);
        if (access instanceof Response) return access;
        const denied = requireSameOriginJson(request);
        if (denied) return denied;
        return (
          options.push?.(request, access.principal) ??
          jsonResponse({ available: false })
        );
      },
    },
    {
      path: apiPath("shared-records"),
      method: "GET",
      public: true,
      handler: async (request): Promise<Response> => {
        const access = await requireAccess(request);
        if (access instanceof Response) return access;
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
    },
    {
      // Keep search terms out of URLs, access logs and browser history.
      path: apiPath("shared-search"),
      method: "POST",
      public: true,
      handler: async (request): Promise<Response> => {
        const access = await requireAccess(request);
        if (access instanceof Response) return access;
        const denied = requireSameOriginJson(request);
        if (denied) return denied;
        return searchSharedRecords(
          getContext(),
          request,
          access,
          requireAccess,
        );
      },
    },
    {
      path: apiPath("shared-chat"),
      method: "POST",
      public: true,
      handler: async (request): Promise<Response> => {
        const access = await requireTrustedAccess(request);
        if (access instanceof Response) return access;
        const denied = requireSameOriginJson(request);
        if (denied) return denied;
        const context = getContext();
        if (!options.sharedChat || !resolveStudioChatApiPath(context))
          return jsonResponse({ error: "Private chat is not configured" }, 404);
        return options.sharedChat(request, access, requireTrustedAccess);
      },
    },
    {
      path: apiPath("shared-file"),
      method: "GET",
      public: true,
      handler: async (request): Promise<Response> => {
        const access = await requireAccess(request);
        if (access instanceof Response) return access;
        return sharedFile(getContext(), request, access);
      },
    },
    {
      // Read-only on Public scope, whatever the session's role.
      path: apiPath("published-records"),
      method: "GET",
      public: true,
      handler: async (request): Promise<Response> => {
        const access = await requireAccess(request);
        if (access instanceof Response) return access;
        return publishedRecords(getContext(), request);
      },
    },
    {
      path: apiPath("published-file"),
      method: "GET",
      public: true,
      handler: async (request): Promise<Response> => {
        const access = await requireAccess(request);
        if (access instanceof Response) return access;
        return publishedFile(getContext(), request);
      },
    },
    {
      path: apiPath("record-sharing"),
      method: "POST",
      public: true,
      handler: async (request): Promise<Response> => {
        const access = await requireAccess(request);
        if (access instanceof Response) return access;
        const denied =
          requireAdminCapability(access) ?? requireSameOriginJson(request);
        if (denied) return denied;
        return manageRecordSharing(getContext(), request, access);
      },
    },
    {
      path: apiPath("types"),
      method: "GET",
      public: true,
      handler: async (request): Promise<Response> => {
        const access = await requireAccess(request);
        if (access instanceof Response) return access;
        return handleListTypes(
          getContext(),
          getEntityDisplay(),
          workspaceRegistry,
          access,
          options.getGroupingDefinitions,
        );
      },
    },
    {
      // ⌘K: the pages and entries a trusted member or an admin may open.
      path: apiPath("palette"),
      method: "GET",
      public: true,
      handler: async (request): Promise<Response> => {
        const access = await requireTrustedAccess(request);
        if (access instanceof Response) return access;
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
          visibilityScope: access.visibilityScope,
          entityDisplay,
        }).catch(() => []);
        const actions = await workspaceRegistry.listPaletteActions(
          toStudioWorkspaceActor(access),
        );
        return jsonResponse(
          paletteGroups({ query, destinations, entries, actions, routePath }),
        );
      },
    },
    {
      // Keep the person's question out of URLs. No commands, chat turn or peer call.
      path: apiPath("related-entries"),
      method: "POST",
      public: true,
      handler: async (request): Promise<Response> => {
        const access = await requireTrustedAccess(request);
        if (access instanceof Response) return access;
        const denied = requireSameOriginJson(request);
        if (denied) return denied;
        const input = z
          .strictObject({ query: z.string().trim().min(2).max(12_000) })
          .safeParse(await request.json().catch(() => null));
        if (!input.success)
          return jsonResponse({ error: "Invalid search query" }, 400);
        const query = input.data.query;
        try {
          const entries = await paletteEntries({
            context: getContext(),
            routePath,
            query,
            related: true,
            visibilityScope: access.visibilityScope,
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
    },
    {
      // A link to another brain's entry, followed from the editor: its page,
      // as agent-discovery last heard of it or asks for now.
      path: apiPath("entry-link"),
      method: "GET",
      public: true,
      handler: async (request): Promise<Response> => {
        const access = await requireTrustedAccess(request);
        if (access instanceof Response) return access;
        return handleEntryLink(getContext(), request, access.permissionLevel);
      },
    },
    {
      path: apiPath("workspace"),
      method: "GET",
      public: true,
      handler: async (request): Promise<Response> => {
        const access = await requireAccess(request);
        if (access instanceof Response) return access;
        return handleGetWorkspace(workspaceRegistry, request, access);
      },
    },
    {
      path: apiPath("workspace"),
      method: "POST",
      public: true,
      handler: async (request): Promise<Response> => {
        const access = await requireAccess(request);
        if (access instanceof Response) return access;
        const requestDenied = requireSameOriginJson(request);
        if (requestDenied) return requestDenied;
        return handleWorkspaceAction(workspaceRegistry, request, access);
      },
    },
    {
      path: apiPath("members"),
      method: "GET",
      public: true,
      handler: async (request): Promise<Response> => {
        const access = await requireTrustedAccess(request);
        if (access instanceof Response) return access;
        return jsonResponse({ members: (await options.listMembers?.()) ?? [] });
      },
    },
    {
      path: apiPath("home"),
      method: "GET",
      public: true,
      handler: async (request): Promise<Response> => {
        const access = await requireTrustedAccess(request);
        if (access instanceof Response) return access;
        if (!options.loadHome)
          return jsonResponse({ error: "Home is unavailable" }, 404);
        return jsonResponse(await options.loadHome(access, request.signal));
      },
    },
    {
      path: apiPath("form-trial"),
      method: "POST",
      public: true,
      handler: async (request): Promise<Response> => {
        const access = await requireTrustedAccess(request);
        if (access instanceof Response) return access;
        const requestDenied = requireSameOriginJson(request);
        if (requestDenied) return requestDenied;
        return handleFormTrial(getContext(), request);
      },
    },
    {
      path: apiPath("form-file"),
      method: "POST",
      public: true,
      handler: async (request): Promise<Response> => {
        const access = await requireTrustedAccess(request);
        if (access instanceof Response) return access;
        const requestDenied = requireSameOriginJson(request);
        if (requestDenied) return requestDenied;
        return handleFormFile(getContext(), request);
      },
    },
    {
      path: apiPath("schema"),
      method: "GET",
      public: true,
      handler: async (request): Promise<Response> => {
        const access = await requireTrustedAccess(request);
        if (access instanceof Response) return access;
        return handleGetSchema(getContext(), request, access, options);
      },
    },
    {
      path: apiPath("images"),
      method: "GET",
      public: true,
      handler: async (request): Promise<Response> => {
        const access = await requireTrustedAccess(request);
        if (access instanceof Response) return access;
        return handleGetImagePreview(getContext(), request, access);
      },
    },
    {
      path: apiPath("image-details"),
      method: "GET",
      public: true,
      handler: async (request): Promise<Response> => {
        const access = await requireTrustedAccess(request);
        if (access instanceof Response) return access;
        return handleGetImageDetails(getContext(), request, access);
      },
    },
    {
      path: apiPath("image-library"),
      method: "GET",
      public: true,
      handler: async (request): Promise<Response> => {
        const access = await requireTrustedAccess(request);
        if (access instanceof Response) return access;
        return handleListImages(getContext(), request, access);
      },
    },
    {
      path: apiPath("image-details"),
      method: "PUT",
      public: true,
      handler: async (request): Promise<Response> => {
        const access = await requireTrustedAccess(request);
        if (access instanceof Response) return access;
        const requestDenied = requireSameOriginJson(request);
        if (requestDenied) return requestDenied;
        return handleUpdateImageDetails(
          getContext(),
          request,
          access,
          options.recordAuditEvent,
        );
      },
    },
    {
      path: apiPath("document"),
      method: "GET",
      public: true,
      handler: async (request): Promise<Response> => {
        const access = await requireTrustedAccess(request);
        if (access instanceof Response) return access;
        return handleGetDocumentFile(getContext(), request, access);
      },
    },
    {
      path: apiPath("document-library"),
      method: "GET",
      public: true,
      handler: async (request): Promise<Response> => {
        const access = await requireTrustedAccess(request);
        if (access instanceof Response) return access;
        return handleListDocuments(getContext(), request, access);
      },
    },
    {
      path: apiPath("document-details"),
      method: "GET",
      public: true,
      handler: async (request): Promise<Response> => {
        const access = await requireTrustedAccess(request);
        if (access instanceof Response) return access;
        return handleGetDocumentDetails(getContext(), request, access);
      },
    },
    {
      path: apiPath("document-details"),
      method: "PUT",
      public: true,
      handler: async (request): Promise<Response> => {
        const access = await requireTrustedAccess(request);
        if (access instanceof Response) return access;
        const requestDenied = requireSameOriginJson(request);
        if (requestDenied) return requestDenied;
        return handleUpdateDocumentDetails(
          getContext(),
          request,
          access,
          options.recordAuditEvent,
        );
      },
    },
    {
      path: apiPath("destination"),
      method: "POST",
      public: true,
      handler: async (request): Promise<Response> => {
        const access = await requireTrustedAccess(request);
        if (access instanceof Response) return access;
        const denied = requireSameOriginJson(request);
        if (denied) return denied;
        return handlePreviewDestination(getContext(), request, access);
      },
    },
    ...(["catalog", "members", "usage"] as const).map(
      (mode): WebRouteDefinition => ({
        path: apiPath(`groups/${mode}`),
        method: "GET",
        public: true,
        handler: async (request): Promise<Response> => {
          const access = await requireTrustedAccess(request);
          if (access instanceof Response) return access;
          return handleGroupingRead(
            getContext(),
            request,
            access,
            mode,
            options.getGroupingDefinitions,
          );
        },
      }),
    ),
    {
      path: apiPath("collection-members"),
      method: "GET",
      public: true,
      handler: async (request): Promise<Response> => {
        const access = await requireTrustedAccess(request);
        if (access instanceof Response) return access;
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
    },
    {
      path: apiPath("hierarchy"),
      method: "GET",
      public: true,
      handler: async (request): Promise<Response> => {
        const access = await requireTrustedAccess(request);
        if (access instanceof Response) return access;
        const context = getContext();
        return handleGetEntityHierarchy(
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
        );
      },
    },
    {
      path: apiPath("entities"),
      method: "GET",
      public: true,
      handler: async (request): Promise<Response> => {
        const access = await requireTrustedAccess(request);
        if (access instanceof Response) return access;
        const context = getContext();
        return handleGetEntities(context, request, access, (type, entities) =>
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
        );
      },
    },
    {
      path: apiPath("entities"),
      method: "PUT",
      public: true,
      handler: async (request): Promise<Response> => {
        const access = await requireTrustedAccess(request);
        if (access instanceof Response) return access;
        const requestDenied = requireSameOriginJson(request);
        if (requestDenied) return requestDenied;
        return handleUpdateEntity(
          getContext(),
          request,
          access,
          options.recordAuditEvent,
        );
      },
    },
    {
      // A language version of an entry, written beside it.
      path: apiPath("translations"),
      method: "PUT",
      public: true,
      handler: async (request): Promise<Response> => {
        const access = await requireTrustedAccess(request);
        if (access instanceof Response) return access;
        const requestDenied = requireSameOriginJson(request);
        if (requestDenied) return requestDenied;
        return handleSaveVersion(
          getContext(),
          request,
          access,
          options.recordAuditEvent,
        );
      },
    },
    {
      // An editor settles a save of their own that lost to a newer version.
      path: apiPath("conflicts"),
      method: "POST",
      public: true,
      handler: async (request): Promise<Response> => {
        const access = await requireTrustedAccess(request);
        if (access instanceof Response) return access;
        const requestDenied = requireSameOriginJson(request);
        if (requestDenied) return requestDenied;
        return handleResolveConflict(getContext(), request, access);
      },
    },
    {
      path: apiPath("entities"),
      method: "POST",
      public: true,
      handler: async (request): Promise<Response> => {
        const access = await requireTrustedAccess(request);
        if (access instanceof Response) return access;
        const requestDenied = requireSameOriginJson(request);
        if (requestDenied) return requestDenied;
        return handleCreateEntity(
          getContext(),
          request,
          access,
          options.recordAuditEvent,
          workspaceRegistry,
        );
      },
    },
    {
      path: apiPath("entities"),
      method: "DELETE",
      public: true,
      handler: async (request): Promise<Response> => {
        const access = await requireTrustedAccess(request);
        if (access instanceof Response) return access;
        const requestDenied = requireSameOriginJson(request);
        if (requestDenied) return requestDenied;
        return handleDeleteEntity(
          getContext(),
          request,
          access,
          options.recordAuditEvent,
        );
      },
    },
    {
      path: apiPath("upload"),
      method: "POST",
      public: true,
      handler: async (request): Promise<Response> => {
        const access = await requireTrustedAccess(request);
        if (access instanceof Response) return access;
        const requestDenied = requireSameOriginRequest(request);
        if (requestDenied) return requestDenied;
        return handleUpload(
          getContext(),
          request,
          apiPath("upload"),
          access,
          options.recordAuditEvent,
        );
      },
    },
    {
      path: apiPath("assist"),
      method: "POST",
      public: true,
      handler: async (request): Promise<Response> => {
        const access = await requireTrustedAccess(request);
        if (access instanceof Response) return access;
        const requestDenied = requireSameOriginJson(request);
        if (requestDenied) return requestDenied;
        return handleAssist(getContext(), request, access);
      },
    },
    {
      path: apiPath("agents"),
      method: "GET",
      public: true,
      handler: async (request): Promise<Response> => {
        const access = await requireTrustedAccess(request);
        if (access instanceof Response) return access;
        return handleListAgents(getContext(), request, access);
      },
    },
    {
      path: apiPath("ask-agent"),
      method: "POST",
      public: true,
      handler: async (request): Promise<Response> => {
        const access = await requireTrustedAccess(request);
        if (access instanceof Response) return access;
        const requestDenied = requireSameOriginJson(request);
        if (requestDenied) return requestDenied;
        return handleAskAgent(getContext(), request, access);
      },
    },
    {
      path: apiPath("refine"),
      method: "POST",
      public: true,
      handler: async (request): Promise<Response> => {
        const access = await requireTrustedAccess(request);
        if (access instanceof Response) return access;
        const requestDenied = requireSameOriginJson(request);
        if (requestDenied) return requestDenied;
        return handleRefine(getContext(), request, access, getEntityDisplay());
      },
    },
    {
      path: apiPath("sync-status"),
      method: "GET",
      public: true,
      handler: async (request): Promise<Response> => {
        const access = await requireAccess(request);
        if (access instanceof Response) return access;
        const denied = requireAdminCapability(access);
        if (denied) return denied;
        return handleSyncStatus(getContext());
      },
    },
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

async function handleListTypes(
  context: StudioContext,
  entityDisplay: StudioEntityDisplayMap | undefined,
  workspaceRegistry: StudioWorkspaceRegistry,
  access: StudioRequestAccess,
  getDefinitions: EditorRouteOptions["getGroupingDefinitions"],
): Promise<Response> {
  const types: StudioEntityTypeInfo[] = [];
  const mediaCounts: StudioMediaCounts = {};
  if (access.permissionLevel !== "public") {
    await context.entities.ensureGroupingsCurrent();
    const counts = new Map(
      (await context.entityService.getEntityCounts(access.visibilityScope)).map(
        (entry) => [entry.entityType, entry.count],
      ),
    );
    const registered = context.entityService.getEntityTypes();
    const collections = await collectionTypes(context);
    const containers = new Set(
      registered.flatMap((type) => {
        const container =
          context.entityService.getEntityTypeConfig(type).containedIn;
        return container === undefined ? [] : [container];
      }),
    );
    for (const entityType of registered) {
      // Language versions are reached from the entry they translate.
      if (entityType === TRANSLATION_TYPE) continue;
      // Stored files have dedicated pages even without editable frontmatter.
      const media = entityType === "image" || entityType === "document";
      const schema = context.entities.getEffectiveFrontmatterSchema(entityType);
      if (!schema && !media) continue;
      const count = counts.get(entityType) ?? 0;
      const capabilities = deriveTypeCapabilities(
        context,
        entityType,
        count,
        access,
      );
      if (!capabilities) continue;
      if (entityType === "image") mediaCounts.images = count;
      if (entityType === "document") mediaCounts.documents = count;
      if (!schema) continue;
      const { containedIn, publish } =
        context.entityService.getEntityTypeConfig(entityType);
      const labels = entityTypeLabels(entityType, entityDisplay?.[entityType]);
      const starters = capabilities.canCreate
        ? await entityStarters(context, entityType)
        : [];
      types.push({
        entityType,
        classification: entityTypeClassificationSchema.parse(
          context.entityService.getEntityTypeConfig(entityType).classification,
        ),
        label: labels.pluralLabel,
        singularLabel: labels.label,
        isSingleton: context.shapes.isSingleton(entityType),
        hasBody: context.shapes.hasBody(entityType),
        count,
        capabilities,
        collection: collections.has(entityType),
        ...definedFields({
          publishRequires: publish ? (publish.requiredFields ?? []) : undefined,
        }),
        // A container's ids are flat; its folders hold its contents.
        hierarchy: containers.has(entityType)
          ? { ...studioTypeHierarchy(entityType), nested: false }
          : studioTypeHierarchy(entityType),
        ...(entityType === SITE_TEXT_TYPE && { fieldsPerEntry: true }),
        ...(containedIn !== undefined && { containedIn }),
        ...definedFields({
          refinesInto: refineTargetOf(
            context,
            entityType,
            access,
            entityDisplay,
          ),
        }),
        ...(starters.length > 0 && { starters }),
      });
    }
  }

  const workspaces = [
    ...listBuiltInStudioChatWorkspaces(
      access.permissionLevel,
      resolveStudioChatApiPath(context),
    ),
    ...listBuiltInStudioWorkspaces(
      access.permissionLevel,
      studioConnections(context),
      studioCapabilities(context),
      context.ownerSurfaces().some((surface) => surface.kind === "models"),
      Boolean(context.routeByRole("dashboard")),
    ),
    ...(await workspaceRegistry.listDescriptors(
      toStudioWorkspaceActor(access),
    )),
    // A Public reader's Library: what a production site build may read.
    ...(access.permissionLevel === "public"
      ? await publishedShelves(context)
      : []),
  ].sort(
    (left, right) =>
      left.priority - right.priority || left.id.localeCompare(right.id),
  );

  const post = types.find((type) => type.entityType === "post");
  if (post) {
    const audiences = postDraftAudiences(
      context,
      access,
      post.capabilities,
      workspaces,
    );
    if (audiences) post.noteDraftAudiences = audiences;
  }
  const groupings = studioGroupDescriptors(
    getDefinitions?.().groupings ?? {},
    new Set(
      types
        .map((type) => type.entityType)
        .filter((type) => isGroupingContributorType(context, type)),
    ),
  );
  return jsonResponse({ types, workspaces, groupings, mediaCounts });
}

async function handleGetWorkspace(
  workspaceRegistry: StudioWorkspaceRegistry,
  request: Request,
  access: StudioRequestAccess,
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
    return jsonResponse({
      workspace: {
        id: workspace.id,
        rendererName: workspace.rendererName,
        data: await workspace.dataProvider(
          actor,
          workspaceQueryFromSearchParams(searchParams),
          request.signal,
        ),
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

async function handleGetSchema(
  context: StudioContext,
  request: Request,
  access: StudioRequestAccess,
  options: EditorRouteOptions,
): Promise<Response> {
  const params = new URL(request.url).searchParams;
  const entityType = params.get("type");
  if (!entityType) {
    return jsonResponse({ error: "type query parameter is required" }, 400);
  }

  await context.entities.ensureGroupingsCurrent();
  const capabilities = await getTypeCapabilities(context, entityType, access);
  const schema = capabilities
    ? context.entities.getEffectiveFrontmatterSchema(entityType)
    : undefined;
  if (!schema) {
    return jsonResponse({ error: `Unknown entity type: ${entityType}` }, 404);
  }

  const raw = isRawEntityType(entityType, context.entities);
  // A site text named by its id is edited as its section's fields.
  const id = params.get("id");
  const entry = id
    ? await context.entityService.getEntityRaw({
        entityType,
        id,
        visibilityScope: access.visibilityScope,
        source: true,
      })
    : null;
  const section = entry ? await sectionFields(context, entry) : undefined;
  // Fields the type keeps in its body are edited after its header's.
  const bodyShape = raw
    ? {}
    : ((section ?? context.shapes.bodyFields(entityType))?.schema.shape ?? {});
  const presented = { ...bodyShape, ...schema.shape };
  // Raw types edit the whole document as body; their domain frontmatter
  // bookkeeping must not surface. Visibility is system-owned and applies to
  // every entity type independently of its markdown representation.
  const definitions = options.getGroupingDefinitions?.();
  const labels = new Map(
    Object.entries(definitions?.groupings ?? {})
      .filter(
        ([, definition]) =>
          isGroupingContributorType(context, entityType) &&
          !definition.excludeTypes?.includes(entityType),
      )
      .map(([key, definition]) => [key, definition.label]),
  );
  // A type with covers keeps its cover in coverImageId; its rows show it.
  const covered = context.shapes.hasCoverImage(entityType);
  const domainFields = raw
    ? []
    : [...Object.keys(schema.shape), ...Object.keys(bodyShape)]
        .filter((name, index, names) => names.indexOf(name) === index)
        .flatMap((name) => {
          const field = zodFieldToStudioWidget(name, presented[name], {
            // A site text's section fields may be empty where they allow it.
            emptyTexts: section !== undefined,
          });
          if (field.widget === "hidden") return [];
          const label = labels.get(name);
          const named = label === undefined ? field : { ...field, label };
          return [
            covered && name === "coverImageId"
              ? { ...named, column: "cover" as const }
              : named,
          ];
        });
  // A publishable type starts as a draft, and what it needs to publish waits
  // until then: the publishing plugin refuses to queue it while it is empty.
  const typeConfig = context.entityService.getEntityTypeConfig(entityType);
  const publish = typeConfig.publish;
  const neededToPublish = new Set(publish?.requiredFields ?? []);
  const draftedFields = publish
    ? domainFields.map((field) =>
        field.name === "status" &&
        field.default === undefined &&
        field.options?.includes("draft")
          ? { ...field, default: "draft" }
          : neededToPublish.has(field.name)
            ? { ...field, required: false, default: field.default ?? "" }
            : field,
      )
    : domainFields;
  const visibilityField = {
    name: "visibility",
    label: "Visibility",
    widget: "select",
    required: true,
    default:
      entityType === "note" &&
      options.defaultNoteVisibility === "shared" &&
      canWriteVisibility(access.permissionLevel, "shared")
        ? "shared"
        : "public",
    options: CONTENT_VISIBILITIES.filter((visibility) =>
      canWriteVisibility(access.permissionLevel, visibility),
    ),
  };
  // A type with a fixed visibility has exactly one workable value. Offering
  // a choice invites saves that are refused for a reason nobody can see.
  const fields =
    typeConfig.fixedVisibility === undefined
      ? [...draftedFields, visibilityField]
      : draftedFields;

  const contributorTypes: Array<{ entityType: string; label: string }> = [];
  // Preserve authored exclusions, but never render registered system types as
  // selectable "unavailable" choices. Only echo names already in this document.
  const systemTypes = (definitions?.excludedTypes ?? []).filter(
    (type) =>
      context.entityService.getEntityTypeConfig(type).classification ===
      "system",
  );
  if (entityType === GROUPING_DEFINITIONS_TYPE) {
    const display = options.getEntityDisplay();
    for (const type of context.entityService.getEntityTypes()) {
      if (
        isGroupingContributorType(context, type) &&
        (await getTypeCapabilities(context, type, access))
      ) {
        contributorTypes.push({
          entityType: type,
          label: entityTypeLabels(type, display?.[type]).pluralLabel,
        });
      }
    }
  }
  return jsonResponse({
    ...(entityType === GROUPING_DEFINITIONS_TYPE && {
      groupingDefinitions: {
        contributorTypes,
        systemTypes,
        issues: definitions?.issues ?? [],
      },
    }),
    entityType,
    format: raw ? "raw" : "frontmatter",
    isSingleton: context.shapes.isSingleton(entityType),
    hasBody: raw || (!section && context.shapes.hasBody(entityType)),
    fields,
  });
}

/**
 * What a new entry of a type can start from: the starters every installed
 * package offers for it, the first under each id. A package that fails to
 * answer offers none.
 */
async function entityStarters(
  context: StudioContext,
  entityType: string,
): Promise<EntityStarter[]> {
  const gathered = await context.messaging.gather(entityStartersContract, {
    entityType,
  });
  if (gathered.status !== "answered") return [];
  const seen = new Set<string>();
  return gathered.answers.flat().filter((starter) => {
    if (seen.has(starter.id)) return false;
    seen.add(starter.id);
    return true;
  });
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
