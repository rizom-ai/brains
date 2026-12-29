import { describe, expect, it } from "bun:test";
import {
  SOCIAL_LINK_PLATFORM_LABELS,
  contactEmailOf,
  socialLinkPlatformSchema,
  socialLinkSchema,
} from "../src";

describe("socialLinkPlatformSchema", () => {
  it("accepts a podcast next to the other platforms", () => {
    expect(
      socialLinkSchema.parse({
        platform: "podcast",
        url: "https://podcasts.apple.com/tw/podcast/id1674146827",
      }),
    ).toEqual({
      platform: "podcast",
      url: "https://podcasts.apple.com/tw/podcast/id1674146827",
    });
  });

  it("rejects a platform it does not know", () => {
    expect(socialLinkPlatformSchema.safeParse("myspace").success).toBeFalse();
  });

  it("names every platform", () => {
    expect(Object.keys(SOCIAL_LINK_PLATFORM_LABELS).sort()).toEqual(
      [...socialLinkPlatformSchema.options].sort(),
    );
    expect(SOCIAL_LINK_PLATFORM_LABELS.podcast).toBe("Podcast");
  });
});

describe("a profile's contact address", () => {
  it("is its email, or else the email among its links", () => {
    expect(contactEmailOf({ email: "hi@example.com" })).toBe("hi@example.com");
    expect(
      contactEmailOf({
        socialLinks: [
          { platform: "linkedin", url: "https://linkedin.com/company/x" },
          { platform: "email", url: "mailto:hello@example.com" },
        ],
      }),
    ).toBe("hello@example.com");
    expect(
      contactEmailOf({
        email: "hi@example.com",
        socialLinks: [{ platform: "email", url: "mailto:hello@example.com" }],
      }),
    ).toBe("hi@example.com");
  });

  it("is a bare address, without a query or anything that is not one", () => {
    expect(
      contactEmailOf({
        socialLinks: [
          { platform: "email", url: "mailto:hello@example.com?subject=Hi" },
        ],
      }),
    ).toBe("hello@example.com");
    expect(contactEmailOf({ email: "not an address" })).toBeUndefined();
    expect(
      contactEmailOf({
        email: "not an address",
        socialLinks: [{ platform: "email", url: "hello@example.com" }],
      }),
    ).toBe("hello@example.com");
    expect(contactEmailOf({})).toBeUndefined();
  });
});
