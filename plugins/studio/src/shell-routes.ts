import {
  issuerFromRequest,
  type WebRouteDefinition,
} from "@brains/sdk/internal/interface-runtime";
import { canWriteVisibility } from "@brains/sdk/internal/entity-runtime";
import { hasPermission } from "@brains/sdk/internal/service-runtime";
import type { UserPermissionLevel } from "@brains/sdk/interfaces";
import { MCP_INTERACTION_ID, WEBDAV_INTERACTION_ID } from "@brains/contracts";
import type { z } from "@brains/utils/zod";
import {
  resolveStudioChatApiPath,
  STUDIO_CHAT_ROUTE_PATH,
} from "./chat-workspace";
import type {
  EditorRouteOptions,
  StudioRequestAccessResolution,
} from "./editor-contracts";
import { defaultVisibility } from "./editor-entity-create";
import { renderEditorShellHtml, studioShellPolicy } from "./editor-shell";
import { studioAppRoutes } from "./installable";
import { readStudioAssetManifest, serveStudioAsset } from "./studio-assets";
import type { StudioContext } from "./studio-context";
import type { studioAssetManifestSchema } from "./ui-assets";

/**
 * Every address that opens Studio's React shell, with the shell's bundled
 * assets and install metadata. The shell sends a visitor without an active
 * session to the login page.
 */
export function shellRoutes({
  normalizedBase,
  getContext,
  options,
  resolveRequestAccess,
}: {
  normalizedBase: string;
  getContext: () => StudioContext;
  options: Pick<EditorRouteOptions, "defaultNoteVisibility" | "roomPlan">;
  resolveRequestAccess: (
    request: Request,
  ) => Promise<StudioRequestAccessResolution>;
}): WebRouteDefinition[] {
  const shellPath = normalizedBase || "/";
  const brandName = (): string =>
    getContext().identity.getProfile().name.trim() || "Brain";
  const assetPrefix = `${normalizedBase}/assets`;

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
        roomPlanAvailable: options.roomPlan !== undefined,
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
  ];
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
