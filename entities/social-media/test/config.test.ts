import { describe, it, expect } from "bun:test";
import {
  socialMediaConfigSchema,
  linkedinConfigSchema,
  blueskyConfigSchema,
} from "../src/config";

describe("Social Media Config", () => {
  describe("socialMediaConfigSchema", () => {
    it("should apply defaults for empty config", () => {
      const result = socialMediaConfigSchema.parse({});
      expect(result.publishInterval).toBe(3600000);
      expect(result.enabled).toBe(true);
      expect(result.maxRetries).toBe(3);
      expect(result.defaultPrompt).toBeDefined();
      expect(result.platforms).toEqual({});
    });

    it("should accept complete config", () => {
      const config = {
        platforms: {
          linkedin: {
            accessToken: "token123",
            refreshToken: "refresh456",
            apiVersion: "202604",
          },
          bluesky: { identifier: "ada.bsky.social", appPassword: "app" },
        },
        publishInterval: 1800000,
        enabled: false,
        defaultPrompt: "Custom prompt",
        maxRetries: 5,
      };
      const result = socialMediaConfigSchema.parse(config);
      expect(result.platforms.linkedin?.accessToken).toBe("token123");
      expect(result.platforms.linkedin?.apiVersion).toBe("202604");
      expect(result.platforms.bluesky).toEqual({
        identifier: "ada.bsky.social",
        appPassword: "app",
        pdsEndpoint: "https://bsky.social",
      });
      expect(result.publishInterval).toBe(1800000);
      expect(result.enabled).toBe(false);
      expect(result.maxRetries).toBe(5);
    });

    it("should allow config without any platform", () => {
      const result = socialMediaConfigSchema.parse({ enabled: true });
      expect(result.platforms.linkedin).toBeUndefined();
      expect(result.platforms.bluesky).toBeUndefined();
      expect(result.enabled).toBe(true);
    });

    it("refuses the old top-level linkedin section and unknown platforms", () => {
      expect(() =>
        socialMediaConfigSchema.parse({ linkedin: { accessToken: "t" } }),
      ).toThrow();
      expect(() =>
        socialMediaConfigSchema.parse({ platforms: { x: {} } }),
      ).toThrow();
    });
  });

  describe("linkedinConfigSchema", () => {
    it("should accept empty config", () => {
      const result = linkedinConfigSchema.parse({});
      expect(result.accessToken).toBeUndefined();
      expect(result.refreshToken).toBeUndefined();
    });

    it("should accept partial credentials", () => {
      const result = linkedinConfigSchema.parse({
        accessToken: "token123",
      });
      expect(result.accessToken).toBe("token123");
      expect(result.refreshToken).toBeUndefined();
    });

    it("should require LinkedIn API versions in YYYYMM format", () => {
      expect(
        linkedinConfigSchema.parse({ apiVersion: "202604" }).apiVersion,
      ).toBe("202604");
      expect(() =>
        linkedinConfigSchema.parse({ apiVersion: "2026-04" }),
      ).toThrow();
    });
  });

  describe("blueskyConfigSchema", () => {
    it("needs the account and its app password", () => {
      expect(() => blueskyConfigSchema.parse({})).toThrow();
      expect(() =>
        blueskyConfigSchema.parse({ identifier: "ada.bsky.social" }),
      ).toThrow();
    });
  });
});
