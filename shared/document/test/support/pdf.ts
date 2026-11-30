/**
 * A PDF with one page per entry; a page whose text is empty draws nothing,
 * as a scanned page has no text layer. Offsets in the cross-reference table
 * are exact, so any reader opens it.
 */
export function testPdf(pages: readonly string[]): Uint8Array {
  const escape = (text: string): string =>
    text.replaceAll("\\", "\\\\").replaceAll("(", "\\(").replaceAll(")", "\\)");
  // Objects 1-3 are the catalog, the page tree and the font; each page is
  // two more: the page and its content stream.
  const pageId = (index: number): number => 4 + index * 2;
  const objects: string[] = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    `<< /Type /Pages /Kids [${pages.map((_, index) => `${pageId(index)} 0 R`).join(" ")}] /Count ${pages.length} >>`,
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
    ...pages.flatMap((text, index) => {
      const stream = text
        ? `BT /F1 12 Tf 72 720 Td (${escape(text)}) Tj ET`
        : "";
      return [
        `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents ${pageId(index) + 1} 0 R /Resources << /Font << /F1 3 0 R >> >> >>`,
        `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`,
      ];
    }),
  ];
  const header = "%PDF-1.4\n";
  const bodies = objects.map(
    (body, index) => `${index + 1} 0 obj\n${body}\nendobj\n`,
  );
  // Each object starts where the one before it ends.
  const { offsets, end } = bodies.reduce<{ offsets: number[]; end: number }>(
    (state, body) => ({
      offsets: [...state.offsets, state.end],
      end: state.end + body.length,
    }),
    { offsets: [], end: header.length },
  );
  const xref = [
    `xref\n0 ${objects.length + 1}\n`,
    "0000000000 65535 f \n",
    ...offsets.map(
      (offset) => `${String(offset).padStart(10, "0")} 00000 n \n`,
    ),
  ].join("");
  const trailer = `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${end}\n%%EOF\n`;
  return new TextEncoder().encode(header + bodies.join("") + xref + trailer);
}
