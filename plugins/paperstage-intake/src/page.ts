import { renderToStaticMarkup } from "react-dom/server";
import {
  DRAWN_PIECE_ID,
  PaperstageDetail,
  cutoutImages,
  pieceArt,
  piecePalette,
  inkedImageUrl,
  isOneInk,
  paperstageLiveScript,
  flatInkScript,
  paperstageScript,
  parsePaperstage,
  resolveFamilyImages,
  type FamilyDrawings,
} from "@brains/paperstage-format";
import { PAPERSTAGE_CARD } from "./card";
import { cutoutUrl } from "./cutouts";
import { DRAWN_PATH } from "./draw";
import { EDITOR_SCRIPT } from "./editor";
import type { PaperstageModel } from "@brains/paperstage-format";
import type { PastedPaperstage } from "./paste";
import { scriptResponse, scriptSrc } from "./scripts";
import { PASTE_PAGE_PATH } from "./state";

/** The note's script: copies the paperstage's link, and folds a new
 * paperstage's note away once the visitor presents, so it never hides the
 * words underneath it. */
const NOTE_SCRIPT = `const fold = (event) => {
  const note = document.querySelector(".ps-paste-note details[data-new]");
  if (!note || !note.open || (event.target.closest && event.target.closest(".ps-paste-note"))) return;
  if (event.type === "keydown" && !["ArrowRight", "ArrowDown", "PageDown", " ", "Enter"].includes(event.key)) return;
  note.open = false;
};
document.addEventListener("keydown", fold);
document.addEventListener("click", fold);
document.addEventListener("click", (event) => {
  const button = event.target.closest && event.target.closest("[data-copy-link]");
  if (!button) return;
  const field = button.parentElement.querySelector("input");
  const done = () => { button.textContent = "Copied"; setTimeout(() => { button.textContent = "Copy"; }, 1600); };
  if (navigator.clipboard) navigator.clipboard.writeText(field.value).then(done, () => { field.select(); });
  else { field.select(); document.execCommand("copy"); done(); }
});
`;

/** What a shared link previews with. */
interface Preview {
  title: string;
  url: string;
  image: string;
}

function previewTags(preview: Preview | undefined): string {
  if (!preview) return "";
  const description =
    "A paperstage: a presentation in layers, written as markdown.";
  return [
    `<meta property="og:title" content="${escape(preview.title)}">`,
    `<meta property="og:description" content="${description}">`,
    `<meta property="og:type" content="website">`,
    `<meta property="og:url" content="${escape(preview.url)}">`,
    `<meta property="og:image" content="${escape(preview.image)}">`,
    `<meta property="og:site_name" content="Paperstage">`,
    `<meta name="twitter:card" content="summary_large_image">`,
    `<meta name="twitter:title" content="${escape(preview.title)}">`,
    `<meta name="twitter:image" content="${escape(preview.image)}">`,
  ].join("\n");
}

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

/**
 * A pasted paperstage shows the pieces the brain serves (the drawn cut-outs
 * and its published sets) and no other pictures: a visitor cannot upload
 * images, and a picture from elsewhere would track readers.
 */
/** The pieces drawn for this paperstage that it names, by the file each is served as. */
function drawnImages(model: PaperstageModel): Record<string, string> {
  const actors = model.screens.flatMap((screen) =>
    [screen, ...screen.details].flatMap((face) =>
      face.faces.flatMap((side) =>
        side.parts.flatMap((part) => (part.kind === "actor" ? [part.src] : [])),
      ),
    ),
  );
  return Object.fromEntries(
    actors
      .filter((id) => DRAWN_PIECE_ID.test(id))
      .map((id) => [id, `${DRAWN_PATH}/${id}.webp`]),
  );
}

function withPiecesOnly(
  model: PaperstageModel,
  pieces: Readonly<Record<string, string>>,
): PaperstageModel {
  const strip = <S extends PaperstageModel["screens"][number]>(
    screen: S,
  ): S => ({
    ...screen,
    faces: screen.faces.map((face) => ({
      ...face,
      parts: face.parts.filter(
        (part) => part.kind !== "actor" || Object.hasOwn(pieces, part.src),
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
.ps-paste-note .ps-paste-link { display: flex; gap: 0.4rem; margin-top: 0.3rem; }
.ps-paste-note input { flex: 1; min-width: 0; font: inherit; padding: 0.2rem 0.3rem; }
.ps-paste-note button { flex: none; cursor: pointer; font: 600 0.85rem/1 var(--font-sans, system-ui, sans-serif);
  padding: 0.3rem 0.7rem; border: 0; background: var(--color-brand, #c45a08); color: #fff; }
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
  const body = `<p>Its link:</p><p class="ps-paste-link"><input readonly value="${escape(link)}" aria-label="The paperstage's link"><button type="button" data-copy-link>Copy</button></p><p>Kept until ${escape(until)}. ${keep} to keep it longer, or to ask to show it in the gallery.</p>`;
  return isNew
    ? `<aside class="ps-paste-note"><details open data-new><summary><strong>Your paperstage is ready.</strong></summary><p>Present it, or send the link.</p>${body}</details></aside>`
    : `<aside class="ps-paste-note"><details><summary>Kept until ${escape(until)}</summary>${body}</details></aside>`;
}

function document(
  title: string,
  themeCSS: string,
  body: string,
  preview?: Preview,
): string {
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex, nofollow">
<title>${escape(title)} · Paperstage</title>
${previewTags(preview)}
<script src="${scriptSrc("theme.js", THEME_SCRIPT)}"></script>
<link rel="stylesheet" href="/styles/main.css">
<style>${themeCSS}</style>
<style>html, body { margin: 0; } ${NOTE_CSS}</style>
<script src="${scriptSrc("paperstage.js", paperstageScript)}" defer></script>
<script src="${scriptSrc("note.js", NOTE_SCRIPT)}" defer></script>
<script src="${scriptSrc("flat.js", flatInkScript)}" defer></script>
</head>
<body>
${body}
</body>
</html>`;
}

/**
 * A paperstage as it plays here: the drawn cut-outs and the brain's
 * published pieces, and no other pictures.
 */
function played(options: {
  title: string;
  content: string;
  stage: string | undefined;
  paper: string | undefined;
  served: Readonly<Record<string, string>> | undefined;
  /** Each piece's drawings in other families: the stage's family's is shown. */
  drawings?: FamilyDrawings | undefined;
}): string {
  const stage = options.stage ?? "paper";
  const parsed = parsePaperstage(options.content);
  const pictures = { ...options.served, ...drawnImages(parsed) };
  // A one-ink stage's pictures come already in its ink: no live filter.
  const inked = isOneInk(stage);
  // Any other shows each picture in its family, where it has a drawing in it.
  const images = {
    ...cutoutImages((id) => cutoutUrl(stage, id)),
    ...(inked
      ? Object.fromEntries(
          Object.keys(pictures).map((id) => [id, inkedImageUrl(stage, id)]),
        )
      : resolveFamilyImages(pictures, options.drawings ?? {}, stage)),
  };
  return renderToStaticMarkup(
    PaperstageDetail({
      title: options.title,
      model: withPiecesOnly(parsed, images),
      images,
      stage,
      paper: options.paper ?? null,
      inked,
    }),
  );
}

/**
 * A published paperstage's opening alone, as the starter pictures it: what
 * plays before its first screen, so the picture loads only what it shows.
 */
export function openingPage(options: {
  title: string;
  content: string;
  stage: string | undefined;
  paper: string | undefined;
  themeCSS: string;
  served?: Readonly<Record<string, string>>;
  drawings?: FamilyDrawings;
}): string {
  const first = /^## /m.exec(options.content);
  const opening = first
    ? options.content.slice(0, first.index)
    : options.content;
  return document(
    options.title,
    options.themeCSS,
    played({ ...options, content: opening, served: options.served }),
  );
}

/** A pasted paperstage's page: the paperstage, and its link while it can still expire. */
export function pastedPage(options: {
  paperstage: PastedPaperstage;
  key: string;
  origin: string;
  themeCSS: string;
  isNew: boolean;
  /** The pieces of the brain's published sets, by image id. */
  served?: Readonly<Record<string, string>>;
  /** Each piece's drawings in other families. */
  drawings?: FamilyDrawings;
}): string {
  const { paperstage, key, origin, themeCSS, isNew } = options;
  const markup = played({
    title: paperstage.metadata.title,
    content: paperstage.content,
    stage: paperstage.metadata.stage,
    paper: paperstage.metadata.paper,
    served: options.served,
    drawings: options.drawings,
  });
  return document(
    paperstage.metadata.title,
    themeCSS,
    `${note(paperstage, key, origin, isNew)}${markup}`,
    {
      title: paperstage.metadata.title,
      url: `${origin}${PASTE_PAGE_PATH}/${key}`,
      image: `${origin}${PASTE_PAGE_PATH}/card.jpg`,
    },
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

/** A sample's opening: a page as any other, but pictured inside this site's own editor. */
export const OPENING_HEADERS: Record<string, string> = {
  ...PAGE_HEADERS,
  "Cache-Control": "public, max-age=300",
  "Content-Security-Policy": (
    PAGE_HEADERS["Content-Security-Policy"] ?? ""
  ).replace("frame-ancestors 'none'", "frame-ancestors 'self'"),
};

/** The paperstage script, which turns the outline into the live paperstage. */
export const SCRIPT_RESPONSE = (request?: Request): Response =>
  scriptResponse(paperstageScript, request);
/** The theme script, which picks light or dark before the page paints. */
export const THEME_RESPONSE = (request?: Request): Response =>
  scriptResponse(THEME_SCRIPT, request);
/** The live renderer, which plays an outline in the editor as it is written. */
export const LIVE_RESPONSE = (request?: Request): Response =>
  scriptResponse(paperstageLiveScript, request);
/** The note's script, which copies the link. */
export const NOTE_RESPONSE = (request?: Request): Response =>
  scriptResponse(NOTE_SCRIPT, request);
/** The script that colors flat drawings for the stage they stand on. */
export const FLAT_RESPONSE = (request?: Request): Response =>
  scriptResponse(flatInkScript, request);
/** The social card a shared link previews with. */
export const CARD_RESPONSE = (): Response =>
  new Response(PAPERSTAGE_CARD, {
    headers: {
      "Content-Type": "image/jpeg",
      "Cache-Control": "public, max-age=86400",
      "X-Content-Type-Options": "nosniff",
    },
  });
/** The editor's own script. */
export const EDITOR_RESPONSE = (request?: Request): Response =>
  scriptResponse(EDITOR_SCRIPT, request);

/**
 * `cutouts/<palette>/<id>.svg`: a drawn piece in a palette's inks, or null
 * for a path that names no piece.
 */
export function cutoutResponse(segment: string): Response | null {
  const found = /^cutouts\/([a-z]+)\/([a-z0-9-]+)\.svg$/.exec(segment);
  if (!found) return null;
  const [, palette, id] = found;
  if (!palette || !id || piecePalette(palette) !== palette) return null;
  const art = pieceArt(id, palette);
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
