/** An MP4 box: its size, its four-letter type, then its payload. */
export function box(type: string, ...payload: Uint8Array[]): Uint8Array {
  const size = 8 + payload.reduce((sum, part) => sum + part.byteLength, 0);
  const bytes = new Uint8Array(size);
  new DataView(bytes.buffer).setUint32(0, size);
  bytes.set(new TextEncoder().encode(type), 4);
  payload.reduce((offset, part) => {
    bytes.set(part, offset);
    return offset + part.byteLength;
  }, 8);
  return bytes;
}

function words(values: readonly number[]): Uint8Array {
  const bytes = new Uint8Array(values.length * 4);
  const view = new DataView(bytes.buffer);
  values.forEach((value, index) => view.setUint32(index * 4, value));
  return bytes;
}

export interface Mp4Options {
  /** Seconds, as the movie header records them. */
  durationSeconds?: number;
  width?: number;
  height?: number;
  /** A 64-bit movie header, as long recordings write. */
  version1?: boolean;
  /** The movie box after the media, as a camera writes it. */
  moovLast?: boolean;
  /** Media bytes; a few by default. */
  mediaBytes?: number;
}

/** A minimal MP4: ftyp, a movie header, one video track, and media. */
export function mp4(options: Mp4Options = {}): Uint8Array {
  const timescale = 1000;
  const duration = Math.round((options.durationSeconds ?? 30) * timescale);
  const mvhd = options.version1
    ? box(
        "mvhd",
        words([1 << 24, 0, 0, 0, 0, timescale, 0, duration]),
        new Uint8Array(80),
      )
    : box("mvhd", words([0, 0, 0, timescale, duration]), new Uint8Array(80));
  // tkhd v0: flags, created, modified, track, reserved, duration, reserved
  // x2, layer/group, volume/reserved, matrix x9, then width and height.
  const tkhd = box(
    "tkhd",
    words([3, 0, 0, 1, 0, duration, 0, 0, 0, 0]),
    new Uint8Array(36),
    words([(options.width ?? 1280) * 65536, (options.height ?? 720) * 65536]),
  );
  const ftyp = box(
    "ftyp",
    new TextEncoder().encode("isom"),
    words([512]),
    new TextEncoder().encode("isomiso2avc1mp41"),
  );
  const moov = box("moov", mvhd, box("trak", tkhd, box("mdia")));
  const mdat = box("mdat", new Uint8Array(options.mediaBytes ?? 16));
  const parts = options.moovLast ? [ftyp, mdat, moov] : [ftyp, moov, mdat];
  return Uint8Array.from(parts.flatMap((part) => Array.from(part)));
}
