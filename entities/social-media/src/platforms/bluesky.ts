import {
  BLUESKY_MAX_LENGTH,
  createBlueskyProvider,
} from "../lib/bluesky-client";
import { blueskyTemplate } from "../templates/bluesky-template";
import { blueskyConfigSchema } from "./bluesky-config";
import type { SocialPlatform } from "./types";

/**
 * Bluesky: posts up to 300 characters with clickable links and a card for
 * the first link, or the post's image, published as the configured account.
 */
export const blueskyPlatform: SocialPlatform<
  "bluesky",
  typeof blueskyConfigSchema
> = {
  id: "bluesky",
  label: "Bluesky",
  config: blueskyConfigSchema,
  limits: { maxLength: BLUESKY_MAX_LENGTH, video: false, links: true },
  template: blueskyTemplate,
  // at://<did>/app.bsky.feed.post/<rkey>: the profile's DID and the post's key
  postUrl: (uri) => {
    const [did = "", , rkey = ""] = uri.replace(/^at:\/\//, "").split("/");
    return `https://bsky.app/profile/${did}/post/${rkey}`;
  },
  provider: (config, logger) =>
    createBlueskyProvider(config, logger.child("BlueskyClient")),
};
