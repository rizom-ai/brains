/** What a video's bytes say about it. */
export interface Mp4Description {
  readonly durationSeconds: number;
  readonly width: number;
  readonly height: number;
}

interface Box {
  readonly type: string;
  /** Where the payload starts and ends, within the file. */
  readonly start: number;
  readonly end: number;
}

const decoder = new TextDecoder("latin1");

/** True when the bytes open with an MP4's `ftyp` box. */
export function isMp4(bytes: Uint8Array): boolean {
  return (
    bytes.byteLength >= 12 && decoder.decode(bytes.subarray(4, 8)) === "ftyp"
  );
}

/**
 * The length and frame size an MP4 records: the movie header's duration,
 * and the frame size of its first track that has one. Throws when the bytes
 * are not an MP4 or record no length.
 */
export function describeMp4(bytes: Uint8Array): Mp4Description {
  if (!isMp4(bytes)) throw new Error("Only MP4 videos can be kept");
  return describeIsoMedia(bytes);
}

/**
 * The length and frame size an ISO media file records, MP4 or QuickTime,
 * branded or not. Throws when it records no length.
 */
export function describeIsoMedia(bytes: Uint8Array): Mp4Description {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const moov = boxesIn(view, 0, bytes.byteLength).find(
    (found) => found.type === "moov",
  );
  const children = moov ? boxesIn(view, moov.start, moov.end) : [];
  const mvhd = children.find((found) => found.type === "mvhd");
  const durationSeconds = mvhd && movieDuration(view, mvhd);
  if (durationSeconds === undefined) {
    throw new Error("The video's length could not be read");
  }
  const frame = children
    .filter((found) => found.type === "trak")
    .map((trak) =>
      boxesIn(view, trak.start, trak.end).find(
        (found) => found.type === "tkhd",
      ),
    )
    .map((tkhd) => tkhd && trackFrame(view, tkhd))
    .find((size) => size !== undefined && size.width > 0 && size.height > 0);
  return {
    durationSeconds,
    width: frame?.width ?? 0,
    height: frame?.height ?? 0,
  };
}

/**
 * The boxes laid end to end between `start` and `end`. A box whose size runs
 * past the end, or is too small to be one, ends the list: what follows is
 * not readable as boxes.
 */
function boxesIn(view: DataView, start: number, end: number): Box[] {
  if (start + 8 > end) return [];
  const size32 = view.getUint32(start);
  const type = decoder.decode(
    new Uint8Array(view.buffer, view.byteOffset + start + 4, 4),
  );
  const large = size32 === 1;
  if (large && start + 16 > end) return [];
  const size = large
    ? Number(view.getBigUint64(start + 8))
    : size32 === 0
      ? end - start
      : size32;
  const header = large ? 16 : 8;
  if (size < header || start + size > end) return [];
  return [
    { type, start: start + header, end: start + size },
    ...boxesIn(view, start + size, end),
  ];
}

/** The movie header's duration in seconds, read by its version. */
function movieDuration(view: DataView, mvhd: Box): number | undefined {
  const version = mvhd.end > mvhd.start ? view.getUint8(mvhd.start) : -1;
  // After version and flags: created and modified, then timescale and
  // duration, each 32 bits in version 0 and the times 64 bits in version 1.
  const layout =
    version === 0
      ? { timescale: 12, duration: 16, durationBytes: 4 }
      : version === 1
        ? { timescale: 20, duration: 24, durationBytes: 8 }
        : undefined;
  if (
    !layout ||
    mvhd.start + layout.duration + layout.durationBytes > mvhd.end
  ) {
    return undefined;
  }
  const timescale = view.getUint32(mvhd.start + layout.timescale);
  const duration =
    layout.durationBytes === 8
      ? Number(view.getBigUint64(mvhd.start + layout.duration))
      : view.getUint32(mvhd.start + layout.duration);
  return timescale > 0 ? duration / timescale : undefined;
}

/** A track header's frame size: its last two words, 16.16 fixed point. */
function trackFrame(
  view: DataView,
  tkhd: Box,
): { width: number; height: number } | undefined {
  if (tkhd.end - tkhd.start < 84) return undefined;
  return {
    width: Math.round(view.getUint32(tkhd.end - 8) / 65536),
    height: Math.round(view.getUint32(tkhd.end - 4) / 65536),
  };
}
