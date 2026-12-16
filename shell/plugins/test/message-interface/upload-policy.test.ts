import { describe, expect, it } from "bun:test";
import {
  defaultMessageUploadFilename,
  messageTextUploadAccept,
  messageTextUploadMaxBytes,
  messageUploadAccept,
  messageUploadMaxBytes,
  messageVideoUploadMaxBytes,
  isMessageUploadDeclaredSizeAllowed,
  messageUploadLargestMaxBytes,
  normalizeTextUploadMediaType,
  sanitizeUploadFilename,
  validateMessageUpload,
  validateTextUpload,
} from "../../src/message-interface/upload-policy";

describe("message upload policy", () => {
  it("documents accepted file types and max upload sizes", () => {
    expect(messageTextUploadAccept).toBe(
      ".md,.txt,.markdown,text/plain,text/markdown,text/x-markdown",
    );
    expect(messageUploadAccept).toBe(
      ".md,.txt,.markdown,.png,.jpg,.jpeg,.webp,.gif,.pdf,.mp4,text/plain,text/markdown,text/x-markdown,image/png,image/jpeg,image/webp,image/gif,application/pdf,video/mp4",
    );
    expect(messageTextUploadMaxBytes).toBe(100_000);
    expect(messageUploadMaxBytes).toBe(5_000_000);
    expect(messageVideoUploadMaxBytes).toBe(50 * 1024 * 1024);
    expect(messageUploadLargestMaxBytes).toBe(50 * 1024 * 1024);
  });

  it("sanitizes uploaded filenames to a safe leaf name", () => {
    expect(sanitizeUploadFilename("../notes.md")).toBe("notes.md");
    expect(sanitizeUploadFilename("folder\\notes.txt")).toBe("notes.txt");
    expect(sanitizeUploadFilename("\u0000\u007f")).toBe(
      defaultMessageUploadFilename,
    );
    expect(sanitizeUploadFilename("\u0000\u007f", "upload")).toBe("upload");
  });

  it("normalizes missing text media types from supported filename extensions", () => {
    expect(normalizeTextUploadMediaType("notes.md", "")).toBe("text/markdown");
    expect(normalizeTextUploadMediaType("notes.markdown", "")).toBe(
      "text/markdown",
    );
    expect(normalizeTextUploadMediaType("notes.txt", "")).toBe("text/plain");
    expect(normalizeTextUploadMediaType("notes.bin", "")).toBe(
      "application/octet-stream",
    );
  });

  it("accepts UTF-8 text uploads and returns normalized metadata", () => {
    expect(
      validateTextUpload({
        filename: "../notes.md",
        mediaType: "",
        content: Buffer.from("# Notes"),
      }),
    ).toEqual({
      ok: true,
      filename: "notes.md",
      mediaType: "text/markdown",
      sizeBytes: 7,
      text: "# Notes",
    });
  });

  it("records the text type it accepted a file under, not another declared one", () => {
    const content = Buffer.from("<script>alert(1)</script>");
    expect(
      validateMessageUpload({
        filename: "x.md",
        mediaType: "text/html",
        content,
      }),
    ).toMatchObject({ ok: true, kind: "text", mediaType: "text/markdown" });
    expect(
      validateMessageUpload({
        filename: "x.txt",
        mediaType: "image/svg+xml",
        content,
      }),
    ).toMatchObject({ ok: true, kind: "text", mediaType: "text/plain" });
    expect(
      validateTextUpload({
        filename: "x.markdown",
        mediaType: "application/xhtml+xml",
        content,
      }),
    ).toMatchObject({ ok: true, mediaType: "text/markdown" });
  });

  it("keeps a declared text type, without its parameters", () => {
    const content = Buffer.from("# Notes");
    expect(
      validateTextUpload({
        filename: "notes.md",
        mediaType: "text/plain; charset=utf-7",
        content,
      }),
    ).toMatchObject({ ok: true, mediaType: "text/plain" });
    expect(
      validateMessageUpload({
        filename: "notes",
        mediaType: "Text/X-Markdown",
        content,
      }),
    ).toMatchObject({ ok: true, kind: "text", mediaType: "text/x-markdown" });
  });

  it("refuses a type that only begins like a text type", () => {
    expect(
      validateMessageUpload({
        filename: "notes",
        mediaType: "text/plain-but-not",
        content: Buffer.from("notes"),
      }),
    ).toMatchObject({ ok: false, code: "unsupported_type" });
  });

  it("rejects unsupported media policies before storing text content", () => {
    expect(
      validateTextUpload({
        filename: "image.png",
        mediaType: "image/png",
        content: Buffer.from("not image"),
      }),
    ).toEqual({
      ok: false,
      code: "unsupported_type",
      message: "Unsupported file upload type: image.png",
    });
  });

  it("accepts supported image uploads as native file attachments", () => {
    const pngBytes = Buffer.from([
      0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
    ]);

    expect(
      validateMessageUpload({
        filename: "../robot.png",
        mediaType: "image/png",
        content: pngBytes,
      }),
    ).toEqual({
      ok: true,
      kind: "file",
      filename: "robot.png",
      mediaType: "image/png",
      sizeBytes: pngBytes.byteLength,
    });
  });

  it("infers supported binary media types from filenames", () => {
    const pdfBytes = Buffer.from("%PDF-1.7");

    expect(
      validateMessageUpload({
        filename: "deck.pdf",
        mediaType: "application/octet-stream",
        content: pdfBytes,
      }),
    ).toEqual({
      ok: true,
      kind: "file",
      filename: "deck.pdf",
      mediaType: "application/pdf",
      sizeBytes: pdfBytes.byteLength,
    });
  });

  it("accepts an MP4 by its ftyp box, up to 50 MB", () => {
    const mp4 = (size: number): Buffer => {
      const bytes = Buffer.alloc(size);
      bytes.write("ftypisom", 4, "latin1");
      return bytes;
    };
    expect(
      validateMessageUpload({
        filename: "launch.mp4",
        mediaType: "",
        content: mp4(50 * 1024 * 1024),
      }),
    ).toMatchObject({ ok: true, kind: "file", mediaType: "video/mp4" });
    expect(
      validateMessageUpload({
        filename: "launch.mp4",
        mediaType: "video/mp4",
        content: mp4(50 * 1024 * 1024 + 1),
      }),
    ).toMatchObject({ ok: false, code: "file_too_large" });
    expect(
      validateMessageUpload({
        filename: "launch.mp4",
        mediaType: "video/mp4",
        content: Buffer.from("not a video at all"),
      }),
    ).toMatchObject({ ok: false, code: "unsupported_type" });
  });

  it("allows a declared size by the file's media type: 50 MB for a video, 5 MB otherwise", () => {
    expect(
      isMessageUploadDeclaredSizeAllowed("file", 40_000_000, "video/mp4"),
    ).toBe(true);
    expect(
      isMessageUploadDeclaredSizeAllowed("file", 40_000_000, "application/pdf"),
    ).toBe(false);
    expect(
      validateMessageUpload({
        filename: "deck.pdf",
        mediaType: "application/pdf",
        content: Buffer.concat([Buffer.from("%PDF-"), Buffer.alloc(5_000_000)]),
      }),
    ).toMatchObject({ ok: false, code: "file_too_large" });
  });

  it("rejects spoofed binary uploads with unsupported content", () => {
    expect(
      validateMessageUpload({
        filename: "image.png",
        mediaType: "image/png",
        content: Buffer.from("not image"),
      }),
    ).toEqual({
      ok: false,
      code: "unsupported_type",
      message: "Unsupported file upload type: image.png",
    });
  });

  it("rejects oversized text uploads", () => {
    expect(
      validateTextUpload({
        filename: "large.txt",
        mediaType: "text/plain",
        content: Buffer.from("x".repeat(messageTextUploadMaxBytes + 1)),
      }),
    ).toEqual({
      ok: false,
      code: "file_too_large",
      message: "File upload too large: large.txt",
    });
  });

  it("rejects binary payloads even when filename and media type are text", () => {
    expect(
      validateTextUpload({
        filename: "notes.txt",
        mediaType: "text/plain",
        content: Buffer.from(new Uint8Array([0x68, 0x69, 0x00, 0xff])),
      }),
    ).toEqual({
      ok: false,
      code: "binary_content",
      message: "Unsupported file upload type: notes.txt",
    });
  });
});
