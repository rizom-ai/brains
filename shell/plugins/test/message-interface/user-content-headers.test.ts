import { describe, expect, it } from "bun:test";
import { userContentResponseHeaders } from "../../src/message-interface/user-content-headers";

const sandbox = "sandbox; default-src 'none'";

function headersFor(
  mediaType: string,
  disposition: "inline" | "attachment" = "inline",
): Headers {
  return userContentResponseHeaders({
    mediaType,
    filename: "file",
    sizeBytes: 3,
    disposition,
  });
}

describe("userContentResponseHeaders", () => {
  it("never lets a browser guess the type", () => {
    ["text/plain", "image/png", "text/html", ""].forEach((mediaType) => {
      expect(headersFor(mediaType).get("X-Content-Type-Options")).toBe(
        "nosniff",
      );
    });
  });

  it("shows text as plain text, sandboxed", () => {
    ["text/plain", "text/markdown", "text/x-markdown", "Text/Markdown"].forEach(
      (mediaType) => {
        const headers = headersFor(mediaType);
        expect(headers.get("Content-Type")).toBe("text/plain; charset=utf-8");
        expect(headers.get("Content-Disposition")).toStartWith("inline;");
        expect(headers.get("Content-Security-Policy")).toBe(sandbox);
      },
    );
  });

  it("ignores a text type's parameters", () => {
    expect(headersFor("text/plain; charset=utf-7").get("Content-Type")).toBe(
      "text/plain; charset=utf-8",
    );
  });

  it("shows raster images, PDFs and MP4s inline as themselves", () => {
    [
      "image/png",
      "image/jpeg",
      "image/webp",
      "image/gif",
      "application/pdf",
      "video/mp4",
    ].forEach((mediaType) => {
      const headers = headersFor(mediaType);
      expect(headers.get("Content-Type")).toBe(mediaType);
      expect(headers.get("Content-Disposition")).toStartWith("inline;");
      expect(headers.get("Content-Length")).toBe("3");
    });
  });

  it("hands anything else over as a download of opaque bytes", () => {
    [
      "text/html",
      "TEXT/HTML; charset=utf-8",
      "image/svg+xml",
      "application/xhtml+xml",
      "application/xml",
      "text/xml",
      "text/javascript",
      "application/x-unknown",
      "",
    ].forEach((mediaType) => {
      const headers = headersFor(mediaType);
      expect(headers.get("Content-Type")).toBe("application/octet-stream");
      expect(headers.get("Content-Disposition")).toBe(
        "attachment; filename=\"file\"; filename*=UTF-8''file",
      );
      expect(headers.get("Content-Security-Policy")).toBe(sandbox);
    });
  });

  it("keeps a requested download a download", () => {
    const headers = headersFor("image/png", "attachment");
    expect(headers.get("Content-Type")).toBe("image/png");
    expect(headers.get("Content-Disposition")).toStartWith("attachment;");
  });
});
