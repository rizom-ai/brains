import {
  embeddableMarkdown,
  flatInkScript,
  paperstageScript,
} from "@brains/paperstage-format";
import {
  ANALYTICS_CONNECT_SRC,
  ANALYTICS_SCRIPT_SRC,
} from "@brains/utils/analytics-csp";
import {
  THEME_SCRIPT,
  played,
  servedPictures,
  type PicturesOptions,
} from "./page";
import { scriptSrc } from "./scripts";

/**
 * Embedding: a published or unlisted paperstage on another site, as a frame
 * (`/embed/<slug or key>`) or as its markdown for the library's embed script
 * (`/embed/<slug or key>.md`). Both are the same for every visitor, set no
 * cookie and keep at the edge.
 */

/** A paperstage as it is embedded, and the page it is shown on here. */
export interface EmbeddedPaperstage extends PicturesOptions {
  title: string;
  paper: string | undefined;
  author: string | undefined;
  /** Its own page on this site, from the site's origin. */
  page: string;
}

const escape = (text: string): string =>
  text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

const CREDIT_CSS = `html, body { margin: 0; }
.ps-embed-credit { position: fixed; top: 0.5rem; right: 0.5rem; z-index: 140; padding: 0.25rem 0.6rem;
  font: 600 0.75rem/1.2 system-ui, sans-serif; color: #fff; text-decoration: none;
  background: rgb(5 4 15 / 0.55); border-radius: 999px; opacity: 0.85; }
.ps-embed-credit:hover, .ps-embed-credit:focus-visible { opacity: 1; text-decoration: underline; }
@media print { .ps-embed-credit { display: none; } }
`;

/** The frame: the stage alone, with the player's own controls and a link back. */
export function embedPage(
  paperstage: EmbeddedPaperstage,
  origin: string,
  themeCSS: string,
): string {
  const markup = played({ ...paperstage, links: [] });
  const back = `${origin}${paperstage.page}`;
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<title>${escape(paperstage.title)} · Paperstage</title>
<link rel="canonical" href="${escape(back)}">
<script src="${scriptSrc("theme.js", THEME_SCRIPT)}"></script>
<link rel="stylesheet" href="/styles/main.css">
<style>${themeCSS}</style>
<style>${CREDIT_CSS}</style>
<script src="${scriptSrc("paperstage.js", paperstageScript)}" defer></script>
<script src="${scriptSrc("flat.js", flatInkScript)}" defer></script>
</head>
<body>
${markup}<a class="ps-embed-credit" href="${escape(back)}" target="_blank" rel="noopener">Made with Paperstage</a>
</body>
</html>`;
}

/** The markdown: the file with every picture at its whole address here. */
export function embedMarkdown(
  paperstage: EmbeddedPaperstage,
  origin: string,
): string {
  return embeddableMarkdown({
    title: paperstage.title,
    stage: paperstage.stage,
    paper: paperstage.paper,
    author: paperstage.author,
    content: paperstage.content,
    // Not inked: the stage inks a one-ink paperstage's pictures as it plays.
    images: servedPictures(paperstage, false),
    origin,
  });
}

const SHARED_HEADERS: Record<string, string> = {
  "Cache-Control": "public, max-age=300",
  "X-Content-Type-Options": "nosniff",
};

/** The frame: any site may frame it. */
export const EMBED_PAGE_HEADERS: Record<string, string> = {
  ...SHARED_HEADERS,
  "Content-Type": "text/html; charset=utf-8",
  "Referrer-Policy": "same-origin",
  "X-Robots-Tag": "noindex",
  "Content-Security-Policy": `default-src 'self'; script-src 'self' ${ANALYTICS_SCRIPT_SRC}; connect-src 'self' ${ANALYTICS_CONNECT_SRC}; style-src 'self' 'unsafe-inline' https:; font-src 'self' https: data:; img-src 'self' https: data:; object-src 'none'; form-action 'none'; base-uri 'none'; frame-ancestors *`,
};

/** The markdown: any site may read it. */
export const EMBED_MARKDOWN_HEADERS: Record<string, string> = {
  ...SHARED_HEADERS,
  "Content-Type": "text/markdown; charset=utf-8",
  "Access-Control-Allow-Origin": "*",
};

/** Nothing here: still framable, so the frame says so, and never kept. */
export function embedMissing(markdown: boolean): Response {
  return markdown
    ? new Response("Not found", {
        status: 404,
        headers: {
          "Content-Type": "text/plain; charset=utf-8",
          "Access-Control-Allow-Origin": "*",
          "Cache-Control": "no-store",
        },
      })
    : new Response(
        `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>No paperstage here</title></head><body style="margin:0;display:grid;place-items:center;min-height:100vh;font:1rem/1.4 system-ui,sans-serif"><p>No paperstage here.</p></body></html>`,
        {
          status: 404,
          headers: {
            ...EMBED_PAGE_HEADERS,
            "Cache-Control": "no-store",
          },
        },
      );
}
