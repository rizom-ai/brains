import { describe, expect, it } from "bun:test";
import type { PublishProvider } from "@brains/contracts";
import { createSilentLogger } from "@brains/test-utils";
import {
  allSocialPlatforms,
  configuredPlatforms,
  defaultPlatform,
  platformPublisher,
  platformSchema,
  type PlatformsConfig,
} from "../src/platforms";

const runtime = {
  messaging: {
    request: async (): Promise<never> => {
      throw new Error("no messaging in this test");
    },
  },
};

describe("the platform registry", () => {
  it("names each registered platform as a valid post platform", () => {
    expect(allSocialPlatforms.map((p) => p.id)).toEqual([
      "linkedin",
      "bluesky",
    ]);
    expect(platformSchema.parse("bluesky")).toBe("bluesky");
    expect(platformSchema.safeParse("x").success).toBe(false);
    expect(defaultPlatform).toBe("linkedin");
  });

  it("gives each platform its own template and limits", () => {
    expect(
      allSocialPlatforms.map((p) => [
        p.id,
        p.template.name,
        p.limits.maxLength,
      ]),
    ).toEqual([
      ["linkedin", "social-media:linkedin", 3000],
      ["bluesky", "social-media:bluesky", 300],
    ]);
  });

  it("counts only the platforms with a section as configured", () => {
    expect(configuredPlatforms({}).map((p) => p.id)).toEqual([]);
    expect(
      configuredPlatforms({
        bluesky: {
          identifier: "ada.bsky.social",
          appPassword: "app",
          pdsEndpoint: "https://bsky.social",
        },
      }).map((p) => p.id),
    ).toEqual(["bluesky"]);
  });
});

describe("the platform publisher", () => {
  const configs: PlatformsConfig = { linkedin: { accessToken: "token" } };

  it("refuses a post for a platform with no section, saying where to add it", async () => {
    const publisher = platformPublisher(
      configs,
      createSilentLogger("platforms"),
      runtime,
    );
    expect(publisher.name).toBe("social-media");
    await expect(
      publisher.publish("Hello", { platform: "bluesky" }),
    ).rejects.toThrow(
      "Bluesky is not configured: add social-media.platforms.bluesky to brain.yaml",
    );
  });

  it("refuses a post that names no known platform", async () => {
    const publisher = platformPublisher(
      configs,
      createSilentLogger("platforms"),
      runtime,
    );
    await expect(publisher.publish("Hello", { platform: "x" })).rejects.toThrow(
      "Social post names no known platform: x",
    );
  });

  it("passes a post, with its media, to its platform's provider", async () => {
    const seen: unknown[][] = [];
    const fake: PublishProvider = {
      name: "fake",
      publish: async (...args) => {
        seen.push(args);
        return { id: "posted" };
      },
    };
    const platforms = allSocialPlatforms.map((platform) => ({
      ...platform,
      provider: (): PublishProvider => fake,
    }));
    const publisher = platformPublisher(
      configs,
      createSilentLogger("platforms"),
      runtime,
      platforms,
    );
    const image = { data: new Uint8Array([1]), mimeType: "image/png" };
    expect(
      await publisher.publish("Hello", { platform: "linkedin" }, image),
    ).toEqual({ id: "posted" });
    expect(seen).toEqual([["Hello", { platform: "linkedin" }, image]]);
  });
});

describe("a published post's address", () => {
  it("is the platform's own page for the post", () => {
    const [linkedin, bluesky] = allSocialPlatforms;
    expect(linkedin?.postUrl("urn:li:share:1")).toBe(
      "https://www.linkedin.com/feed/update/urn:li:share:1",
    );
    expect(bluesky?.postUrl("at://did:plc:abc/app.bsky.feed.post/3kpost")).toBe(
      "https://bsky.app/profile/did:plc:abc/post/3kpost",
    );
  });
});
