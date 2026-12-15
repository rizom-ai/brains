import {
  defineEntityPackage,
  type EntityPackageDefinition,
} from "@brains/sdk/entities";
import { loggedProvider } from "@brains/sdk/internal/entity-runtime";
import { socialMediaConfigSchema } from "./config";
import { socialPostDataSource } from "./datasources/social-post-datasource";
import { createSocialPostProjectionRule } from "./lib/social-post-projection";
import {
  configuredPlatforms,
  defaultPlatform,
  platformPublisher,
  socialPlatform,
} from "./platforms";
import { socialPost } from "./social-post";

/**
 * The social media posts: one entity, a social post, rendered through the
 * social post data source. Each section under `platforms` (linkedin,
 * bluesky) lets posts for that platform publish through the publish
 * pipeline, one provider passing each post to its platform's; with
 * `autoGenerateOnBlogPublish`, each queued blog post gets a draft for the
 * first configured platform.
 */
export const socialMediaPackage: EntityPackageDefinition<
  readonly [typeof socialPost],
  readonly [],
  typeof socialMediaConfigSchema
> = defineEntityPackage({
  id: "social-media",
  config: socialMediaConfigSchema,
  entities: [socialPost],
  dataSources: [socialPostDataSource(socialPost)],
  configure: ({ config }) => {
    const { platforms } = config;
    const configured = configuredPlatforms(platforms);
    const drafted = configured[0] ?? socialPlatform(defaultPlatform);
    return {
      entities: [
        {
          entity: socialPost,
          ...(configured.length > 0 && {
            publish: {
              provider: loggedProvider("social-media", (logger, runtime) =>
                platformPublisher(platforms, logger, runtime),
              ),
              resultIdField: "platformPostId",
            },
          }),
          ...(config.autoGenerateOnBlogPublish && {
            projectionRules: ({ template }) => [
              createSocialPostProjectionRule(drafted, template(drafted.id)),
            ],
          }),
        },
      ],
    };
  },
});

export default socialMediaPackage;

export { socialPost } from "./social-post";

// Config exports
export {
  socialMediaConfigSchema,
  linkedinConfigSchema,
  blueskyConfigSchema,
  type SocialMediaConfig,
  type SocialMediaConfigInput,
  type LinkedinConfig,
  type LinkedinConfigInput,
  type BlueskyConfig,
  type BlueskyConfigInput,
} from "./config";

// Platform exports
export {
  socialPlatforms,
  allSocialPlatforms,
  platformsConfigSchema,
  defaultPlatform,
  type PlatformId,
  type PlatformsConfig,
  type SocialPlatform,
  type SocialPlatformLimits,
} from "./platforms";

// Schema exports
export {
  socialPostSchema,
  socialPostFrontmatterSchema,
  socialPostMetadataSchema,
  socialPostWithDataSchema,
  enrichedSocialPostSchema,
  platformSchema,
  socialPostStatusSchema,
  sourceEntityTypeSchema,
  socialPostDocumentAttachmentSchema,
  type SocialPost,
  type SocialPostFrontmatter,
  type SocialPostMetadata,
  type SocialPostWithData,
  type EnrichedSocialPost,
  type Platform,
  type SocialPostStatus,
  type SourceEntityType,
  type SocialPostDocumentAttachment,
} from "./schemas/social-post";

export {
  socialPostDocument,
  socialPostMarkdown,
  socialPostWithData,
} from "./lib/social-post-markdown";

export {
  buildSocialPostAtprotoRecord,
  socialPostAtproto,
} from "./atproto-projection";

export { socialPostDataSource } from "./datasources/social-post-datasource";

export {
  socialPostGeneration,
  generationJobSchema,
  socialMediaGenerationResultSchema,
  type GenerationJobData,
  type GenerationResult,
} from "./generation";

// Provider exports (uses PublishProvider from @brains/contracts)
export {
  LinkedInClient,
  createLinkedInProvider,
  type LinkedInClientDeps,
} from "./lib/linkedin-client";
export {
  BlueskyClient,
  createBlueskyProvider,
  type BlueskyClientDeps,
} from "./lib/bluesky-client";

// Template exports
export {
  linkedinTemplate,
  linkedinPostSchema,
  type LinkedInPost,
} from "./templates/linkedin-template";
export {
  blueskyTemplate,
  blueskyPostSchema,
  type BlueskyPost,
} from "./templates/bluesky-template";
export {
  SocialPostListTemplate,
  type SocialPostListProps,
} from "./templates/social-post-list";
export {
  SocialPostDetailTemplate,
  type SocialPostDetailProps,
} from "./templates/social-post-detail";
