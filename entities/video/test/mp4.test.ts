import { describe, expect, it } from "bun:test";
import { describeMp4, isMp4 } from "../src/mp4";
import { box, mp4 } from "./mp4-fixture";

describe("reading an MP4", () => {
  it("knows an MP4 by its ftyp box, whatever it is called", () => {
    expect(isMp4(mp4())).toBe(true);
    expect(isMp4(new TextEncoder().encode("%PDF-1.7 not a video"))).toBe(false);
    expect(isMp4(box("moov"))).toBe(false);
  });

  it("reads its length and frame size", () => {
    expect(
      describeMp4(mp4({ durationSeconds: 42.5, width: 1920, height: 1080 })),
    ).toEqual({ durationSeconds: 42.5, width: 1920, height: 1080 });
  });

  it("reads a movie box written after the media, and a 64-bit header", () => {
    expect(
      describeMp4(mp4({ moovLast: true, version1: true, durationSeconds: 90 })),
    ).toEqual({ durationSeconds: 90, width: 1280, height: 720 });
  });

  it("refuses a file that is not an MP4", () => {
    expect(() => describeMp4(new TextEncoder().encode("hello"))).toThrow(
      "Only MP4 videos can be kept",
    );
  });

  it("refuses an MP4 without a movie header", () => {
    const headless = mp4().subarray(0, 32);
    expect(() => describeMp4(headless)).toThrow(
      "The video's length could not be read",
    );
  });
});
