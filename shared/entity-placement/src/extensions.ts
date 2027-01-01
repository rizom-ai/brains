/** The extensions an image entity's bytes are stored under. */
export const IMAGE_EXTENSIONS: readonly string[] = [
  ".png",
  ".jpg",
  ".jpeg",
  ".webp",
  ".gif",
  ".svg",
];

/** The extensions a document entity's bytes are stored under. */
export const DOCUMENT_EXTENSIONS: readonly string[] = [".pdf", ".epub"];

/** What the name of the file beside a document's, with its details, adds. */
export const DOCUMENT_SIDECAR_SUFFIX: string = ".meta.json";

/** The file extension for a document's media type; a PDF's by default. */
export function getExtensionForDocumentMediaType(
  mediaType: string | undefined,
): string {
  return mediaType === "application/epub+zip" ? ".epub" : ".pdf";
}

/** The file extension for an image format name: `jpeg` → `.jpg`. */
export function getExtensionForFormat(format: string): string {
  switch (format.toLowerCase()) {
    case "jpeg":
      return ".jpg";
    case "svg+xml":
      return ".svg";
    default:
      return `.${format.toLowerCase()}`;
  }
}
