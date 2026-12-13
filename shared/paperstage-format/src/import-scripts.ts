import { importScript } from "paperstage/import-script";
// @ts-expect-error -- pdf.js ships no declarations for its browser builds; they travel as text.
import pdfModule from "pdfjs-dist/legacy/build/pdf.min.mjs" with { type: "text" };
// @ts-expect-error -- as above, for its worker.
import pdfWorkerModule from "pdfjs-dist/legacy/build/pdf.worker.min.mjs" with { type: "text" };

/**
 * Importing a deck in the browser: the library's importer (`paperstage/import.js`),
 * and pdf.js, which a page loads only when a PDF is chosen. Served as files
 * by a brain that offers import.
 */
export const paperstageImportScript: string = importScript;

/** pdf.js (`pdfjs-dist`), its legacy build so Safari reads PDFs too, and its worker, as text. */
export const pdfScript: string = String(pdfModule);
export const pdfWorkerScript: string = String(pdfWorkerModule);
