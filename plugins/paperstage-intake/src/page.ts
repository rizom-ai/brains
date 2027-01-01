import { renderToStaticMarkup } from "react-dom/server";
import {
  ANALYTICS_CONNECT_SRC,
  ANALYTICS_SCRIPT_SRC,
} from "@brains/utils/analytics-csp";
import {
  DRAWN_PIECE_ID,
  PaperstageDetail,
  cutoutImages,
  embedAddresses,
  pieceArt,
  piecePalette,
  inkedImageUrl,
  isOneInk,
  paperstageLiveScript,
  flatInkScript,
  paperstageScript,
  parsePaperstage,
  resolveFamilyImages,
  USE_BEACON_SCRIPT,
  type FamilyDrawings,
} from "@brains/paperstage-format";
import { PAPERSTAGE_CARD } from "./card";
import { cutoutUrl } from "./cutouts";
import { KEPT_DRAFT } from "./draft";
import { DRAWN_PATH } from "./draw";
import { EDITOR_SCRIPT } from "./editor";
import type { PaperstageModel } from "@brains/paperstage-format";
import type { PastedPaperstage } from "./paste";
import { endOf } from "./pasted-machine";
import { GALLERY_PATH, PAPER_CSS, PRIVACY_LINK, paperBar } from "./paper";
import { scriptResponse, scriptSrc } from "./scripts";
import { SIGN_IN_CODE_PATH, type LinkPurpose } from "./access";
import {
  EDITOR_PAGE_PATH,
  MADE_PATH,
  MINE_PATH,
  PASTE_PAGE_PATH,
} from "./state";

/**
 * Claim for the signed-in email what this browser made, by the form tokens
 * the editor kept at Make: `keepMade(key?)`, all of them or the one, to how
 * many were kept. What the brain settled (kept, another's, expired) is marked
 * and never sent again; a browser not signed in settles nothing.
 */
const KEEP_MADE_SCRIPT = `const keepMade = (only) => {
  let made = [];
  let settled = [];
  try {
    made = JSON.parse(localStorage.getItem("paperstage-made") || "[]");
    settled = JSON.parse(localStorage.getItem("paperstage-settled") || "[]");
  } catch {}
  if (!Array.isArray(made) || !Array.isArray(settled) || !window.crypto || !crypto.subtle) return Promise.resolve(0);
  const hex = (buffer) => [...new Uint8Array(buffer)].map((b) => b.toString(16).padStart(2, "0")).join("");
  return Promise.all(
    made
      .filter((token) => typeof token === "string" && /^[a-f0-9]{64}$/.test(token))
      .map((token) => crypto.subtle.digest("SHA-256", new TextEncoder().encode(token)).then((digest) => [token, hex(digest)])),
  )
    .then((pairs) => pairs.filter(([, key]) => !settled.includes(key) && (!only || key === only)).map(([token]) => token).slice(0, 100))
    .then((secrets) =>
      secrets.length === 0
        ? 0
        : fetch("${MADE_PATH}", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ secrets }) })
            .then((response) => (response.ok ? response.json() : { kept: 0, settled: [] }))
            .then((answer) => {
              const done = Array.isArray(answer.settled) ? answer.settled : [];
              try {
                localStorage.setItem("paperstage-settled", JSON.stringify([...settled, ...done].slice(-200)));
              } catch {}
              return typeof answer.kept === "number" ? answer.kept : 0;
            }),
    )
    .catch(() => 0);
};
`;

/**
 * Whether this browser made a talk: `madeHere(tokens, key)`, true when one
 * of the form tokens the editor kept at Make has the talk's key as its
 * SHA-256.
 */
export const OWNER_LOGIC: string = `const madeHere = (tokens, key) => {
  if (!Array.isArray(tokens) || !crypto || !crypto.subtle) return Promise.resolve(false);
  const hex = (buffer) => [...new Uint8Array(buffer)].map((b) => b.toString(16).padStart(2, "0")).join("");
  return Promise.all(
    tokens
      .filter((token) => typeof token === "string")
      .map((token) => crypto.subtle.digest("SHA-256", new TextEncoder().encode(token)).then(hex)),
  ).then((keys) => keys.includes(key), () => false);
};
`;

/** The note's script: copies the paperstage's link, and folds a new
 * paperstage's note away once the visitor presents, so it never hides the
 * words underneath it. */
export const NOTE_SCRIPT: string = `{
${KEEP_MADE_SCRIPT}${OWNER_LOGIC}const fold = (event) => {
  const note = document.querySelector(".ps-paste-note details[data-new]");
  if (!note || !note.open || (event.target.closest && event.target.closest(".ps-paste-note"))) return;
  if (event.type === "keydown" && !["ArrowRight", "ArrowDown", "PageDown", " ", "Enter"].includes(event.key)) return;
  note.open = false;
};
document.addEventListener("keydown", fold);
document.addEventListener("click", fold);
// The owner's controls (Kept until, Keep it, Edit) show in the browser that
// made the paperstage: it kept the form's token, whose SHA-256 is the key in
// the link. A signed-in owner has them from the page itself.
const own = document.querySelector("[data-owner-only][hidden]");
const key = location.pathname.split("/").pop();
if (own && window.crypto) {
  let made = [];
  try {
    made = JSON.parse(localStorage.getItem("paperstage-made") || "[]");
  } catch {}
  madeHere(made, key).then((yes) => {
    if (yes) own.hidden = false;
  });
}
// The talk is made: the draft kept with the token it was made with is
// forgotten, unless something else was kept there since.
{
  const sentDraft = () => {
    try {
      return JSON.parse(localStorage.getItem("${KEPT_DRAFT}") || "null")?.sent;
    } catch {}
  };
  const sent = sentDraft();
  if (sent)
    madeHere([sent], key).then((yes) => {
      if (yes && sentDraft() === sent) localStorage.removeItem("${KEPT_DRAFT}");
    });
}
// Made while signed in: kept with that email at once, then shown as kept.
// A browser not signed in asks nothing: the page says which it is.
if (new URLSearchParams(location.search).get("new") === "1" && document.querySelector("[data-signed-in]"))
  keepMade(key).then((kept) => { if (kept > 0) location.reload(); });
document.addEventListener("click", (event) => {
  const present = event.target.closest?.('[data-present]');
  if (present) {
    const details = present.closest('details');
    details.open = false;
    details.querySelector('summary').focus();
    return;
  }
  const button = event.target.closest && event.target.closest("[data-copy-link]");
  if (!button) return;
  const field = button.parentElement.querySelector("input");
  const done = () => {
    document.dispatchEvent(new CustomEvent('paperstage:use', { detail: { kind: 'link-copied' } }));
    button.textContent = "Copied";
    setTimeout(() => { button.textContent = "Copy"; }, 1600);
  };
  if (navigator.clipboard) navigator.clipboard.writeText(field.value).then(done, () => { field.select(); });
  else { field.select(); if (document.execCommand("copy")) done(); }
});
}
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
export const THEME_SCRIPT = `(() => {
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
      face.faces.flatMap((side) => [
        ...side.parts.flatMap((part) =>
          part.kind === "actor" ? [part.src] : [],
        ),
        ...(side.changes ?? []).flatMap(({ src }) => (src ? [src] : [])),
      ]),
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
      // Alternate drawings are preloaded even before their beat is reached.
      ...(face.changes && {
        changes: face.changes.filter(
          ({ src }) => src === undefined || Object.hasOwn(pieces, src),
        ),
      }),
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
  padding: 0.3rem 0.7rem; border: 0; background: var(--color-brand, #c45a08); color: var(--color-on-accent, var(--color-bg, #fff)); }
.ps-paste-note a { color: var(--color-brand, #c45a08); font-weight: 600; }
.ps-paste-note summary { cursor: pointer; }
.ps-paste-note { display: flex; flex-wrap: wrap; align-items: baseline; gap: 0.4rem 1rem; }
.ps-paste-note details { flex: 1 1 auto; }
/* A phone: the talk's title and words stand at the top, so the note waits at
   the bottom, over the player's bar, and leaves them in view. */
@media (max-width: 700px) {
  .ps-paste-note { top: auto; left: 0.6rem; right: 0.6rem; bottom: calc(3.6rem + env(safe-area-inset-bottom, 0px)); }
}
.ps-paste-note .ps-paste-edit { margin-left: auto; }
.ps-paste-note:has([data-new][open]) { padding:1.15rem 1.25rem;border-left:0;border-top:4px solid var(--color-brand,#b8410c);border-radius:.4rem;box-shadow:0 1rem 3rem #18132a40;max-height:calc(100dvh - 6rem);overflow:auto; }
.ps-paste-note [data-new][open] summary {font:700 1.35rem/1.2 var(--font-heading,Georgia,serif);margin-bottom:.65rem;}
.ps-paste-note .ps-paste-link {margin:.7rem 0;}
.ps-paste-note .ps-paste-link input {font:inherit;background:transparent;color:inherit;border:1px solid currentColor;padding:.55rem;border-radius:.3rem;}
.ps-paste-note button {border-radius:.35rem;min-height:2.6rem;}
.ps-paste-note [data-present] {background:transparent;color:inherit;text-decoration:underline;text-underline-offset:3px;padding-left:0;}
.ps-paste-note[hidden] { display: none; }
@media print { .ps-paste-note { display: none; } }
`;

/** Edit, in the owner's note. */
function editLink(key: string): string {
  return `<a class="ps-paste-edit" href="${EDITOR_PAGE_PATH}?edit=${key}">Edit</a>`;
}

/** After a save took it out of the gallery. */
const REVIEW_AGAIN =
  "<p>Saved. It's back in the gallery once it's been looked at again.</p>";

function note(
  paperstage: PastedPaperstage,
  key: string,
  origin: string,
  isNew: boolean,
  reviewing: boolean,
  signedIn: boolean,
  owner: boolean,
): string {
  const saved = reviewing ? REVIEW_AGAIN : "";
  // The note's script keeps a new talk with the email only where it says so.
  // The note is the owner's: hidden from anyone the talk is sent to, shown
  // by the page to its signed-in owner and by the note's script to the
  // browser that made it.
  const aside = `<aside class="ps-paste-note" data-owner-only${owner ? "" : " hidden"}${signedIn ? " data-signed-in" : ""}>`;
  const expiresAt = endOf(paperstage);
  if (!expiresAt && !isNew) return `${aside}${saved}${editLink(key)}</aside>`;
  const until =
    expiresAt &&
    new Date(expiresAt).toLocaleDateString("en-GB", {
      day: "numeric",
      month: "long",
      year: "numeric",
      timeZone: "UTC",
    });
  const link = `${origin}${PASTE_PAGE_PATH}/${key}`;
  const keep = `<a href="${PASTE_PAGE_PATH}/claim?link=${key}">Keep it</a>`;
  const expiry = until
    ? `Kept until ${escape(until)}. ${keep} to keep it longer, or to ask to show it in the gallery.`
    : "Your talk is saved. This link does not expire.";
  const body = `<p>Anyone with this link can view your talk.</p><p class="ps-paste-link"><input readonly value="${escape(link)}" aria-label="The paperstage's link"><button type="button" data-copy-link>Copy</button></p><p>${expiry}</p>`;
  return isNew
    ? `${aside}${saved}<details open data-new><summary><strong>Your paperstage is ready.</strong></summary>${body}<button type="button" data-present>View my talk →</button></details>${editLink(key)}</aside>`
    : `${aside}${saved}<details><summary>Kept until ${escape(until ?? "")}</summary>${body}</details>${editLink(key)}</aside>`;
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

/** What decides the pictures a paperstage shows here. */
export interface PicturesOptions {
  content: string;
  stage: string | undefined;
  served: Readonly<Record<string, string>> | undefined;
  /** Each piece's drawings in other families: the stage's family's is shown. */
  drawings?: FamilyDrawings | undefined;
}

/**
 * The pictures a paperstage shows here, by image id: the drawn cut-outs and
 * the brain's published pieces, and no others. With `inked`, a one-ink
 * stage's come already in its ink; without, the stage inks them as it plays.
 */
export function servedPictures(
  options: PicturesOptions,
  inked: boolean,
): Record<string, string> {
  const stage = options.stage ?? "paper";
  const pictures = {
    ...options.served,
    ...drawnImages(parsePaperstage(options.content)),
  };
  // Any other shows each picture in its family, where it has a drawing in it.
  return {
    ...cutoutImages((id) => cutoutUrl(stage, id)),
    ...(inked
      ? Object.fromEntries(
          Object.keys(pictures).map((id) => [id, inkedImageUrl(stage, id)]),
        )
      : resolveFamilyImages(pictures, options.drawings ?? {}, stage)),
  };
}

/**
 * A paperstage as it plays here: the drawn cut-outs and the brain's
 * published pieces, and no other pictures. `embed` offers it for other
 * sites; `links`, when given, are its only ways out.
 */
export function played(
  options: PicturesOptions & {
    title: string;
    paper: string | undefined;
    embed?: { frame: string; source: string };
    links?: { label: string; href: string }[];
  },
): string {
  const stage = options.stage ?? "paper";
  const parsed = parsePaperstage(options.content);
  // A one-ink stage's pictures come already in its ink: no live filter.
  const inked = isOneInk(stage);
  const images = servedPictures(options, inked);
  return renderToStaticMarkup(
    PaperstageDetail({
      title: options.title,
      model: withPiecesOnly(parsed, images),
      images,
      stage,
      paper: options.paper ?? null,
      inked,
      ...(options.embed && { embed: options.embed }),
      ...(options.links && { links: options.links }),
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
  /** Just saved out of the gallery: it waits to be looked at again. */
  reviewing?: boolean;
  /** The pieces of the brain's published sets, by image id. */
  served?: Readonly<Record<string, string>>;
  /** Each piece's drawings in other families. */
  drawings?: FamilyDrawings;
  /** Whether the browser is signed in: a new talk is then kept with its email. */
  signedIn?: boolean;
  /** Whether the browser is signed in with the email the talk is kept with. */
  owner?: boolean;
}): string {
  const { paperstage, key, origin, themeCSS, isNew } = options;
  const markup = played({
    title: paperstage.metadata.title,
    content: paperstage.content,
    stage: paperstage.metadata.stage,
    paper: paperstage.metadata.paper,
    served: options.served,
    drawings: options.drawings,
    // Whoever holds its link may put it on their own site.
    embed: embedAddresses(key),
  });
  return document(
    paperstage.metadata.title,
    themeCSS,
    `${note(paperstage, key, origin, isNew, options.reviewing === true, options.signedIn === true, options.owner === true)}${markup}<script src="${scriptSrc("use.js", USE_BEACON_SCRIPT)}" defer></script>`,
    {
      title: paperstage.metadata.title,
      url: `${origin}${PASTE_PAGE_PATH}/${key}`,
      image: `${origin}${PASTE_PAGE_PATH}/card.jpg`,
    },
  );
}

/** My paperstages, signed in: what this browser made joins the list. */
const MINE_SCRIPT = `{
${KEEP_MADE_SCRIPT}keepMade().then((kept) => { if (kept > 0) location.reload(); });
}
`;

const MINE_SAYS: Readonly<Record<string, string>> = {
  "invalid-email": "That doesn't look like an email address.",
  "rate-limited": "Too many links asked for. Try again in an hour.",
  unavailable: "No link can be sent from here right now.",
  expired: "That link expired. Send a new one.",
  "not-yours":
    "Only its owner can edit this paperstage, and it isn't kept with this email.",
};

/** What the code's form says after a try. */
const CODE_SAYS: Readonly<Record<string, string>> = {
  wrong: "That code didn't work.",
  "rate-limited": "Too many tries. Try again in an hour.",
};

const MINE_CSS = `
.ps-mine { box-sizing: border-box; min-height: 100vh; min-height: 100dvh; }
.ps-mine * { box-sizing: border-box; }
.ps-mine__body { width: 100%; max-width: 38rem; margin: 0 auto; padding: clamp(2rem, 9vh, 5rem) 1.1rem 3rem; }
.ps-mine h1 { margin: 0 0 1rem; font-family: var(--ps-serif); font-weight: 700; font-size: clamp(1.6rem, 5vw, 2.2rem);
  line-height: 1.1; letter-spacing: -0.015em; }
.ps-mine p { margin: 0 0 1rem; }
.ps-mine__said { padding: 0.7rem 0.9rem; border: 1px solid var(--ps-line-strong); border-radius: var(--ps-r-control); background: var(--ps-sheet); }
.ps-mine__ask { display: grid; gap: 0.6rem; }
.ps-mine__code-label { display: block; margin: 1.5rem 0 0.5rem; color: var(--ps-soft); font-weight: 500; }
.ps-mine__ask .ps-btn { height: auto; min-height: 2.9rem; }
@media (min-width: 701px) { .ps-mine__ask { grid-template-columns: minmax(0, 1fr) auto; } }
.ps-mine__fine { margin: 0.6rem 0 0; font-size: 0.85rem; color: var(--ps-soft, var(--color-text-muted)); }
.ps-mine__fine a { color: inherit; text-decoration: underline; text-underline-offset: 3px; }
.ps-mine__list { list-style: none; margin: 0 0 1.5rem; padding: 0; border-top: 1px solid var(--ps-line); }
.ps-mine__list li { display: flex; align-items: center; gap: 0.5rem; min-height: 3.5rem; padding: 0.5rem 0;
  border-bottom: 1px solid var(--ps-line); }
.ps-mine__list span { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-weight: 500; }
.ps-mine__out { display: flex; justify-content: flex-end; }
`;

/**
 * My paperstages, on the editor's paper under its bar: signed in, every
 * paperstage kept with the email, each to open or edit; else the email to
 * send a link to, then word to check the inbox.
 */
export function minePage(options: {
  themeCSS: string;
  /** The paperstages kept with the signed-in email; undefined when no one is signed in. */
  mine: { key: string; title: string }[] | undefined;
  query: URLSearchParams;
}): string {
  const { mine, query } = options;
  const edit = /^[a-f0-9]{64}$/.test(query.get("edit") ?? "")
    ? (query.get("edit") ?? "")
    : "";
  const sent = !mine && query.get("sent") === "1";
  // Edit asked for by someone not signed in as its owner: who may edit, and how.
  const notOwner = Boolean(edit) && !mine?.some((item) => item.key === edit);
  const said =
    mine && notOwner
      ? MINE_SAYS["not-yours"]
      : query.get("link") === "expired"
        ? MINE_SAYS["expired"]
        : MINE_SAYS[query.get("error") ?? ""];
  const notice =
    said && !sent
      ? `<p class="ps-mine__said" role="status">${escape(said)}</p>`
      : "";
  const body = mine
    ? `<h1>My paperstages</h1>${
        mine.length > 0
          ? `<ul class="ps-mine__list">${mine
              .map(
                (item) =>
                  `<li><span>${escape(item.title)}</span><a class="ps-btn ps-btn--secondary ps-btn--sm" href="${PASTE_PAGE_PATH}/${item.key}">Open</a><a class="ps-btn ps-btn--secondary ps-btn--sm" href="${EDITOR_PAGE_PATH}?edit=${item.key}">Edit</a></li>`,
              )
              .join("")}</ul>`
          : "<p>No paperstages yet.</p>"
      }<script src="${scriptSrc("mine.js", MINE_SCRIPT)}" defer></script><form class="ps-mine__out" method="post" action="${PASTE_PAGE_PATH}/signout"><button class="ps-btn ps-btn--quiet" type="submit">Sign out</button></form>`
    : sent
      ? `<h1>Check your inbox</h1><p>We sent you a link to sign in.</p>${
          CODE_SAYS[query.get("code") ?? ""]
            ? `<p class="ps-mine__said" role="status">${escape(CODE_SAYS[query.get("code") ?? ""] ?? "")}</p>`
            : ""
        }<label class="ps-mine__code-label" for="ps-mine-code">Or enter the code from the email</label><form class="ps-mine__ask" method="post" action="${SIGN_IN_CODE_PATH}"><input class="ps-field" id="ps-mine-code" type="text" name="code" required inputmode="numeric" pattern="[0-9]{6}" maxlength="6" autocomplete="one-time-code" placeholder="123456"><button class="ps-btn ps-btn--secondary" type="submit">Sign in</button></form>`
      : `${notOwner ? `<h1>Only its owner can edit this paperstage</h1><p>If it's yours, sign in with the email you kept it with, and its editor opens.</p>` : "<h1>Sign in</h1>"}${notice}<form class="ps-mine__ask" method="post" action="${PASTE_PAGE_PATH}/signin"><input class="ps-field" type="email" name="email" required maxlength="254" autocomplete="email" placeholder="you@example.com" aria-label="Your email">${edit ? `<input type="hidden" name="edit" value="${edit}">` : ""}<button class="ps-btn ps-btn--secondary" type="submit">Send me a link</button></form><p class="ps-mine__fine">${PRIVACY_LINK}</p>`;
  return document(
    "My paperstages",
    options.themeCSS,
    `<style>${PAPER_CSS}${MINE_CSS}</style><div class="ps-paper ps-mine">${paperBar({ current: "mine" })}<main class="ps-mine__body">${mine ? notice : ""}${body}</main></div>`,
  );
}

/**
 * Signing in, refused at an address it cannot work at: why, where it does
 * work, and what the brain's owner sets up.
 */
export function insecurePage(options: {
  themeCSS: string;
  /** The address this page was opened at. */
  asked: string;
  /** The brain's own https address, where it has one. */
  secure: string | undefined;
}): Response {
  const { themeCSS, asked, secure } = options;
  const page = document(
    "Signing in needs a secure address",
    themeCSS,
    `<style>${PAPER_CSS}${MINE_CSS}</style><div class="ps-paper ps-mine">${paperBar({ current: "mine" })}<main class="ps-mine__body"><h1>Signing in needs a secure address</h1><p>You opened ${escape(asked)}, which is plain http. Someone else on the network could read your sign-in there, and your browser would not keep it. No link or code was sent or used.</p>${secure ? `<p><a class="ps-btn ps-btn--secondary" href="${escape(secure)}${MINE_PATH}">Sign in at ${escape(secure)}</a></p>` : ""}<p>Is this your brain? Set <code>domain</code> in its brain.yaml and serve it over https. On the computer it runs on, its http://localhost address works too.</p></main></div>`,
  );
  return new Response(page, { status: 403, headers: PAGE_HEADERS });
}

/** What the page of a mailed link says. */
const LINK_SAYS: Readonly<
  Record<LinkPurpose, { title: string; text: string; button: string }>
> = {
  draw: {
    title: "Your link works",
    text: "One click, and this browser can draw.",
    button: "Start drawing",
  },
  "sign-in": {
    title: "Your link works",
    text: "One click, and this browser is signed in.",
    button: "Sign in",
  },
};

/** A mailed link, opened: one button, which uses it. */
export function linkPage(options: {
  themeCSS: string;
  purpose: LinkPurpose;
  /** Where the button posts the link's `token`. */
  path: string;
  token: string;
}): Response {
  const { title, text, button } = LINK_SAYS[options.purpose];
  const page = document(
    title,
    options.themeCSS,
    `<style>${PAPER_CSS}${MINE_CSS}</style><div class="ps-paper ps-mine">${paperBar()}<main class="ps-mine__body"><h1>${title}</h1><p>${text}</p><form method="post" action="${options.path}"><input type="hidden" name="t" value="${escape(options.token)}"><button class="ps-btn ps-btn--primary" type="submit">${button}</button></form></main></div>`,
  );
  return new Response(page, { headers: LINK_PAGE_HEADERS });
}

/** A link that names no paperstage, or one whose time ran out: on the paper, under the site's bar. */
export function missingPage(themeCSS: string, expired: boolean): string {
  const [title, text] = expired
    ? [
        "This paperstage has expired",
        "It was not claimed in time, so it is gone. Unclaimed paperstages expire.",
      ]
    : [
        "No paperstage here",
        "This link names no paperstage. Unclaimed paperstages expire.",
      ];
  return document(
    title,
    themeCSS,
    `<style>${PAPER_CSS}${MINE_CSS}</style><div class="ps-paper ps-mine">${paperBar()}<main class="ps-mine__body"><h1>${title}</h1><p>${text}</p><a class="ps-btn ps-btn--secondary" href="${GALLERY_PATH}">Go to the gallery</a></main></div>`,
  );
}

export const PAGE_HEADERS: Record<string, string> = {
  "Content-Type": "text/html; charset=utf-8",
  "Cache-Control": "no-store",
  "Referrer-Policy": "same-origin",
  "X-Content-Type-Options": "nosniff",
  "X-Robots-Tag": "noindex, nofollow",
  // The site's analytics count these pages, as they count its own.
  "Content-Security-Policy": `default-src 'self'; script-src 'self' ${ANALYTICS_SCRIPT_SRC}; connect-src 'self' ${ANALYTICS_CONNECT_SRC}; style-src 'self' 'unsafe-inline' https:; font-src 'self' https: data:; img-src 'self' https: data:; object-src 'none'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'`,
};

/** A mailed link's page: its address signs its reader in, so the analytics are not told it. */
const LINK_PAGE_HEADERS: Record<string, string> = {
  ...PAGE_HEADERS,
  "Content-Security-Policy": (PAGE_HEADERS["Content-Security-Policy"] ?? "")
    .replace(` ${ANALYTICS_SCRIPT_SRC}`, "")
    .replace(` ${ANALYTICS_CONNECT_SRC}`, ""),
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
/** My paperstages' script, which keeps what this browser made. */
export const MINE_RESPONSE = (request?: Request): Response =>
  scriptResponse(MINE_SCRIPT, request);
/** The note's script, which copies the link. */
export const NOTE_RESPONSE = (request?: Request): Response =>
  scriptResponse(NOTE_SCRIPT, request);
/** The script that colors flat drawings for the stage they stand on. */
export const FLAT_RESPONSE = (request?: Request): Response =>
  scriptResponse(flatInkScript, request);

/** The beacon that counts a talk played and saved, in counts only. */
export const USE_RESPONSE = (request?: Request): Response =>
  scriptResponse(USE_BEACON_SCRIPT, request);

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
