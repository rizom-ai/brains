import {
  CONSOLE_CLIMATE_SCRIPT,
  CONSOLE_FONTS_URL,
  usesConsoleWebFonts,
  CONSOLE_THEME_CSS,
  resolveConsoleThemeCSS,
} from "@brains/console-theme";
import { operatorApplicationDocumentClasses } from "@brains/operator-view-react";
import { escapeHtml } from "@brains/utils/string-utils";

export interface EditorShellPrincipal {
  /** Keeps one person's browser drafts apart from another's. */
  id: string;
  displayName: string;
  role: "admin" | "trusted" | "public";
}

export interface EditorShellOptions {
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
  /** Runtime-resolved brain theme; the shared default is used when absent. */
  themeCSS?: string | undefined;
  principal?: EditorShellPrincipal | undefined;
  /** This brain's MCP address, for the Account view's AI tools tab. */
  mcpUrl?: string | undefined;
  /** This brain's WebDAV address, for the Account view's Drive tab. */
  davUrl?: string | undefined;
  /** This brain's public site, for the account menu. */
  siteHref?: string | undefined;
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
    ${
      usesConsoleWebFonts(options.themeCSS)
        ? `<link rel="preconnect" href="https://fonts.googleapis.com" />
    <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
    <link href="${CONSOLE_FONTS_URL}" rel="stylesheet" />`
        : ""
    }
    <script>${CONSOLE_CLIMATE_SCRIPT}</script>
    <style data-console-theme>
${resolveConsoleThemeCSS(options.themeCSS)}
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
    <div id="root" class="${classes.mount}" data-studio-root data-studio-base-path="${basePath}" data-studio-session-href="${escapeHtml(options.sessionHref)}" data-studio-dashboard-href="${escapeHtml(options.dashboardHref)}" data-studio-brand-name="${escapeHtml(options.brandName)}"${
      options.principal
        ? ` data-studio-principal-id="${escapeHtml(options.principal.id)}" data-studio-principal-name="${escapeHtml(options.principal.displayName)}" data-studio-principal-role="${escapeHtml(options.principal.role)}"`
        : ""
    }${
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
    }><p class="${classes.boot}">Opening the content studio…</p></div>
    <script type="module" src="${options.assetPath}"></script>
  </body>
</html>`;
}
