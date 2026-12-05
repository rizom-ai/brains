import { describe, expect, it } from "bun:test";
import { createDirectorySyncPlugin } from "./directory-sync-plugins";

describe("directory-sync at startup", () => {
  it("declares that it brings the brain's content in, so a failed start writes no defaults", () => {
    expect(createDirectorySyncPlugin().importsStartupContent?.()).toBe(true);
  });
});
