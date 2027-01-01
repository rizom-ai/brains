/**
 * Find where the code writes a string into a page as HTML.
 *
 * React escapes the text it is given, and `markdownToHtml` cleans the HTML it
 * makes of Markdown. A string written past both is markup of the page's own:
 * a script in it runs on the brain's address, with the reach of whoever is
 * signed in there. Text that a person, a model or a saved page supplied may
 * not go that way. So each such write is cleaned or fixed where it stands, or
 * somebody has read where its text comes from and says here why it is safe.
 */

import type { SourceFile } from "./unasked-state-machines";

const CODE = "Styles or a script of the page's own, with no stored text in it";
const DOWNLOADED =
  "An import reads a downloaded page in a browser of its own; no brain serves it";
const HIGHLIGHTED =
  "The highlighter escapes the words and adds only its own spans";

/** Writes somebody has read, and why each is safe. */
export const READ_AND_SAFE: Readonly<Record<string, string>> = {
  "entities/book/src/templates/book-ask.tsx: askScript": CODE,
  "entities/guide/src/templates/guide-detail.tsx: inlineHtml(point)":
    "Cleaned Markdown, without the paragraph around it",
  "entities/pamphlet/src/attachments/pamphlet-template.tsx: pamphletLayoutScript":
    CODE,
  "entities/paperstage/src/templates/paperstage-list.tsx: GALLERY_CSS": CODE,
  "entities/paperstage/src/templates/paperstage-list.tsx: GALLERY_SCRIPT": CODE,
  "packages/book-import/src/adapters/archive-ocr-scan.ts: chunk": DOWNLOADED,
  "packages/book-import/src/adapters/ekgwb.ts: closeEmptyAnchors(html)":
    DOWNLOADED,
  "packages/book-import/src/adapters/mlwerke.ts: sound(page.html)": DOWNLOADED,
  "packages/book-import/src/adapters/mlwerke.ts: sound(region ?? page.html)":
    DOWNLOADED,
  "packages/book-import/src/adapters/wikisource.ts: html": DOWNLOADED,
  "packages/book-import/src/check-ocr.ts: html": DOWNLOADED,
  "packages/ui/src/NewsletterSignup.tsx: '<div class=\"text-center py-4\">' + '<svg class=\"w-12 h-12 mx-auto mb-3 text-status-success":
    "Its one value is a sentence of the newsletter plugin's own",
  "packages/ui/src/NewsletterSignup.tsx: inlineScript":
    "Its one value is a sentence of the newsletter plugin's own",
  "packages/ui/src/PresentationLayout.tsx: htmlContent":
    "A slide's cleaned Markdown, its diagrams still escaped",
  "packages/ui/src/ProseContent.tsx: html":
    "What it is handed is checked where it is handed over",
  "plugins/dashboard/src/render/dashboard-document.tsx: CONSOLE_CLIMATE_SCRIPT":
    CODE,
  "plugins/dashboard/src/render/dashboard-document.tsx: CONSOLE_PALETTE_SCRIPT":
    CODE,
  "plugins/dashboard/src/render/dashboard-document.tsx: DASHBOARD_STYLES": CODE,
  "plugins/dashboard/src/render/dashboard-document.tsx: DASHBOARD_UI_SCRIPT":
    CODE,
  "plugins/dashboard/src/render/dashboard-document.tsx: dashboardThemeCSS()":
    CODE,
  'plugins/dashboard/src/render/dashboard-document.tsx: input.widgetStyles.join("\\n\\n")':
    CODE,
  "plugins/dashboard/src/render/dashboard-document.tsx: script": CODE,
  "plugins/paperstage-intake/src/bar-slots.ts: PAPER_CSS": CODE,
  "plugins/paperstage-intake/src/bar-slots.ts: barContents(options)":
    "The plugin's own links; where the visitor is comes escaped",
  "plugins/paperstage-intake/src/directions.ts: highlight(wordsField.value)":
    HIGHLIGHTED,
  'plugins/paperstage-intake/src/editor-writing.ts: typeof example.poster === "string" ? example.poster : ""':
    "A poster React drew on the server, its title escaped",
  "plugins/paperstage-intake/src/highlight.ts: highlight(text.value)":
    HIGHLIGHTED,
  'plugins/paperstage-intake/src/modes-script.ts: "Step <b>" + (press + 1) + "</b> of " + steps.length':
    "Two counts",
  "plugins/paperstage-intake/src/modes-script.ts: last && !stepGo.disabled ? replayIcon : playIcon":
    "The editor's own icons",
  "scripts/widget-tab-regression.ts: DASHBOARD_UI_SCRIPT": CODE,
  "shared/paperstage-format/src/paperstage-detail.tsx: inLoadingOrder( renderPaperstage(withPieces(withWaysOut(props), stage)), props, )":
    "The paperstage library escapes every part of a talk",
  'sites/rizom-ai/src/story/runtime.ts: \'<a href="#\' + chapter.id + \'"><span class="rail__dot"></span><span class="rail__name"></s':
    "Its one value is a chapter's id, which the site's sections name",
  "sites/thefourth/src/home/act-two.tsx: scriptJson(spells)":
    "JSON that no value can close early",
};

const WRITES: readonly RegExp[] = [
  // React, which takes an object, written out or handed on.
  /\b__html:\s*(`[^`]*`|[^}]*?)\s*,?\s*\}/g,
  /\bdangerouslySetInnerHTML(?:=\{|:)\s*(?![\s{])([^}]*)\}/g,
  /\bsrcDoc=\{([^}]*)\}/g,
  // The component that sets the type of HTML it is handed.
  /<ProseContent\b[^>]*?\bhtml=\{([^}]*)\}/g,
  // A script in the browser.
  /\.(?:innerHTML|outerHTML|srcdoc)\s*\+?=(?!=)\s*([^;]*)/g,
  /\.insertAdjacentHTML\(([^;]*)\)/g,
  /\bdocument\.write(?:ln)?\(([^;]*)\)/g,
];

/** Markup written out in full, with no value put into it. */
const FIXED = /^(?:`(?:(?!\$\{)[^`])*`|"[^"]*"|'[^']*')$/;

/** Markdown made into cleaned HTML, and nothing added to it after. */
const CLEANED = /^markdownToHtml\([\w.]+\)$/;

const inOneLine = (written: string): string =>
  written.replace(/\s+/g, " ").trim();

/** What a constant holds, where the file has only one of its name. */
function valueOf(written: string, source: string): string {
  if (!/^\w+$/.test(written)) return written;
  const given = [
    ...source.matchAll(
      new RegExp(
        `\\bconst ${written}(?:: \\w+)? =\\s*(\`[^\`]*\`|[^;]*);`,
        "g",
      ),
    ),
  ];
  return given.length === 1 ? (given[0]?.[1] ?? written) : written;
}

function isSafeAsWritten(written: string, source: string): boolean {
  const value = inOneLine(valueOf(written, source));
  const [, hook] = /\bconst (\w+) = useMarkdownToHtml\(\);/.exec(source) ?? [];
  const cleaned =
    hook !== undefined && value.startsWith(`${hook}(`)
      ? value.replace(hook, "markdownToHtml")
      : value;
  return FIXED.test(value) || CLEANED.test(cleaned);
}

/** The writes that are not plainly safe: the file, and how what it writes starts. */
export function rawHtmlWrites(files: readonly SourceFile[]): string[] {
  return files.flatMap(({ file, source }) =>
    WRITES.flatMap((write) => [...source.matchAll(write)])
      .map(([, written]) => inOneLine(written ?? ""))
      .filter((written) => !isSafeAsWritten(written, source))
      .map((written) => `${file}: ${written.slice(0, 90)}`),
  );
}
