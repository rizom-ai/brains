import { describeIsoMedia, isMp4 } from "./mp4";
import { describeWebm, isWebm } from "./webm";

/** The formats a video is kept in: MP4, QuickTime and WebM. */
export const VIDEO_MEDIA_TYPES = [
  "video/mp4",
  "video/quicktime",
  "video/webm",
] as const;

export type VideoMediaType = (typeof VIDEO_MEDIA_TYPES)[number];

/** What a video's bytes say about it: its format, length and frame size. */
export interface VideoDescription {
  readonly mimeType: VideoMediaType;
  readonly durationSeconds: number;
  readonly width: number;
  readonly height: number;
}

const decoder = new TextDecoder("latin1");

// The atoms an old QuickTime movie can open with, before brands existed.
const QUICKTIME_LEADING_ATOMS = new Set([
  "moov",
  "mdat",
  "wide",
  "free",
  "skip",
]);

/** The ISO media format the bytes are in, by their brand or leading atom. */
function isoMediaType(bytes: Uint8Array): VideoMediaType | undefined {
  if (bytes.byteLength < 12) return undefined;
  if (isMp4(bytes)) {
    return decoder.decode(bytes.subarray(8, 12)) === "qt  "
      ? "video/quicktime"
      : "video/mp4";
  }
  return QUICKTIME_LEADING_ATOMS.has(decoder.decode(bytes.subarray(4, 8)))
    ? "video/quicktime"
    : undefined;
}

/**
 * What a video is, read from its bytes whatever it was called: an MP4 or
 * QuickTime movie by its boxes, a WebM by its elements. Throws when the
 * bytes are none of these, or record no length.
 */
export function describeVideo(bytes: Uint8Array): VideoDescription {
  if (isWebm(bytes)) {
    return { mimeType: "video/webm", ...describeWebm(bytes) };
  }
  const mimeType = isoMediaType(bytes);
  if (!mimeType) throw new Error("Only MP4, MOV and WebM videos can be kept");
  return { mimeType, ...describeIsoMedia(bytes) };
}

/** True when the bytes are a video in a kept format. */
export function isVideo(bytes: Uint8Array): boolean {
  return isWebm(bytes) || isoMediaType(bytes) !== undefined;
}
