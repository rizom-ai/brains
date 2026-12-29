import { describe, expect, it } from "bun:test";
import { describeVideo, VIDEO_MEDIA_TYPES } from "../src/formats";
import { mp4 } from "./mp4-fixture";
import { webm } from "./webm-fixture";

/** A QuickTime movie: the MP4 layout under the `qt  ` brand. */
function mov(durationSeconds = 12): Uint8Array {
  const bytes = mp4({ durationSeconds, width: 1920, height: 1080 });
  bytes.set(new TextEncoder().encode("qt  "), 8);
  return bytes;
}

describe("what kind of video the bytes hold", () => {
  it("keeps MP4, QuickTime and WebM", () => {
    expect(VIDEO_MEDIA_TYPES).toEqual([
      "video/mp4",
      "video/quicktime",
      "video/webm",
    ]);
  });

  it("reads an MP4", () => {
    expect(describeVideo(mp4({ durationSeconds: 42.5 }))).toEqual({
      mimeType: "video/mp4",
      durationSeconds: 42.5,
      width: 1280,
      height: 720,
    });
  });

  it("reads a QuickTime movie by its brand", () => {
    expect(describeVideo(mov())).toEqual({
      mimeType: "video/quicktime",
      durationSeconds: 12,
      width: 1920,
      height: 1080,
    });
  });

  it("reads an old QuickTime movie that opens with its movie box", () => {
    const moov = mp4({ durationSeconds: 8 }).subarray(32);
    expect(describeVideo(moov)).toMatchObject({
      mimeType: "video/quicktime",
      durationSeconds: 8,
    });
  });

  it("reads a WebM's length and frame size", () => {
    expect(
      describeVideo(webm({ durationSeconds: 61.5, width: 1080, height: 1920 })),
    ).toEqual({
      mimeType: "video/webm",
      durationSeconds: 61.5,
      width: 1080,
      height: 1920,
    });
  });

  it("reads a WebM with an unsized segment, a 32-bit length and its own timecode scale", () => {
    expect(
      describeVideo(
        webm({
          durationSeconds: 20,
          unsizedSegment: true,
          float32Duration: true,
          timecodeScale: 1e9,
        }),
      ),
    ).toMatchObject({ mimeType: "video/webm", durationSeconds: 20 });
  });

  it("refuses a WebM that records no length", () => {
    expect(() => describeVideo(webm({ noDuration: true }))).toThrow(
      "The video's length could not be read",
    );
  });

  it("refuses anything else, naming what it keeps", () => {
    expect(() => describeVideo(new TextEncoder().encode("%PDF-1.7"))).toThrow(
      "Only MP4, MOV and WebM videos can be kept",
    );
  });
});
