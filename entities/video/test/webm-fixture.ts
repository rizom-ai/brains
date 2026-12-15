/** An EBML element: its ID bytes, an 8-byte size, then its payload. */
export function element(id: number, ...payload: Uint8Array[]): Uint8Array {
  const idBytes = idOf(id);
  const size = payload.reduce((sum, part) => sum + part.byteLength, 0);
  return concat(idBytes, sizeOf(size), ...payload);
}

/** An element whose size is unknown, as a live recording writes its segment. */
export function unsized(id: number, ...payload: Uint8Array[]): Uint8Array {
  return concat(
    idOf(id),
    Uint8Array.from([1, 255, 255, 255, 255, 255, 255, 255]),
    ...payload,
  );
}

function idOf(id: number): Uint8Array {
  const bytes: number[] = [];
  for (let rest = id; rest > 0; rest = Math.floor(rest / 256)) {
    bytes.unshift(rest % 256);
  }
  return Uint8Array.from(bytes);
}

function sizeOf(size: number): Uint8Array {
  const bytes = new Uint8Array(8);
  bytes[0] = 1;
  new DataView(bytes.buffer).setUint32(4, size);
  return bytes;
}

function concat(...parts: Uint8Array[]): Uint8Array {
  return Uint8Array.from(parts.flatMap((part) => Array.from(part)));
}

function uint(value: number): Uint8Array {
  const bytes = new Uint8Array(4);
  new DataView(bytes.buffer).setUint32(0, value);
  return bytes;
}

function float64(value: number): Uint8Array {
  const bytes = new Uint8Array(8);
  new DataView(bytes.buffer).setFloat64(0, value);
  return bytes;
}

function float32(value: number): Uint8Array {
  const bytes = new Uint8Array(4);
  new DataView(bytes.buffer).setFloat32(0, value);
  return bytes;
}

export interface WebmOptions {
  durationSeconds?: number;
  width?: number;
  height?: number;
  /** Leave the length out, as a browser's recorder does. */
  noDuration?: boolean;
  /** The segment's size unknown, as a live recording writes it. */
  unsizedSegment?: boolean;
  /** The duration as a 32-bit float. */
  float32Duration?: boolean;
  /** The timecode scale in nanoseconds; 1 ms when absent. */
  timecodeScale?: number;
}

/** A minimal WebM: EBML header, segment info, one video track, a cluster. */
export function webm(options: WebmOptions = {}): Uint8Array {
  const scale = options.timecodeScale;
  const ticks = ((options.durationSeconds ?? 30) * 1e9) / (scale ?? 1e6);
  const info = element(
    0x1549a966,
    ...(scale === undefined ? [] : [element(0x2ad7b1, uint(scale))]),
    ...(options.noDuration
      ? []
      : [
          element(
            0x4489,
            options.float32Duration ? float32(ticks) : float64(ticks),
          ),
        ]),
  );
  const tracks = element(
    0x1654ae6b,
    element(
      0xae,
      element(0x83, Uint8Array.from([1])),
      element(
        0xe0,
        element(0xb0, uint(options.width ?? 1280)),
        element(0xba, uint(options.height ?? 720)),
      ),
    ),
  );
  const cluster = element(0x1f43b675, new Uint8Array(16));
  const header = element(
    0x1a45dfa3,
    element(0x4282, new TextEncoder().encode("webm")),
  );
  const segment = options.unsizedSegment
    ? unsized(0x18538067, info, tracks, cluster)
    : element(0x18538067, info, tracks, cluster);
  return concat(header, segment);
}
