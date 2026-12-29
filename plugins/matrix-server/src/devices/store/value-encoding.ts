/**
 * The values the crypto library keeps, as bytes in a format of our own. The
 * library has encrypted what is secret in them. A kind of value it does not
 * use today is refused rather than dropped, so an upgrade that needs more
 * fails its tests instead of losing data.
 */
const KIND = {
  undefined: 0,
  null: 1,
  false: 2,
  true: 3,
  number: 4,
  string: 5,
  bytes: 6,
  array: 7,
  object: 8,
  map: 9,
};

/** Half a character, which UTF-8 cannot carry. */
const LONE_SURROGATE = /\p{Surrogate}/u;

export function encodeValue(value: unknown): Uint8Array {
  const parts: Uint8Array[] = [];
  write(value, parts);
  return new Uint8Array(Buffer.concat(parts));
}

function write(value: unknown, parts: Uint8Array[]): void {
  const kind = (code: number): void => void parts.push(Uint8Array.of(code));
  const length = (count: number): void => {
    const bytes = new Uint8Array(4);
    new DataView(bytes.buffer).setUint32(0, count);
    parts.push(bytes);
  };
  if (value === undefined) return kind(KIND.undefined);
  if (value === null) return kind(KIND.null);
  if (value === false) return kind(KIND.false);
  if (value === true) return kind(KIND.true);
  if (typeof value === "number") {
    kind(KIND.number);
    const bytes = new Uint8Array(8);
    new DataView(bytes.buffer).setFloat64(0, value);
    parts.push(bytes);
    return;
  }
  if (typeof value === "string" && !LONE_SURROGATE.test(value)) {
    const bytes = new TextEncoder().encode(value);
    kind(KIND.string);
    length(bytes.length);
    parts.push(bytes);
    return;
  }
  if (value instanceof Uint8Array) {
    kind(KIND.bytes);
    length(value.length);
    parts.push(value);
    return;
  }
  if (Array.isArray(value)) {
    kind(KIND.array);
    length(value.length);
    for (const entry of value) write(entry, parts);
    return;
  }
  if (value instanceof Map) return writePairs(KIND.map, [...value]);
  if (isPlainObject(value)) {
    return writePairs(KIND.object, Object.entries(value));
  }
  throw new DOMException(
    `The device store cannot keep ${Object.prototype.toString.call(value)}`,
    "DataCloneError",
  );

  function writePairs(code: number, pairs: [unknown, unknown][]): void {
    kind(code);
    length(pairs.length);
    for (const [name, entry] of pairs) {
      write(name, parts);
      write(entry, parts);
    }
  }
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  if (typeof value !== "object" || value === null) return false;
  const prototype: unknown = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
}

export function decodeValue(bytes: Uint8Array): unknown {
  return new ValueReader(bytes).read();
}

class ValueReader {
  private readonly bytes: Uint8Array;
  private readonly view: DataView;
  private at = 0;

  constructor(bytes: Uint8Array) {
    this.bytes = bytes;
    this.view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  }

  read(): unknown {
    const kind = this.view.getUint8(this.at);
    this.at += 1;
    switch (kind) {
      case KIND.undefined:
        return undefined;
      case KIND.null:
        return null;
      case KIND.false:
        return false;
      case KIND.true:
        return true;
      case KIND.number:
        this.at += 8;
        return this.view.getFloat64(this.at - 8);
      case KIND.string:
        return new TextDecoder().decode(this.take(this.length()));
      case KIND.bytes:
        return this.take(this.length());
      case KIND.array:
        return Array.from({ length: this.length() }, () => this.read());
      case KIND.object:
        return Object.fromEntries(
          this.pairs().map(([name, entry]) => [String(name), entry]),
        );
      case KIND.map:
        return new Map(this.pairs());
      default:
        throw new Error("The device store holds a damaged value");
    }
  }

  private length(): number {
    this.at += 4;
    return this.view.getUint32(this.at - 4);
  }

  private take(length: number): Uint8Array {
    this.at += length;
    return this.bytes.slice(this.at - length, this.at);
  }

  private pairs(): [unknown, unknown][] {
    return Array.from({ length: this.length() }, () => [
      this.read(),
      this.read(),
    ]);
  }
}
