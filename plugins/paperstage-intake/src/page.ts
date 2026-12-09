import { renderToStaticMarkup } from "react-dom/server";
import {
  CUTOUT_SETS,
  PaperstageDetail,
  cutoutImages,
  cutoutArt,
  cutoutPalette,
  paperstageLiveScript,
  paperstageScript,
  parsePaperstage,
} from "@brains/paperstage-format";
import { cutoutUrl } from "./cutouts";
import { EDITOR_SCRIPT } from "./editor";
import type { PaperstageModel } from "@brains/paperstage-format";
import type { PastedPaperstage } from "./paste";
import { PASTE_PAGE_PATH } from "./state";

const SCRIPT_PATH = `${PASTE_PAGE_PATH}/paperstage.js`;
const THEME_PATH = `${PASTE_PAGE_PATH}/theme.js`;

/** The visitor's light or dark choice on this site, as its own pages keep
 * it, else their system's; set before the page paints. */
const THEME_SCRIPT = `(() => {
  let theme = null;
  try { theme = localStorage.getItem("theme"); } catch {}
  if (theme !== "light" && theme !== "dark")
    theme = matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
  document.documentElement.setAttribute("data-theme", theme);
})();
`;

const escape = (text: string): string =>
  text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

/** The drawn pieces' image ids: the only pictures a paste can show. */
const PIECES = new Set(
  CUTOUT_SETS.flatMap((set) => set.pieces.map((piece) => piece.id)),
);

/**
 * A pasted paperstage shows the drawn cut-outs and no other pictures: a visitor
 * cannot upload images yet, and a picture from elsewhere would track readers.
 */
function withPiecesOnly(model: PaperstageModel): PaperstageModel {
  const strip = <S extends PaperstageModel["screens"][number]>(
    screen: S,
  ): S => ({
    ...screen,
    faces: screen.faces.map((face) => ({
      ...face,
      parts: face.parts.filter(
        (part) => part.kind !== "actor" || PIECES.has(part.src),
      ),
    })),
  });
  return {
    ...model,
    screens: model.screens.map((screen) => ({
      ...strip(screen),
      details: screen.details.map(strip),
    })),
  };
}

const NOTE_CSS = `
.ps-paste-note {
  position: fixed; top: 0.6rem; right: 0.6rem; z-index: 150;
  max-width: min(26rem, calc(100vw - 1.2rem));
  padding: 0.7rem 0.9rem; font: 0.85rem/1.4 var(--font-sans, system-ui, sans-serif);
  background: var(--color-bg-card, var(--color-bg-subtle, #fffdf8));
  color: var(--color-text, #1a1625);
  border-left: 3px solid var(--color-brand, #c45a08);
  box-shadow: 0 0.3rem 1rem rgba(0, 0, 0, 0.25);
}
.ps-paste-note p { margin: 0 0 0.4rem; }
.ps-paste-note p:last-child { margin: 0; }
.ps-paste-note input { width: 100%; font: inherit; padding: 0.2rem 0.3rem; }
.ps-paste-note a { color: var(--color-brand, #c45a08); font-weight: 600; }
.ps-paste-note summary { cursor: pointer; }
@media print { .ps-paste-note { display: none; } }
`;

function note(
  paperstage: PastedPaperstage,
  key: string,
  origin: string,
  isNew: boolean,
): string {
  const expiresAt = paperstage.metadata.expiresAt;
  if (!expiresAt) return "";
  const until = new Date(expiresAt).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });
  const link = `${origin}${PASTE_PAGE_PATH}/${key}`;
  const keep = `<a href="${PASTE_PAGE_PATH}/claim?link=${key}">Keep it</a>`;
  const body = `<p>Its link: <input readonly value="${escape(link)}" aria-label="The paperstage's link"></p><p>Kept until ${escape(until)}. ${keep} to keep it longer.</p>`;
  return isNew
    ? `<aside class="ps-paste-note"><p><strong>Your paperstage is ready.</strong> Present it, or send the link.</p>${body}</aside>`
    : `<aside class="ps-paste-note"><details><summary>Kept until ${escape(until)}</summary>${body}</details></aside>`;
}

function document(title: string, themeCSS: string, body: string): string {
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex, nofollow">
<title>${escape(title)} · Paperstage</title>
<script src="${THEME_PATH}"></script>
<link rel="stylesheet" href="/styles/main.css">
<style>${themeCSS}</style>
<style>html, body { margin: 0; } ${NOTE_CSS}</style>
<script src="${SCRIPT_PATH}" defer></script>
</head>
<body>
${body}
</body>
</html>`;
}

/** A pasted paperstage's page: the paperstage, and its link while it can still expire. */
export function pastedPage(options: {
  paperstage: PastedPaperstage;
  key: string;
  origin: string;
  themeCSS: string;
  isNew: boolean;
}): string {
  const { paperstage, key, origin, themeCSS, isNew } = options;
  const model = withPiecesOnly(parsePaperstage(paperstage.content));
  const stage = paperstage.metadata.stage ?? "paper";
  const markup = renderToStaticMarkup(
    PaperstageDetail({
      title: paperstage.metadata.title,
      model,
      images: cutoutImages((id) => cutoutUrl(stage, id)),
      stage,
      backdrop: paperstage.metadata.backdrop ?? "ridges",
    }),
  );
  return document(
    paperstage.metadata.title,
    themeCSS,
    `${note(paperstage, key, origin, isNew)}${markup}`,
  );
}

/** A link that names no paperstage, or one whose time ran out. */
export function missingPage(themeCSS: string, expired: boolean): string {
  const [title, text] = expired
    ? [
        "This paperstage has expired",
        "It was not claimed in time, so it is gone. Make a new one from your outline.",
      ]
    : [
        "No paperstage here",
        "This link names no paperstage. It may have expired, as unclaimed paperstage do.",
      ];
  return document(
    title,
    themeCSS,
    `<main style="max-width: 36rem; margin: 15vh auto; padding: 0 1.5rem; font-family: var(--font-sans, system-ui, sans-serif); color: var(--color-text, #1a1625)"><h1 style="font-family: var(--font-heading, Georgia, serif)">${title}</h1><p>${text}</p><p><a href="${PASTE_PAGE_PATH}/new">Make a paperstage</a></p></main>`,
  );
}

export const PAGE_HEADERS: Record<string, string> = {
  "Content-Type": "text/html; charset=utf-8",
  "Cache-Control": "no-store",
  "Referrer-Policy": "same-origin",
  "X-Content-Type-Options": "nosniff",
  "X-Robots-Tag": "noindex, nofollow",
  "Content-Security-Policy":
    "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline' https:; font-src 'self' https: data:; img-src 'self' https: data:; form-action 'self'; base-uri 'none'; frame-ancestors 'none'",
};

const script = (body: string): Response =>
  new Response(body, {
    headers: {
      "Content-Type": "text/javascript; charset=utf-8",
      "Cache-Control": "public, max-age=3600",
      "X-Content-Type-Options": "nosniff",
    },
  });

/** The paperstage script, which turns the outline into the live paperstage. */
export const SCRIPT_RESPONSE = (): Response => script(paperstageScript);
/** The theme script, which picks light or dark before the page paints. */
export const THEME_RESPONSE = (): Response => script(THEME_SCRIPT);
/** The live renderer, which plays an outline in the editor as it is written. */
export const LIVE_RESPONSE = (): Response => script(paperstageLiveScript);
/** The editor's own script. */
export const EDITOR_RESPONSE = (): Response => script(EDITOR_SCRIPT);

/**
 * `cutouts/<palette>/<id>.svg`: a drawn piece in a palette's inks, or null
 * for a path that names no piece.
 */
export function cutoutResponse(segment: string): Response | null {
  const found = /^cutouts\/([a-z]+)\/([a-z0-9-]+)\.svg$/.exec(segment);
  if (!found) return null;
  const [, palette, id] = found;
  if (!palette || !id || cutoutPalette(palette) !== palette) return null;
  const art = cutoutArt(id, palette);
  if (art === undefined) return null;
  return new Response(art, {
    headers: {
      "Content-Type": "image/svg+xml; charset=utf-8",
      "Cache-Control": "public, max-age=86400",
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy":
        "default-src 'none'; style-src 'unsafe-inline'",
    },
  });
}
