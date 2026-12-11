import { describe, expect, it } from "bun:test";
import { videoRefusal } from "../src/create-routes";

describe("what video is kept", () => {
  it("keeps up to 50 MB, and names the limit above it", () => {
    expect(videoRefusal(50 * 1024 * 1024, 30)).toBeUndefined();
    expect(videoRefusal(50 * 1024 * 1024 + 1, 30)).toBe(
      "A video can be at most 50 MB; this one is 50.0 MB",
    );
  });

  it("keeps 3 seconds to 10 minutes", () => {
    expect(videoRefusal(1000, 3)).toBeUndefined();
    expect(videoRefusal(1000, 600)).toBeUndefined();
    expect(videoRefusal(1000, 2.9)).toContain("3 seconds to 10 minutes");
  });
});
