// pdf.js ships no declarations for its browser builds; they travel as text.
declare module "pdfjs-dist/legacy/build/pdf.min.mjs" {
  const content: string;
  export default content;
}

declare module "pdfjs-dist/legacy/build/pdf.worker.min.mjs" {
  const content: string;
  export default content;
}
