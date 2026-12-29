import { describe, expect, it } from "bun:test";
import { readDocumentText } from "../src/files";
import { testPdf } from "./support/pdf";
import { testEpub, testZip } from "./support/zip";

describe("reading a PDF's text", () => {
  it("reads every page, in order", async () => {
    const result = await readDocumentText(
      testPdf(["Harbor survey", "Readings at dawn", "Appendix"]),
    );

    expect(result).toEqual({
      status: "read",
      text: "Harbor survey\n\nReadings at dawn\n\nAppendix",
      unit: "page",
      read: 3,
      total: 3,
    });
  });

  it("reads up to its limit, and says how far it got", async () => {
    const result = await readDocumentText(testPdf(["One", "Two", "Three"]), {
      maxParts: 2,
    });

    expect(result).toEqual({
      status: "read",
      text: "One\n\nTwo",
      unit: "page",
      read: 2,
      total: 3,
    });
  });

  it("finds no text in a PDF of scanned pages, without failing", async () => {
    expect(await readDocumentText(testPdf(["", ""]))).toEqual({
      status: "no-text",
      unit: "page",
      total: 2,
    });
  });

  it("skips a page without text among pages with it", async () => {
    const result = await readDocumentText(testPdf(["Cover", "", "End"]));

    expect(result).toMatchObject({ text: "Cover\n\nEnd", read: 3, total: 3 });
  });
});

describe("reading an EPUB's text", () => {
  it("reads every section of its spine, in order, as plain text", async () => {
    const result = await readDocumentText(testEpub({ chapters: 3 }));

    expect(result).toEqual({
      status: "read",
      text: "Chapter 1\n\nChapter 2\n\nChapter 3",
      unit: "section",
      read: 3,
      total: 3,
    });
  });

  it("reads up to its limit, and says how far it got", async () => {
    expect(
      await readDocumentText(testEpub({ chapters: 4 }), { maxParts: 2 }),
    ).toMatchObject({ text: "Chapter 1\n\nChapter 2", read: 2, total: 4 });
  });
});

describe("a file that is not a document", () => {
  it("is refused with what is accepted", async () => {
    await expect(
      readDocumentText(testZip([{ name: "a.txt", data: "a" }])),
    ).rejects.toThrow("The file is not a PDF or an EPUB");
  });
});
