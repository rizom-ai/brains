/** A zip's first local file header, "PK\x03\x04". */
const ZIP_SIGNATURE: readonly number[] = [0x50, 0x4b, 0x03, 0x04];
const MIMETYPE_NAME = "mimetype";
export const EPUB_MEDIA_TYPE = "application/epub+zip";
/** A local file header before its name. */
const LOCAL_HEADER_BYTES = 30;

/** Whether bytes open as a zip archive. */
export function isZipBytes(bytes: Uint8Array): boolean {
  return (
    bytes.byteLength >= ZIP_SIGNATURE.length &&
    ZIP_SIGNATURE.every((byte, index) => bytes[index] === byte)
  );
}

/**
 * Whether bytes are an EPUB: a zip whose first entry is `mimetype`, stored
 * uncompressed and holding the EPUB media type, as the format requires so a
 * reader can tell without unpacking. Nothing is unpacked here.
 */
export function isEpubBytes(bytes: Uint8Array): boolean {
  if (!isZipBytes(bytes)) return false;
  const expected = `${MIMETYPE_NAME}${EPUB_MEDIA_TYPE}`;
  if (bytes.byteLength < LOCAL_HEADER_BYTES + expected.length) return false;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  // Stored, named `mimetype`, with no extra field between name and content.
  if (
    view.getUint16(8, true) !== 0 ||
    view.getUint16(26, true) !== MIMETYPE_NAME.length ||
    view.getUint16(28, true) !== 0
  )
    return false;
  return [...expected].every(
    (char, index) => bytes[LOCAL_HEADER_BYTES + index] === char.charCodeAt(0),
  );
}
