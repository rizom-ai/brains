import { describe, expect, it } from "bun:test";
import {
  documentMetadataSchema,
  documentOrigin,
  withDocumentOrigin,
} from "../src";

describe("a document's origin", () => {
  it("is what the document declares", () => {
    expect(documentOrigin({ origin: "uploaded" })).toBe("uploaded");
    // The declaration wins over what the provenance fields suggest.
    expect(
      documentOrigin({
        origin: "uploaded",
        sourceEntityType: "deck",
        sourceEntityId: "harbor",
      }),
    ).toBe("uploaded");
  });

  it("is rendered for an undeclared document that names its source entry", () => {
    expect(
      documentOrigin({ sourceEntityType: "deck", sourceEntityId: "harbor" }),
    ).toBe("rendered");
  });

  it("is uploaded for an undeclared document with no source entry", () => {
    expect(documentOrigin({})).toBe("uploaded");
    // Half a source names no entry.
    expect(documentOrigin({ sourceEntityType: "deck" })).toBe("uploaded");
  });

  it("is stored on the metadata, as one of the two", () => {
    const base = { mimeType: "application/pdf", filename: "a.pdf" };
    expect(
      documentMetadataSchema.parse({ ...base, origin: "rendered" }).origin,
    ).toBe("rendered");
    expect(
      documentMetadataSchema.safeParse({ ...base, origin: "imported" }).success,
    ).toBe(false);
  });

  it("is added to metadata stored before documents declared it", () => {
    expect(
      withDocumentOrigin({
        filename: "a.pdf",
        sourceEntityType: "deck",
        sourceEntityId: "harbor",
      }),
    ).toEqual({
      filename: "a.pdf",
      sourceEntityType: "deck",
      sourceEntityId: "harbor",
      origin: "rendered",
    });
    expect(withDocumentOrigin({ filename: "a.pdf" })).toEqual({
      filename: "a.pdf",
      origin: "uploaded",
    });
  });

  it("leaves current metadata, and anything that is not metadata, unchanged", () => {
    const current = { filename: "a.pdf", origin: "uploaded" };
    expect(withDocumentOrigin(current)).toBe(current);
    expect(withDocumentOrigin(undefined)).toBeUndefined();
    expect(withDocumentOrigin("nonsense")).toBe("nonsense");
  });
});
