import { describe, expect, it } from "bun:test";
import {
  DOCUMENT_FORMATS,
  documentFormatOfBytes,
  documentMetadataSchema,
  stageDocumentEntity,
} from "../src";
import { describeDocumentBytes } from "../src/files";
import { testEpub, testZip } from "./support/zip";

const PDF = new TextEncoder().encode(
  "%PDF-1.4\n<< /Type /Pages /Count 4 >>\n%%EOF\n",
);

describe("a document's format", () => {
  it("names each stored format and the extension its file takes", () => {
    expect(DOCUMENT_FORMATS).toEqual({
      "application/pdf": { label: "PDF", extension: ".pdf" },
      "application/epub+zip": { label: "EPUB", extension: ".epub" },
    });
  });

  it("is told from the bytes, not the name", () => {
    expect(documentFormatOfBytes(PDF)).toBe("application/pdf");
    expect(documentFormatOfBytes(testEpub())).toBe("application/epub+zip");
    expect(
      documentFormatOfBytes(testZip([{ name: "a.txt", data: "a" }])),
    ).toBeUndefined();
    expect(documentFormatOfBytes(new Uint8Array())).toBeUndefined();
  });

  it("is stored as one of the two, with the count its format has", () => {
    const base = { filename: "a", origin: "uploaded" };
    expect(
      documentMetadataSchema.parse({
        ...base,
        mimeType: "application/epub+zip",
        sectionCount: 12,
      }),
    ).toMatchObject({ mimeType: "application/epub+zip", sectionCount: 12 });
    expect(
      documentMetadataSchema.safeParse({ ...base, mimeType: "application/zip" })
        .success,
    ).toBe(false);
  });
});

describe("describing a file's bytes", () => {
  it("counts a PDF's pages", () => {
    expect(describeDocumentBytes(PDF)).toEqual({
      mimeType: "application/pdf",
      pageCount: 4,
    });
  });

  it("leaves out a page count the PDF does not state", () => {
    expect(
      describeDocumentBytes(new TextEncoder().encode("%PDF-1.4\n")),
    ).toEqual({ mimeType: "application/pdf" });
  });

  it("counts an EPUB's sections from its spine", () => {
    expect(describeDocumentBytes(testEpub({ chapters: 5 }))).toEqual({
      mimeType: "application/epub+zip",
      sectionCount: 5,
    });
  });

  it("says what is accepted when the bytes are neither", () => {
    expect(() =>
      describeDocumentBytes(testZip([{ name: "a.txt", data: "a" }])),
    ).toThrow("The file is not a PDF or an EPUB");
  });

  it("says why an EPUB cannot be read", () => {
    expect(() =>
      describeDocumentBytes(
        testZip([
          { name: "mimetype", data: "application/epub+zip", store: true },
        ]),
      ),
    ).toThrow("names no package document");
  });
});

describe("staging a document", () => {
  it("stores an EPUB under its own media type", async () => {
    const epub = testEpub();
    const { entity } = await stageDocumentEntity(
      {
        stageAsset: async (_source, _options) => ({
          ref: `asset://sha256/${"a".repeat(64)}`,
          digest: "a".repeat(64),
          sizeBytes: epub.byteLength,
        }),
      },
      epub,
      { filename: "harbor.epub", origin: "uploaded", sectionCount: 3 },
    );

    expect(entity.metadata).toMatchObject({
      mimeType: "application/epub+zip",
      sectionCount: 3,
    });
  });
});
