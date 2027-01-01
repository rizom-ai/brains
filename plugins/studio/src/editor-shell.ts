import { CONSOLE_THEME_CSS } from "@brains/console-theme";
import { RIZOM_CONSOLE_CSS } from "@brains/brand-rizom/console";
import { RIZOM_STUDIO_CSS } from "@brains/brand-rizom";
import { operatorApplicationDocumentClasses } from "@brains/operator-view-react";
import { escapeHtml } from "@brains/utils/string-utils";
import { studioAppHead } from "./installable";
import { normalizeStudioBasePath } from "./studio-paths";

export interface EditorShellPrincipal {
  /** Keeps one person's browser drafts apart from another's. */
  id: string;
  displayName: string;
  role: "admin" | "trusted" | "public";
}

export interface EditorShellOptions {
  /** Marks the shell's inline scripts as its own, for {@link studioShellPolicy}. */
  nonce: string;
  sharedNotes?: boolean;
  /** Of notes and documents, those this person may not make public. */
  noPublic?: readonly string[];
  /** Module path of the Bun-bundled React app. */
  assetPath: string;
  /** Static StyleX stylesheet emitted beside the app bundle. */
  stylesheetPath?: string | undefined;
  /** Normalized configured mount used by client routing and API requests. */
  basePath: string;
  /** Sign-out target exposed to Studio's identity menu. */
  sessionHref: string;
  /** Public Dashboard target exposed to Studio's identity menu. */
  dashboardHref: string;
  /** Active brain identity shown in Studio's wordmark. */
  brandName: string;
  /** The site's stylesheet is not applied to Studio. */
  themeCSS?: string | undefined;
  principal?: EditorShellPrincipal | undefined;
  /** A private store is available for this brain's reminders and preferences. */
  roomPlanAvailable?: boolean;
  /** This brain's MCP address, for the Account view's AI tools tab. */
  mcpUrl?: string | undefined;
  /** This brain's WebDAV address, for the Account view's Drive tab. */
  davUrl?: string | undefined;
  /** This brain's public site, for the account menu. */
  siteHref?: string | undefined;
}

/**
 * Studio's Content-Security-Policy: only the app's own scripts run, and
 * nothing it holds can post or fetch elsewhere.
 *
 * - Styles may be inline: the shell inlines its sheets, and the editor and
 *   React set style elements and attributes no nonce covers.
 * - Images come from anywhere, as an entry may link one; the brain's own are
 *   blobs.
 * - Frames show a document as a blob and, sandboxed without scripts, whatever
 *   web page a workspace names, as the Site page does the preview.
 * - Forms post here and, for `brain vault`'s Connect, to this computer.
 */
export function studioShellPolicy(nonce: string): string {
  return [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}'`,
    "connect-src 'self'",
    "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
    "font-src 'self' data: https://fonts.gstatic.com",
    "img-src 'self' blob: data: http: https:",
    "frame-src 'self' blob: http: https:",
    "object-src 'none'",
    "form-action 'self' http://127.0.0.1:* http://localhost:*",
    "base-uri 'none'",
    "frame-ancestors 'none'",
  ].join("; ");
}

/**
 * HTML shell for the first-party Studio editor.
 *
 * Hosts the Bun-bundled React app as the sole authenticated shell. Palette
 * and type ramp come from the shared @brains/console-theme sheet — Studio
 * follows the system color scheme, with paper when the system cannot say;
 * a chosen climate wins. The hydrated app owns its compact context and
 * identity chrome.
 */
export function renderEditorShellHtml(options: EditorShellOptions): string {
  const basePath = escapeHtml(options.basePath);
  const classes = operatorApplicationDocumentClasses();
  return `<!doctype html>
<html lang="en" data-climate="paper" data-theme="light" data-climate-follow-system>
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />
    <title>Content Studio</title>
    ${studioAppHead(normalizeStudioBasePath(options.basePath), options.nonce)}
    <style data-console-theme>
${RIZOM_CONSOLE_CSS}
${RIZOM_STUDIO_CSS}
    </style>
    <style data-studio-shell-styles>
${CONSOLE_THEME_CSS}
      * { margin: 0; padding: 0; box-sizing: border-box; }
      html, body { height: 100%; }
      ::selection { background: color-mix(in srgb, var(--console-accent) 22%, transparent); }
    </style>
    ${options.stylesheetPath ? `<link data-studio-app-styles rel="stylesheet" href="${escapeHtml(options.stylesheetPath)}" />` : ""}
  </head>
  <body data-console-host="studio" class="${classes.body}">
    <div id="root" class="${classes.mount}" data-studio-root${options.sharedNotes ? ' data-studio-note-visibility="shared"' : ""}${options.noPublic?.length ? ` data-studio-no-public="${escapeHtml(options.noPublic.join(" "))}"` : ""} data-studio-base-path="${basePath}" data-studio-session-href="${escapeHtml(options.sessionHref)}" data-studio-dashboard-href="${escapeHtml(options.dashboardHref)}" data-studio-brand-name="${escapeHtml(options.brandName)}"${
      options.principal
        ? ` data-studio-principal-id="${escapeHtml(options.principal.id)}" data-studio-principal-name="${escapeHtml(options.principal.displayName)}" data-studio-principal-role="${escapeHtml(options.principal.role)}"`
        : ""
    }${options.roomPlanAvailable ? ' data-studio-room-plan="enabled"' : ""}${
      options.mcpUrl
        ? ` data-studio-mcp-url="${escapeHtml(options.mcpUrl)}"`
        : ""
    }${
      options.davUrl
        ? ` data-studio-dav-url="${escapeHtml(options.davUrl)}"`
        : ""
    }${
      options.siteHref
        ? ` data-studio-site-href="${escapeHtml(options.siteHref)}"`
        : ""
    }><p class="${classes.boot}" role="status">Loading Studio…</p></div>
    <script type="module" src="${escapeHtml(options.assetPath)}"></script>
  </body>
</html>`;
}
