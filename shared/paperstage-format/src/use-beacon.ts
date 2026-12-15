/**
 * What a visitor's browser tells the brain, so the owner can see whether
 * Paperstage is used: a kind from a fixed list, and for a talk's page its
 * path. No cookie goes with it and nothing about the visitor is read.
 */

/** Where the browser counts what it did (POST `{kind}`, or `{kind, path}` for a play). */
export const USE_EVENTS_PATH = "/paperstage/events";

/** The path a site serves the beacon at, beside the paperstage script. */
export const USE_BEACON_SRC = "/scripts/paperstage-use.js";

/**
 * What the browser may count: a PDF printed on a computer or drawn 16:9 on
 * a phone, a video, a download, the editor's Play opened, and a talk's page
 * opened. Milestones count once per document, not once per person.
 */
export const BROWSER_USE_KINDS = [
  "pdf-print",
  "pdf-phone",
  "video",
  "download",
  "play-open",
  "played",
  "step-changed",
  "edit-link",
  "editor-open",
  "first-change",
  "create-request",
  "link-copied",
  "shared-open",
] as const;
export type BrowserUseKind = (typeof BROWSER_USE_KINDS)[number];

/**
 * The beacon. The player's ⋯ and the editor's menu are heard by their
 * buttons, each press a `paperstage:use` DOM event first, then sent. A
 * talk's own page counts one play as it opens; the editor's stage is a draft
 * and counts none. A PDF is told apart as the player makes it: printed where
 * print keeps the page size, else drawn on the phone.
 */
export const USE_BEACON_SCRIPT: string = `(() => {
  const PATH = ${JSON.stringify(USE_EVENTS_PATH)};
  const send = (body) => {
    try {
      fetch(PATH, {
        method: "POST",
        keepalive: true,
        credentials: "omit",
        referrerPolicy: "origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      }).catch(() => {});
    } catch {
      // A count that cannot be sent is not the visitor's problem: the page goes on.
    }
  };
  const allowed = new Set(${JSON.stringify(BROWSER_USE_KINDS)});
  const once = new Set(['step-changed','edit-link','editor-open','first-change','create-request','link-copied']);
  const seen = new Set();
  document.addEventListener("paperstage:use", (event) => {
    const kind = event.detail && event.detail.kind;
    if (!allowed.has(kind) || seen.has(kind)) return;
    if (kind === 'played' && document.querySelector('[data-owner-only]')) return;
    if (once.has(kind)) seen.add(kind);
    send(kind === "played" ? { kind, path: location.pathname } : { kind });
  });
  const emit = (kind) => document.dispatchEvent(new CustomEvent("paperstage:use", { detail: { kind } }));
  const printKeepsPageSize = () => {
    if (navigator.userAgentData && navigator.userAgentData.mobile) return false;
    if (/Android|iPhone|iPad|iPod/.test(navigator.userAgent)) return false;
    return !(navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  };
  const PRESSES = [
    [".ps-save-pdf, [data-menu-pdf]", () => (printKeepsPageSize() ? "pdf-print" : "pdf-phone")],
    [".ps-save-video, [data-menu-video]", () => "video"],
    [".ps-download", () => "download"],
    ["[data-play-open]", () => "play-open"],
  ];
  document.addEventListener("click", (event) => {
    const target = event.target;
    if (!target || !target.closest) return;
    const press = PRESSES.find(([selector]) => target.closest(selector));
    if (press) emit(press[1]());
  }, true);
  const opened = () => {
    if (document.querySelector('.ps-editor__frame:not([data-edit])')) emit('editor-open');
    if (!document.querySelector('.paperstage') || document.querySelector('[data-paperstage-preview]')) return;
    // Never send an unlisted key or count the automatic creation receipt
    // as a reader. Link opens include revisits by the author.
    if (document.querySelector('[data-owner-only]')) {
      if (!document.querySelector('details[data-new]')) emit('shared-open');
      return;
    }
    emit('played');
    // Opening a talk isn't the same as moving through it. Watch the player's
    // controls until the first real step change, regardless of input method.
    const player = globalThis.paperstage;
    if (player?.controls && typeof MutationObserver === 'function') {
      const initial = player.position;
      const observer = new MutationObserver(() => {
        if (player.position === initial) return;
        observer.disconnect();
        emit('step-changed');
      });
      observer.observe(player.controls, {childList:true});
    }
    document.addEventListener('click', (event) => {
      const link = event.target.closest?.('a[href]');
      if (link && link.origin === location.origin && link.pathname === '/write' && new URL(link.href).searchParams.has('from')) emit('edit-link');
    }, true);
  };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", opened);
  else opened();
})();
`;
