import { createLinkedInProvider } from "../lib/linkedin-client";
import { linkedInConnectionToken } from "../lib/linkedin-token";
import { linkedinTemplate } from "../templates/linkedin-template";
import { linkedinConfigSchema } from "./linkedin-config";
import type { SocialPlatform } from "./types";

/**
 * LinkedIn: posts up to 3,000 characters, with an image, documents or a
 * video, published with a configured access token or, without one, the
 * Anchor's publishing connection read at each publish.
 */
export const linkedinPlatform: SocialPlatform<
  "linkedin",
  typeof linkedinConfigSchema
> = {
  id: "linkedin",
  label: "LinkedIn",
  config: linkedinConfigSchema,
  limits: { maxLength: 3000, video: true, links: true },
  template: linkedinTemplate,
  postUrl: (id) => `https://www.linkedin.com/feed/update/${id}`,
  provider: (config, logger, { messaging }) =>
    createLinkedInProvider(
      config,
      logger.child("LinkedInClient"),
      config.accessToken ? {} : { token: linkedInConnectionToken(messaging) },
    ),
};
