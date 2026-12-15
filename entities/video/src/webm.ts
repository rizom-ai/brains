/** What a WebM's elements say about it. */
export interface WebmDescription {
  readonly durationSeconds: number;
  readonly width: number;
  readonly height: number;
}

interface Element {
  readonly id: number;
  /** Where the payload starts and ends, within the file. */
  readonly start: number;
  readonly end: number;
}

const SEGMENT = 0x18538067;
const INFO = 0x1549a966;
const TIMECODE_SCALE = 0x2ad7b1;
const DURATION = 0x4489;
const TRACKS = 0x1654ae6b;
const TRACK_ENTRY = 0xae;
const VIDEO = 0xe0;
const PIXEL_WIDTH = 0xb0;
const PIXEL_HEIGHT = 0xba;

/** True when the bytes open with an EBML header, as a WebM does. */
export function isWebm(bytes: Uint8Array): boolean {
  return (
    bytes.byteLength >= 4 &&
    bytes[0] === 0x1a &&
    bytes[1] === 0x45 &&
    bytes[2] === 0xdf &&
    bytes[3] === 0xa3
  );
}

/**
 * The length and frame size a WebM records: its segment info's duration,
 * scaled by its timecode scale, and the pixel size of its first video
 * track. Throws when it records no length.
 */
export function describeWebm(bytes: Uint8Array): WebmDescription {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const top = elementsIn(view, 0, bytes.byteLength);
  const segment = top.find((found) => found.id === SEGMENT);
  const children = segment ? elementsIn(view, segment.start, segment.end) : [];
  const info = children.find((found) => found.id === INFO);
  const infoChildren = info ? elementsIn(view, info.start, info.end) : [];
  const scale = infoChildren.find((found) => found.id === TIMECODE_SCALE);
  const duration = infoChildren.find((found) => found.id === DURATION);
  const ticks = duration && readFloat(view, duration);
  const nanosPerTick = scale ? readUint(view, scale) : 1_000_000;
  if (ticks === undefined || !(ticks > 0) || nanosPerTick <= 0) {
    throw new Error("The video's length could not be read");
  }
  const tracks = children.find((found) => found.id === TRACKS);
  const frame = (tracks ? elementsIn(view, tracks.start, tracks.end) : [])
    .filter((found) => found.id === TRACK_ENTRY)
    .map((entry) =>
      elementsIn(view, entry.start, entry.end).find(
        (found) => found.id === VIDEO,
      ),
    )
    .map((video) => {
      if (!video) return undefined;
      const fields = elementsIn(view, video.start, video.end);
      const width = fields.find((found) => found.id === PIXEL_WIDTH);
      const height = fields.find((found) => found.id === PIXEL_HEIGHT);
      return width && height
        ? { width: readUint(view, width), height: readUint(view, height) }
        : undefined;
    })
    .find((size) => size !== undefined && size.width > 0 && size.height > 0);
  return {
    durationSeconds: (ticks * nanosPerTick) / 1e9,
    width: frame?.width ?? 0,
    height: frame?.height ?? 0,
  };
}

/** A variable-length integer's byte count, from its first byte's leading zeros. */
function vintLength(first: number): number {
  const leading = Math.clz32(first) - 24;
  return leading < 8 ? leading + 1 : 0;
}

/**
 * The elements laid end to end between `start` and `end`. An element whose
 * size is unknown runs to `end`; one that runs past it, or cannot be read,
 * ends the list.
 */
function elementsIn(view: DataView, start: number, end: number): Element[] {
  if (start >= end) return [];
  const idLength = vintLength(view.getUint8(start));
  if (idLength === 0 || idLength > 4 || start + idLength >= end) return [];
  const id = readBytes(view, start, idLength);
  const sizeAt = start + idLength;
  const sizeLength = vintLength(view.getUint8(sizeAt));
  if (sizeLength === 0 || sizeAt + sizeLength > end) return [];
  // The size's own bits: its first byte without the length marker, then
  // the rest; all of them set means the size is unknown.
  const firstBits = view.getUint8(sizeAt) & (0xff >> sizeLength);
  const rest = Array.from({ length: sizeLength - 1 }, (_, index) =>
    view.getUint8(sizeAt + 1 + index),
  );
  const raw = rest.reduce((value, byte) => value * 256 + byte, firstBits);
  const unknown =
    firstBits === 0xff >> sizeLength && rest.every((byte) => byte === 0xff);
  const payload = sizeAt + sizeLength;
  const payloadEnd = unknown ? end : payload + raw;
  if (payloadEnd > end) return [];
  return [
    { id, start: payload, end: payloadEnd },
    ...elementsIn(view, payloadEnd, end),
  ];
}

function readBytes(view: DataView, start: number, length: number): number {
  return Array.from({ length }, (_, index) =>
    view.getUint8(start + index),
  ).reduce((value, byte) => value * 256 + byte, 0);
}

function readUint(view: DataView, found: Element): number {
  const length = found.end - found.start;
  return length > 0 && length <= 8 ? readBytes(view, found.start, length) : 0;
}

function readFloat(view: DataView, found: Element): number | undefined {
  const length = found.end - found.start;
  if (length === 4) return view.getFloat32(found.start);
  if (length === 8) return view.getFloat64(found.start);
  return undefined;
}
