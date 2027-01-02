import { describe, expect, it } from "bun:test";
import { isEpubBytes } from "../src";
import { readEpub, readEpubSections } from "../src/epub";
import { readZip } from "../src/lib/unzip";
import { testEpub, testZip } from "./support/zip";

const text = (bytes: Uint8Array | undefined): string | undefined =>
  bytes && new TextDecoder().decode(bytes);

describe("reading a zip archive", () => {
  it("reads stored and deflated entries by name", () => {
    const archive = readZip(
      testZip([
        { name: "mimetype", data: "application/epub+zip", store: true },
        { name: "a/long.txt", data: "tide ".repeat(400) },
      ]),
    );

    expect(archive.names).toEqual(["mimetype", "a/long.txt"]);
    expect(text(archive.read("mimetype"))).toBe("application/epub+zip");
    expect(text(archive.read("a/long.txt"))).toBe("tide ".repeat(400));
    expect(archive.read("missing")).toBeUndefined();
  });

  it("refuses bytes that are not an archive", () => {
    expect(() => readZip(new TextEncoder().encode("%PDF-1.4"))).toThrow(
      "not a zip archive",
    );
  });

  it("refuses an entry that unpacks beyond the limit, without unpacking it", () => {
    const archive = readZip(
      testZip([{ name: "big.txt", data: "a".repeat(50_000) }]),
      { maxEntryBytes: 10_000 },
    );

    expect(() => archive.read("big.txt")).toThrow("too large");
  });

  it("refuses an archive whose directory points outside it", () => {
    const bytes = testZip([{ name: "a.txt", data: "a" }]);
    // The end record claims a directory far past the end of the bytes.
    new DataView(bytes.buffer, bytes.byteOffset).setUint32(
      bytes.length - 22 + 16,
      0xfffffff0,
      true,
    );

    expect(() => readZip(bytes)).toThrow("not a zip archive");
  });
});

describe("recognising an EPUB", () => {
  it("is a zip whose first entry is the stored EPUB mimetype", () => {
    expect(isEpubBytes(testEpub())).toBe(true);
  });

  it("is not another zip, another mimetype, or a PDF", () => {
    expect(isEpubBytes(testZip([{ name: "a.txt", data: "a" }]))).toBe(false);
    expect(isEpubBytes(testEpub({ mimetype: "application/x-zip-file" }))).toBe(
      false,
    );
    expect(isEpubBytes(new TextEncoder().encode("%PDF-1.4\n"))).toBe(false);
    expect(isEpubBytes(new Uint8Array())).toBe(false);
  });
});

describe("reading an EPUB", () => {
  it("reads its title, its sections and its table of contents", () => {
    expect(readEpub(testEpub())).toEqual({
      title: "Harbor & Tide",
      sectionCount: 3,
      contents: [
        { title: "Part One", depth: 0 },
        { title: "Leaving & arriving", depth: 1 },
        { title: "The long watch", depth: 1 },
        { title: "Afterword", depth: 0 },
      ],
    });
  });

  it("opens a single section by position without returning the rest of the book", () => {
    expect(readEpubSections(testEpub(), { offset: 1, maxSections: 1 })).toEqual(
      { sections: ["Chapter 2"], total: 3 },
    );
    expect(
      readEpubSections(testEpub(), { offset: 3, maxSections: 1 }).sections,
    ).toEqual([]);
  });

  it("counts the spine of a book with no table of contents", () => {
    expect(
      readEpub(testEpub({ chapters: 2, nav: "<html><body/></html>" })),
    ).toEqual({ title: "Harbor & Tide", sectionCount: 2, contents: [] });
  });

  it("reads a book whose addresses have a stray percent sign", () => {
    const book = testEpub({ chapters: 2, chapterName: (id) => `${id}00%` });

    expect(readEpub(book).sectionCount).toBe(2);
    expect(readEpubSections(book, { maxSections: 2 }).sections).toEqual([
      "Chapter 1",
      "Chapter 2",
    ]);
  });

  it("says why a package cannot be read", () => {
    expect(() =>
      readEpub(
        testZip([
          { name: "mimetype", data: "application/epub+zip", store: true },
        ]),
      ),
    ).toThrow("names no package document");
  });
});
