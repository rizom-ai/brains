// Extracts the PDF's text content as flat paragraphs (one block per page),
// not structured markdown — there is no heading/list/table detection. The
// caller wraps the result in title frontmatter, hence "markdown".
export const defaultPdfMarkdownMaxBytes = 5_000_000;
export const defaultPdfMarkdownMaxPages = 50;

export interface ExtractPdfMarkdownOptions {
  /** Maximum PDF input size for synchronous extraction. */
  maxBytes?: number | undefined;
  /** Maximum page count for synchronous extraction. */
  maxPages?: number | undefined;
}

/** A PDF's pages as text, in order, as far as they were read. */
export interface PdfPages {
  /** One entry per page read; a page with no text layer reads as "". */
  readonly pages: readonly string[];
  /** The pages the PDF has. */
  readonly total: number;
}

/**
 * Read a PDF's pages as text, the first `maxPages` of them. The worker
 * pdf.js needs loads in this process: the brain ships as one bundled file.
 */
export async function readPdfPages(
  content: Uint8Array,
  options: { readonly maxPages: number },
): Promise<PdfPages> {
  const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
  // Load the worker in this process. The brain ships as one bundled file, so
  // pdf.js cannot load it from a file next to its own.
  // @ts-expect-error -- pdf.js ships no declarations for its worker module.
  await import("pdfjs-dist/legacy/build/pdf.worker.mjs");
  const loadingTask = pdfjs.getDocument({
    data: new Uint8Array(content),
    disableFontFace: false,
    useSystemFonts: true,
    useWorkerFetch: false,
  });
  const document = await loadingTask.promise;
  try {
    const count = Math.min(document.numPages, options.maxPages);
    const pages = await Array.from({ length: count }).reduce<Promise<string[]>>(
      async (read, _page, index) => {
        const done = await read;
        const page = await document.getPage(index + 1);
        const textContent = await page.getTextContent();
        const text = textContent.items
          .flatMap((item) => ("str" in item ? [item.str] : []))
          .join(" ")
          .replace(/\s+/g, " ")
          .trim();
        return [...done, text];
      },
      Promise.resolve([]),
    );
    return { pages, total: document.numPages };
  } finally {
    await loadingTask.destroy();
  }
}

export async function extractPdfMarkdown(
  content: Uint8Array,
  options: ExtractPdfMarkdownOptions = {},
): Promise<string> {
  const maxBytes = options.maxBytes ?? defaultPdfMarkdownMaxBytes;
  if (content.byteLength > maxBytes) {
    throw new Error(
      `Uploaded PDF is too large for synchronous markdown extraction (${content.byteLength} bytes; max ${maxBytes} bytes)`,
    );
  }
  const maxPages = options.maxPages ?? defaultPdfMarkdownMaxPages;
  const { pages, total } = await readPdfPages(content, {
    maxPages: maxPages + 1,
  });
  if (total > maxPages) {
    throw new Error(
      `Uploaded PDF has ${total} pages; maximum supported for synchronous markdown extraction is ${maxPages}`,
    );
  }
  const markdown = pages
    .filter((text) => text.length > 0)
    .join("\n\n")
    .trim();
  if (!markdown) {
    throw new Error("Could not extract text from the uploaded PDF");
  }
  return markdown;
}
