import { describe, expect, it } from "bun:test";
import {
  publishRefusalReason,
  type PublishMediaData,
  type PublishVideoData,
} from "@brains/contracts";
import { createSilentLogger } from "@brains/test-utils";
import { platformPublisher, type PlatformsConfig } from "../../src/platforms";

/** A brain with both platforms, whose providers nobody reaches. */
const both: PlatformsConfig = {
  linkedin: { accessToken: "token" },
  bluesky: {
    identifier: "ada.example",
    appPassword: "app",
    pdsEndpoint: "https://pds.example",
  },
};

const unasked = {
  messaging: {
    request: async (): Promise<never> => {
      throw new Error("Nothing is asked for here");
    },
  },
};

const video = (fields: Partial<PublishVideoData>): PublishVideoData => ({
  type: "video",
  mimeType: "video/mp4",
  filename: "launch.mp4",
  sizeBytes: 1_000,
  open: async (): Promise<never> => {
    throw new Error("Nothing is uploaded here");
  },
  ...fields,
});

const document: PublishMediaData = {
  type: "document",
  data: Buffer.from("%PDF"),
  mimeType: "application/pdf",
  filename: "deck.pdf",
};

describe("a post the brain itself refuses", () => {
  const refusal = async (
    platform: string,
    content: string,
    configs: PlatformsConfig = both,
    ...media: [
      image?: { data: Buffer; mimeType: string },
      documents?: PublishMediaData[],
      video?: PublishVideoData,
    ]
  ): Promise<string | undefined> =>
    platformPublisher(configs, createSilentLogger(), unasked)
      .publish(content, { platform }, ...media)
      .then(() => "published", publishRefusalReason);

  it("says that its platform is not one, or not configured", async () => {
    expect(await refusal("myspace", "Hi")).toBe(
      "Social post names no known platform: myspace",
    );
    expect(await refusal("linkedin", "Hi", {})).toBe(
      "LinkedIn is not configured: add social-media.platforms.linkedin to brain.yaml",
    );
  });

  it("says what Bluesky does not take", async () => {
    expect(await refusal("bluesky", "x".repeat(420))).toBe(
      "Bluesky posts are at most 300 characters; this one has 420",
    );
    expect(
      await refusal("bluesky", "A deck", both, undefined, [document]),
    ).toBe("Bluesky posts can't carry documents");
    expect(
      await refusal("bluesky", "A picture", both, {
        data: Buffer.alloc(1_000_001),
        mimeType: "image/png",
      }),
    ).toBe("Bluesky images are at most 1 MB");
    expect(
      await refusal(
        "bluesky",
        "A film",
        both,
        undefined,
        undefined,
        video({ durationSeconds: 700 }),
      ),
    ).toBe(
      "Bluesky videos are at most 10 minutes long; this one is 700 seconds",
    );
  });

  it("says what LinkedIn does not take", async () => {
    expect(
      await refusal(
        "linkedin",
        "A film",
        both,
        undefined,
        undefined,
        video({ mimeType: "video/webm" }),
      ),
    ).toBe("LinkedIn takes MP4 videos only; this one is video/webm");
  });
});
