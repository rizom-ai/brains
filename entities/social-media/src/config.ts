import { z } from "@brains/utils/zod";
import { platformsConfigSchema } from "./platforms";

/**
 * Social media plugin configuration schema
 */
type SocialMediaConfigSchema = z.ZodObject<
  {
    platforms: z.ZodDefault<typeof platformsConfigSchema>;
    publishInterval: z.ZodDefault<z.ZodNumber>;
    enabled: z.ZodDefault<z.ZodBoolean>;
    defaultPrompt: z.ZodDefault<z.ZodString>;
    maxRetries: z.ZodDefault<z.ZodNumber>;
    autoGenerateOnBlogPublish: z.ZodDefault<z.ZodBoolean>;
  },
  z.core.$strict
>;

export const socialMediaConfigSchema: SocialMediaConfigSchema = z.strictObject({
  /** The platforms posts publish to, a section each (linkedin, bluesky). */
  platforms: platformsConfigSchema.default({}),
  /** Interval between publish checks in milliseconds (default: 1 hour) */
  publishInterval: z.number().default(3600000),
  /** Enable automatic publishing (default: true) */
  enabled: z.boolean().default(true),
  /** Default prompt for generating social posts */
  defaultPrompt: z.string().default("Write a social media post"),
  /** Maximum retry attempts before marking post as failed (default: 3) */
  maxRetries: z.number().default(3),
  /** Auto-generate a social post for the first configured platform when a blog post is published (default: false) */
  autoGenerateOnBlogPublish: z.boolean().default(false),
});

/**
 * Social media plugin configuration type (output, with all defaults applied)
 */
export type SocialMediaConfig = z.output<typeof socialMediaConfigSchema>;

/**
 * Social media plugin configuration input type (allows optional fields with defaults)
 */
export type SocialMediaConfigInput = z.input<typeof socialMediaConfigSchema>;

export {
  linkedinConfigSchema,
  type LinkedinConfig,
  type LinkedinConfigInput,
} from "./platforms/linkedin-config";
export {
  blueskyConfigSchema,
  type BlueskyConfig,
  type BlueskyConfigInput,
} from "./platforms/bluesky-config";
