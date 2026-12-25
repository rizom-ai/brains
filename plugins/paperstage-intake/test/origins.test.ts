import { describe, expect, it } from "bun:test";
import { ownOrigins } from "../src/origins";

describe("the brain's own addresses", () => {
  it("are its domain, the www one beside it and the preview", () => {
    expect(
      ownOrigins({
        siteUrl: "https://paperstage.test",
        previewUrl: "https://preview.paperstage.test",
        localSiteUrl: "http://localhost:8080",
        preferLocalUrls: false,
      }),
    ).toEqual([
      "https://paperstage.test",
      "https://www.paperstage.test",
      "https://preview.paperstage.test",
    ]);
  });

  it("are the local ones while it runs on this machine", () => {
    expect(
      ownOrigins({
        siteUrl: undefined,
        previewUrl: undefined,
        localSiteUrl: "http://localhost:8080",
        preferLocalUrls: true,
      }),
    ).toEqual(["http://localhost:8080", "http://preview.localhost:8080"]);
  });

  it("are none when nothing says where it is", () => {
    expect(
      ownOrigins({
        siteUrl: undefined,
        previewUrl: undefined,
        localSiteUrl: undefined,
        preferLocalUrls: false,
      }),
    ).toEqual([]);
  });
});
