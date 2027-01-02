import { crc32, deflateRawSync } from "node:zlib";

/** A file for a test archive; `store` keeps it uncompressed. */
export interface TestZipEntry {
  name: string;
  data: Uint8Array | string;
  store?: boolean;
}

/** A small zip archive, as an EPUB writer makes one. */
export function testZip(entries: TestZipEntry[]): Uint8Array {
  const encoder = new TextEncoder();
  const records = entries.reduce<
    Array<{ local: Uint8Array; central: Uint8Array }>
  >((written, entry) => {
    const offset = written.reduce((sum, r) => sum + r.local.length, 0);
    const raw =
      typeof entry.data === "string" ? encoder.encode(entry.data) : entry.data;
    const body = entry.store ? raw : new Uint8Array(deflateRawSync(raw));
    const name = encoder.encode(entry.name);
    const fields = (central: boolean): Uint8Array => {
      const bytes = new Uint8Array((central ? 46 : 30) + name.length);
      const view = new DataView(bytes.buffer);
      const at = central ? 2 : 0;
      view.setUint32(0, central ? 0x02014b50 : 0x04034b50, true);
      view.setUint16(4 + at, 20, true);
      view.setUint16(8 + at, entry.store ? 0 : 8, true);
      view.setUint32(14 + at, crc32(raw), true);
      view.setUint32(18 + at, body.length, true);
      view.setUint32(22 + at, raw.length, true);
      view.setUint16(26 + at, name.length, true);
      if (central) view.setUint32(42, offset, true);
      bytes.set(name, central ? 46 : 30);
      return bytes;
    };
    const local = new Uint8Array(30 + name.length + body.length);
    local.set(fields(false));
    local.set(body, 30 + name.length);
    return [...written, { local, central: fields(true) }];
  }, []);
  const localSize = records.reduce((sum, r) => sum + r.local.length, 0);
  const centralSize = records.reduce((sum, r) => sum + r.central.length, 0);
  const end = new Uint8Array(22);
  const view = new DataView(end.buffer);
  view.setUint32(0, 0x06054b50, true);
  view.setUint16(8, records.length, true);
  view.setUint16(10, records.length, true);
  view.setUint32(12, centralSize, true);
  view.setUint32(16, localSize, true);
  return Buffer.concat([
    ...records.map((r) => r.local),
    ...records.map((r) => r.central),
    end,
  ]);
}

const CONTAINER = `<?xml version="1.0"?>
<container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container">
<rootfiles><rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/></rootfiles>
</container>`;

/** An EPUB 3 package with a title, a nested table of contents and chapters. */
export function testEpub(
  options: {
    title?: string;
    chapters?: number;
    nav?: string;
    mimetype?: string;
    /** A chapter's file, without its extension. */
    chapterName?: (id: number) => string;
  } = {},
): Uint8Array {
  const count = options.chapters ?? 3;
  const nameOf = options.chapterName ?? ((id): string => `chapter-${id}`);
  const ids = Array.from({ length: count }, (_, index) => index + 1);
  const opf = `<?xml version="1.0"?>
<package xmlns="http://www.idpf.org/2007/opf" version="3.0">
<metadata xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:title>${options.title ?? "Harbor &amp; Tide"}</dc:title></metadata>
<manifest>
<item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/>
${ids.map((id) => `<item id="c${id}" href="${nameOf(id)}.xhtml" media-type="application/xhtml+xml"/>`).join("\n")}
</manifest>
<spine>${ids.map((id) => `<itemref idref="c${id}"/>`).join("")}</spine>
</package>`;
  const nav =
    options.nav ??
    `<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops"><body>
<nav epub:type="toc" id="toc"><h1>Contents</h1>
<ol>
<li><span>Part One</span><ol>
<li><a href="chapter-1.xhtml">Leaving &amp; arriving</a></li>
<li><a href="chapter-2.xhtml">The <em>long</em> watch</a></li>
</ol></li>
<li><a href="chapter-3.xhtml">Afterword</a></li>
</ol></nav></body></html>`;
  return testZip([
    {
      name: "mimetype",
      data: options.mimetype ?? "application/epub+zip",
      store: true,
    },
    { name: "META-INF/container.xml", data: CONTAINER },
    { name: "OEBPS/content.opf", data: opf },
    { name: "OEBPS/nav.xhtml", data: nav },
    ...ids.map((id) => ({
      name: `OEBPS/${nameOf(id)}.xhtml`,
      data: `<html xmlns="http://www.w3.org/1999/xhtml"><body><p>Chapter ${id}</p></body></html>`,
    })),
  ]);
}
