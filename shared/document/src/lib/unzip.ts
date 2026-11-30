import { inflateRawSync } from "node:zlib";

const LOCAL_HEADER = 0x04034b50;
const CENTRAL_HEADER = 0x02014b50;
const END_OF_CENTRAL_DIRECTORY = 0x06054b50;
const END_RECORD_BYTES = 22;
/** The end record's comment is at most this long, so the record is this near the end. */
const MAX_COMMENT_BYTES = 0xffff;
const STORED = 0;
const DEFLATED = 8;

export interface ReadZipOptions {
  /** The largest one entry may unpack to. */
  maxEntryBytes?: number | undefined;
  /** The most entries an archive may list. */
  maxEntries?: number | undefined;
}

/** An archive's entries, each unpacked when it is read. */
export interface ZipArchive {
  /** Entry names in the order the archive lists them. */
  readonly names: readonly string[];
  /** An entry's bytes; undefined when the archive has no such entry. */
  read(name: string): Uint8Array | undefined;
}

interface ZipDirectoryEntry {
  method: number;
  compressedSize: number;
  size: number;
  localOffset: number;
}

const NOT_A_ZIP = "The bytes are not a zip archive";

/** Where the end-of-central-directory record starts, searching back from the end. */
function endRecordOffset(view: DataView): number {
  const first = Math.max(
    0,
    view.byteLength - END_RECORD_BYTES - MAX_COMMENT_BYTES,
  );
  const candidates = Array.from(
    { length: Math.max(0, view.byteLength - END_RECORD_BYTES - first + 1) },
    (_, index) => view.byteLength - END_RECORD_BYTES - index,
  );
  const found = candidates.find(
    (offset) => view.getUint32(offset, true) === END_OF_CENTRAL_DIRECTORY,
  );
  if (found === undefined) throw new Error(NOT_A_ZIP);
  return found;
}

/**
 * Read a zip archive's directory. Entries unpack one at a time as they are
 * read, each refused past `maxEntryBytes` by its declared size before any
 * byte is inflated, and held to that size while inflating.
 */
export function readZip(
  bytes: Uint8Array,
  options: ReadZipOptions = {},
): ZipArchive {
  const maxEntryBytes = options.maxEntryBytes ?? 32 * 1024 * 1024;
  const maxEntries = options.maxEntries ?? 20_000;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (bytes.byteLength < END_RECORD_BYTES) throw new Error(NOT_A_ZIP);
  const end = endRecordOffset(view);
  const count = view.getUint16(end + 10, true);
  const directoryOffset = view.getUint32(end + 16, true);
  if (count > maxEntries) throw new Error("The archive lists too many entries");

  const decoder = new TextDecoder();
  const entries = new Map<string, ZipDirectoryEntry>();
  Array.from({ length: count }).reduce<number>((offset) => {
    if (
      offset + 46 > bytes.byteLength ||
      view.getUint32(offset, true) !== CENTRAL_HEADER
    )
      throw new Error(NOT_A_ZIP);
    const nameLength = view.getUint16(offset + 28, true);
    const next =
      offset +
      46 +
      nameLength +
      view.getUint16(offset + 30, true) +
      view.getUint16(offset + 32, true);
    if (next > bytes.byteLength) throw new Error(NOT_A_ZIP);
    entries.set(
      decoder.decode(bytes.subarray(offset + 46, offset + 46 + nameLength)),
      {
        method: view.getUint16(offset + 10, true),
        compressedSize: view.getUint32(offset + 20, true),
        size: view.getUint32(offset + 24, true),
        localOffset: view.getUint32(offset + 42, true),
      },
    );
    return next;
  }, directoryOffset);

  return {
    names: [...entries.keys()],
    read(name): Uint8Array | undefined {
      const entry = entries.get(name);
      if (!entry) return undefined;
      if (entry.size > maxEntryBytes)
        throw new Error(`The archive's ${name} is too large to read`);
      const local = entry.localOffset;
      if (
        local + 30 > bytes.byteLength ||
        view.getUint32(local, true) !== LOCAL_HEADER
      )
        throw new Error(NOT_A_ZIP);
      const start =
        local +
        30 +
        view.getUint16(local + 26, true) +
        view.getUint16(local + 28, true);
      const body = bytes.subarray(start, start + entry.compressedSize);
      if (body.byteLength !== entry.compressedSize) throw new Error(NOT_A_ZIP);
      if (entry.method === STORED) return body;
      if (entry.method !== DEFLATED)
        throw new Error(
          `The archive's ${name} is packed in an unsupported way`,
        );
      try {
        // A size the directory understated stops here, not in memory.
        return new Uint8Array(
          inflateRawSync(body, { maxOutputLength: maxEntryBytes }),
        );
      } catch {
        throw new Error(`The archive's ${name} is too large to read`);
      }
    },
  };
}
