import { Marked, type MarkedExtension, type Tokens } from "marked";
import sanitizeHtml from "sanitize-html";
import type { ImageRenderer, WikiLinkResolver } from "@brains/contracts";
import { WIKI_LINK_SOURCE } from "@brains/utils/wiki-link";

export type {
  ImageRenderer,
  RenderedImageRef,
  WikiLinkResolver,
} from "@brains/contracts";

export interface MarkdownToHtmlOptions {
  imageRenderer?: ImageRenderer;
  /** Resolves links to entries, `[[type/id|words]]`, to their pages. */
  wikiLinkResolver?: WikiLinkResolver;
}

// Links to entries are read even with no resolver: their words, unlinked.
const defaultMarked = new Marked({ gfm: true, breaks: true }).use(
  wikiLinks(undefined),
);

/**
 * Allowlist tuned for marked's GFM output plus our `<cite class="...">` /
 * `<span class="emdash">` blockquote-attribution post-processing.
 *
 * Sanitization matters here because `markdownToHtml` output is rendered into
 * a real browser in privileged contexts (Bun WebView PDF capture against a
 * localhost render server) — a `<script>` smuggled through markdown would
 * execute during render and could issue outbound fetches before the
 * snapshot completes.
 */
const SANITIZE_OPTIONS: sanitizeHtml.IOptions = {
  allowedTags: [
    "h1",
    "h2",
    "h3",
    "h4",
    "h5",
    "h6",
    "p",
    "br",
    "hr",
    "ul",
    "ol",
    "li",
    "blockquote",
    "cite",
    "code",
    "pre",
    "em",
    "strong",
    "del",
    "ins",
    "sub",
    "sup",
    "a",
    "img",
    "span",
    "table",
    "thead",
    "tbody",
    "tr",
    "th",
    "td",
    "div",
  ],
  allowedAttributes: {
    a: ["href", "title", "name"],
    img: [
      "src",
      "srcset",
      "sizes",
      "alt",
      "title",
      "width",
      "height",
      "class",
      "loading",
      "decoding",
    ],
    code: ["class"],
    pre: ["class"],
    span: ["class"],
    cite: ["class"],
    div: ["class"],
    th: ["align", "colspan", "rowspan", "scope"],
    td: ["align", "colspan", "rowspan"],
  },
  allowedSchemes: ["http", "https", "mailto", "tel"],
  allowedSchemesByTag: {
    // `entity:` is the project-internal scheme for unresolved image refs;
    // the image renderer normally rewrites these to http(s) before sanitize
    // runs, but unresolved refs need to survive so they show up visibly
    // instead of being silently dropped. `data:` is intentionally excluded —
    // SVG payloads (`data:image/svg+xml`) can execute scripts in Chromium
    // during PDF capture.
    img: ["http", "https", "entity"],
  },
  allowProtocolRelative: false,
  disallowedTagsMode: "discard",
};

/** A link to an entry: `[[target]]` or `[[target|words]]`, not an embed. */
const WIKI_LINK = new RegExp(`^${WIKI_LINK_SOURCE}`);

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

/**
 * Reads links to entries in every rendering: one the resolver places
 * becomes a link to its page, any other its words, so no `[[…]]` reaches
 * a reader.
 */
function wikiLinks(resolve: WikiLinkResolver | undefined): MarkedExtension {
  return {
    extensions: [
      {
        name: "wikiLink",
        level: "inline",
        start(source: string): number | undefined {
          // An "![[…]]" embed is not a link.
          const at = /(?<!!)\[\[/.exec(source);
          return at?.index;
        },
        tokenizer(
          source: string,
          tokens: Tokens.Generic[],
        ): Tokens.Generic | undefined {
          // marked has already written the "!" of an "![[…]]" embed.
          if (String(tokens.at(-1)?.raw ?? "").endsWith("!")) return undefined;
          const match = WIKI_LINK.exec(source);
          if (!match) return undefined;
          const target = (match[1] ?? "").trim();
          return {
            type: "wikiLink",
            raw: match[0],
            target,
            words: (match[2] ?? target).trim(),
          };
        },
        renderer(token: Tokens.Generic): string {
          const words = escapeHtml(String(token["words"] ?? ""));
          const href = resolve?.(String(token["target"] ?? ""));
          return href ? `<a href="${escapeHtml(href)}">${words}</a>` : words;
        },
      },
    ],
  };
}

export function markdownToHtml(
  markdown: string,
  options?: MarkdownToHtmlOptions,
): string {
  const { imageRenderer, wikiLinkResolver } = options ?? {};
  const instance = imageRenderer
    ? new Marked({ gfm: true, breaks: true })
        .use(wikiLinks(wikiLinkResolver))
        .use({
          renderer: {
            // Adapt marked's AST shape to the renderer-neutral contract here,
            // at the boundary that owns the marked dependency.
            image({ href, title, text }: Tokens.Image): string | false {
              return (
                imageRenderer({
                  href,
                  alt: text,
                  ...(title !== null ? { title } : {}),
                }) ?? false
              );
            },
          },
        })
    : wikiLinkResolver
      ? new Marked({ gfm: true, breaks: true }).use(wikiLinks(wikiLinkResolver))
      : defaultMarked;

  // See renderer.ts: marked's declared string | Promise<string> reflects async
  // extension support this call does not enable. Fail rather than emit
  // "[object Promise]" into rendered HTML.
  const parsed = instance.parse(markdown);
  if (typeof parsed !== "string") {
    throw new Error("Markdown renderer received an async marked result");
  }
  let html = parsed;

  // Wrap attribution lines after blockquotes in <cite> for styling.
  html = html.replace(
    /<\/blockquote>\s*<p>(—|--|–)([\s\S]*?)<\/p>/g,
    '</blockquote>\n<cite class="block-attribution"><span class="emdash">$1</span>$2</cite>',
  );

  return sanitizeHtml(html, SANITIZE_OPTIONS);
}
