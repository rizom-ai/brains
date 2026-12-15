import type { PublishProvider } from "@brains/contracts";
import type { PublishProviderRuntime } from "@brains/sdk/internal/entity-runtime";
import type { createTemplate } from "@brains/sdk/internal/presentation";
import type { Logger } from "@brains/utils/logger";
import type { z } from "@brains/utils/zod";

/** What a platform template writes: a title for the file, and the post. */
export interface GeneratedSocialPost {
  title: string;
  content: string;
}

/** What a platform's posts can hold. */
export interface SocialPlatformLimits {
  /** The longest post the platform takes, as it counts characters. */
  maxLength: number;
  /** Whether a post can go out with a video. */
  video: boolean;
  /** Whether links in a post are clickable. */
  links: boolean;
}

/**
 * A platform social posts publish to: its id (a post's `platform`), its
 * section under `social-media.platforms` in brain.yaml, what its posts can
 * hold, the template the AI writes them with, and the provider that
 * publishes them once the section is configured.
 */
export interface SocialPlatform<
  TId extends string = string,
  TConfig extends z.ZodType = z.ZodType,
> {
  readonly id: TId;
  /** How people name it: "LinkedIn", "Bluesky". */
  readonly label: string;
  readonly config: TConfig;
  readonly limits: SocialPlatformLimits;
  readonly template: ReturnType<typeof createTemplate<GeneratedSocialPost>>;
  /** The platform's page for a post it published, from the post's id. */
  postUrl(platformPostId: string): string;
  provider(
    config: z.output<TConfig>,
    logger: Logger,
    runtime: PublishProviderRuntime,
  ): PublishProvider;
}
