import { importScript } from "paperstage/import-script";
import pdfModule from "pdfjs-dist/legacy/build/pdf.min.mjs" with { type: "text" };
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
