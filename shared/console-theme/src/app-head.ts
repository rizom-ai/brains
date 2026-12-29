import { CONSOLE_CLIMATE_SCRIPT } from "./climate-script";

/** Apply the saved climate before paint and keep the app's window color in sync. */
export function consoleAppHead(options: {
  manifest: string;
  icon: string;
  touchIcon: string;
  backgrounds: { paper: string; instrument: string };
  /** Marks the inline script as the page's own, for its Content-Security-Policy. */
  nonce: string;
}): string {
  const { manifest, icon, touchIcon, backgrounds, nonce } = options;
  return `<link rel="manifest" href="${Bun.escapeHTML(manifest)}" />
    <link rel="icon" type="image/svg+xml" href="${Bun.escapeHTML(icon)}" />
    <link rel="apple-touch-icon" href="${Bun.escapeHTML(touchIcon)}" />
    <meta name="theme-color" data-climate-color="paper" media="(prefers-color-scheme: light)" content="${Bun.escapeHTML(backgrounds.paper)}" />
    <meta name="theme-color" data-climate-color="instrument" media="(prefers-color-scheme: dark)" content="${Bun.escapeHTML(backgrounds.instrument)}" />
    <script nonce="${Bun.escapeHTML(nonce)}">${CONSOLE_CLIMATE_SCRIPT}
    (function () {
      var root = document.documentElement;
      var colors = document.querySelectorAll("meta[data-climate-color]");
      function syncColors() {
        var active = root.getAttribute("data-climate");
        colors.forEach(function (color) {
          color.setAttribute("media", color.getAttribute("data-climate-color") === active ? "all" : "not all");
        });
      }
      syncColors();
      new window.MutationObserver(syncColors).observe(root, { attributeFilter: ["data-climate"] });
    })();</script>`;
}
