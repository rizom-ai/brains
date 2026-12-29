/** The kinds of key the crypto library uses. */
export type IndexedKey = number | string | IndexedKey[];

const NUMBER = 0x10;
const STRING = 0x30;
const ARRAY = 0x50;
const END = 0x00;

/**
 * A key as bytes that sort the way IndexedDB sorts keys, so SQLite can keep
 * and range over them. A kind of key the library does not use is refused.
 */
export function encodeKey(key: unknown): Uint8Array {
  const bytes: number[] = [];
  if (!append(key, bytes)) {
    throw new DOMException("Not a key this store can keep", "DataError");
  }
  return Uint8Array.from(bytes);
}

/** As `encodeKey`, but undefined for something that is no key. */
export function encodeOptionalKey(key: unknown): Uint8Array | undefined {
  const bytes: number[] = [];
  return append(key, bytes) ? Uint8Array.from(bytes) : undefined;
}

function append(key: unknown, bytes: number[]): boolean {
  if (typeof key === "number") {
    if (Number.isNaN(key)) return false;
    const encoded = new Uint8Array(8);
    // -0 and 0 are the same key.
    new DataView(encoded.buffer).setFloat64(0, key === 0 ? 0 : key);
    bytes.push(NUMBER, ...flipNumber(encoded, (encoded[0] ?? 0) >= 0x80));
    return true;
  }
  if (typeof key === "string") {
    bytes.push(STRING);
    for (const index of Array(key.length).keys()) {
      const unit = key.charCodeAt(index);
      // 0 ends a string, so 0 and 1 are written behind a 1.
      if (unit < 2) bytes.push(0, 1);
      bytes.push(unit >> 8, unit & 0xff);
    }
    bytes.push(0, END);
    return true;
  }
  if (Array.isArray(key)) {
    bytes.push(ARRAY);
    if (!key.every((entry) => append(entry, bytes))) return false;
    bytes.push(END);
    return true;
  }
  return false;
}

/** Make a double's bytes sort as numbers do, or undo it. */
function flipNumber(bytes: Uint8Array, negative: boolean): Uint8Array {
  return bytes.map((byte, index) =>
    negative ? byte ^ 0xff : index === 0 ? byte ^ 0x80 : byte,
  );
}

export function decodeKey(bytes: Uint8Array): IndexedKey {
  return read(bytes, 0).key;
}

function read(
  bytes: Uint8Array,
  start: number,
): { key: IndexedKey; end: number } {
  const kind = bytes[start];
  if (kind === NUMBER) {
    const end = start + 9;
    const encoded = bytes.slice(start + 1, end);
    const plain = flipNumber(encoded, (encoded[0] ?? 0) < 0x80);
    return { key: new DataView(plain.buffer).getFloat64(0), end };
  }
  if (kind === STRING) return readString(bytes, start + 1, []);
  if (kind === ARRAY) return readArray(bytes, start + 1, []);
  throw new Error("The device store holds a damaged key");
}

function readString(
  bytes: Uint8Array,
  start: number,
  units: number[],
): { key: string; end: number } {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let at = start;
  while (view.getUint16(at) !== END) {
    if (view.getUint16(at) === 1) at += 2;
    units.push(view.getUint16(at));
    at += 2;
  }
  return {
    key: units.map((unit) => String.fromCharCode(unit)).join(""),
    end: at + 2,
  };
}

function readArray(
  bytes: Uint8Array,
  start: number,
  entries: IndexedKey[],
): { key: IndexedKey[]; end: number } {
  let at = start;
  while (bytes[at] !== END) {
    const entry = read(bytes, at);
    entries.push(entry.key);
    at = entry.end;
  }
  return { key: entries, end: at + 1 };
}
