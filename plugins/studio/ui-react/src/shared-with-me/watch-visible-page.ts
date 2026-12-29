/** How often an open shared view checks its access again. */
const RECHECK_MS = 30_000;

/**
 * Keep a private view current only while the page is shown. Refresh now,
 * every 30 seconds and whenever the page shows again; clear it when the page
 * is hidden away. Returns the function that stops watching.
 */
export function watchVisiblePage(
  refresh: () => void,
  clear: () => void,
): () => void {
  refresh();
  const timer = window.setInterval(refresh, RECHECK_MS);
  document.addEventListener("visibilitychange", refresh);
  window.addEventListener("pagehide", clear);
  window.addEventListener("pageshow", refresh);
  return (): void => {
    window.clearInterval(timer);
    document.removeEventListener("visibilitychange", refresh);
    window.removeEventListener("pagehide", clear);
    window.removeEventListener("pageshow", refresh);
  };
}
