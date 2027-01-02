import {
  beforePublishing,
  publishRefusal,
  type PublishProvider,
} from "@brains/contracts";
import type { PublishProviderRuntime } from "@brains/sdk/internal/entity-runtime";
import type { Logger } from "@brains/utils/logger";
import { z } from "@brains/utils/zod";
import { blueskyPlatform } from "./bluesky";
import { linkedinPlatform } from "./linkedin";
import type { SocialPlatform } from "./types";

/**
 * The platforms social posts publish to, by id. A new platform is one
 * module implementing SocialPlatform, added here and to the config schema
 * below: its id becomes a valid `platform`, its section a valid
 * `social-media.platforms` key, its template a registered one.
 */
export const socialPlatforms: {
  readonly linkedin: typeof linkedinPlatform;
  readonly bluesky: typeof blueskyPlatform;
} = { linkedin: linkedinPlatform, bluesky: blueskyPlatform };

export type PlatformId = keyof typeof socialPlatforms;

/** `social-media.platforms`: a section per platform posts publish to. */
export const platformsConfigSchema: z.ZodObject<
  {
    linkedin: z.ZodOptional<typeof linkedinPlatform.config>;
    bluesky: z.ZodOptional<typeof blueskyPlatform.config>;
  },
  z.core.$strict
> = z.strictObject({
  linkedin: linkedinPlatform.config.optional(),
  bluesky: blueskyPlatform.config.optional(),
});

export type PlatformsConfig = z.output<typeof platformsConfigSchema>;

/** The platform a post goes to: one of the registered ones. */
export const platformSchema: z.ZodEnum<{ [K in PlatformId]: K }> =
  platformsConfigSchema.keyof();

/** Every registered platform, in registry order. */
export const allSocialPlatforms: readonly SocialPlatform[] =
  Object.values(socialPlatforms);

/** The platform a post is written for when none is named: the first registered. */
export const defaultPlatform: PlatformId = linkedinPlatform.id;

/** The registered platform a post names. */
export function socialPlatform(id: PlatformId): SocialPlatform {
  return socialPlatforms[id];
}

/** A platform's section, checked against its own schema; none when absent. */
function sectionOf(
  configs: PlatformsConfig,
  platform: SocialPlatform,
): unknown {
  const section = Object.entries(configs).find(([id]) => id === platform.id);
  return section?.[1] === undefined
    ? undefined
    : platform.config.parse(section[1]);
}

/** The configured platforms, in registry order. */
export function configuredPlatforms(
  configs: PlatformsConfig,
  platforms: readonly SocialPlatform[] = allSocialPlatforms,
): readonly SocialPlatform[] {
  return platforms.filter(
    (platform) => sectionOf(configs, platform) !== undefined,
  );
}

/**
 * One publish provider for social posts: each post goes to the provider
 * of the platform it names, built from that platform's section. A post
 * for a platform with no section is refused with where to add it.
 */
export function platformPublisher(
  configs: PlatformsConfig,
  logger: Logger,
  runtime: PublishProviderRuntime,
  platforms: readonly SocialPlatform[] = allSocialPlatforms,
): PublishProvider {
  const providers = new Map(
    configuredPlatforms(configs, platforms).map((platform) => [
      platform.id,
      platform.provider(sectionOf(configs, platform), logger, runtime),
    ]),
  );
  const providerFor = (metadata: Record<string, unknown>): PublishProvider => {
    const named = platformSchema.safeParse(metadata["platform"]);
    if (!named.success) {
      throw publishRefusal(
        `Social post names no known platform: ${String(metadata["platform"])}`,
      );
    }
    const provider = providers.get(named.data);
    if (!provider) {
      throw publishRefusal(
        `${socialPlatform(named.data).label} is not configured: add social-media.platforms.${named.data} to brain.yaml`,
      );
    }
    return provider;
  };
  return {
    name: "social-media",
    publish: async (
      content,
      metadata,
      ...rest
    ): ReturnType<PublishProvider["publish"]> => {
      const provider = await beforePublishing(() => providerFor(metadata));
      return provider.publish(content, metadata, ...rest);
    },
    findPublished: async (attempt, metadata) =>
      (await providerFor(metadata).findPublished?.(attempt, metadata)) ?? {
        outcome: "unknown",
      },
  };
}

export type { SocialPlatform, SocialPlatformLimits } from "./types";
