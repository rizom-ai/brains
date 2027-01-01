import type { BaseEntity } from "@brains/sdk/internal/entity-runtime";
import { internalFullScope } from "@brains/sdk/internal/service-runtime";
import {
  ProjectionJsonObjectSchema,
  defineProjectionRule,
  type ProjectionRule,
  type ProjectionWriteIntent,
} from "@brains/sdk/entities";
import {
  formatVoiceGuidance,
  recordFields,
  styleGuideFromRecord,
} from "@brains/contracts";
import { z } from "@brains/utils/zod";
import type { SocialPlatform } from "../platforms";
import { generatedPostSchema } from "../generated-post";
import { SOCIAL_POST_GENERATION_PROJECTION_ID } from "../social-channels";
import {
  platformSchema,
  type SocialPostMetadata,
} from "../schemas/social-post";
import { socialPostDocument, socialPostSlug } from "./social-post-markdown";

const sourcePostSchema = z.object({
  id: z.string(),
  content: z.string(),
  title: z.string(),
  slug: z.string(),
  visibility: z.enum(["public", "shared", "restricted"]),
});

const socialPostProjectionInputSchema = z.object({
  sources: z.array(sourcePostSchema),
  existingSourceIds: z.array(z.string()),
  templatePrompt: z.string(),
  voiceGuidance: z.string(),
  model: z.string(),
  identity: ProjectionJsonObjectSchema,
});

type SocialPostProjectionInput = z.output<
  typeof socialPostProjectionInputSchema
>;

const postMetadataSchema = z.looseObject({
  title: z.string().optional(),
  slug: z.string().optional(),
  status: z.string().optional(),
});

const sourceFieldsSchema = z.looseObject({
  sourceEntityId: z.string().optional(),
});

/**
 * The projection reads posts, social posts and the style guide through
 * reads that do not say their form. Each is a declared type whose ordinary
 * read hands back its body, its fields its metadata: the text is the body
 * whatever it opens with.
 */
const READ_FORM = "body";

/** A queued blog post to share: its title and its text. */
function toSourcePost(
  entity: BaseEntity,
): z.output<typeof sourcePostSchema> | null {
  const metadata = postMetadataSchema.parse(entity.metadata);
  if (metadata.status !== "queued") return null;
  return {
    id: entity.id,
    content: recordFields(entity, READ_FORM).body,
    title: metadata.title ?? entity.id,
    slug: metadata.slug ?? entity.id,
    visibility: entity.visibility,
  };
}

/** The post a social post was written from, as its file or record names it. */
function sourceEntityIdOf(entity: BaseEntity): string | undefined {
  const fields = sourceFieldsSchema.safeParse(
    recordFields(entity, READ_FORM).fields,
  );
  return fields.success ? fields.data.sourceEntityId : undefined;
}

async function selectSocialPostInput(
  context: Parameters<ProjectionRule["selectInput"]>[1],
  platform: SocialPlatform,
  templateName: string,
): Promise<SocialPostProjectionInput> {
  const [
    posts,
    existingSocialPosts,
    styleGuideEntity,
    templatePrompt,
    appInfo,
  ] = await Promise.all([
    context.entities.listEntities({ entityType: "post" }),
    context.entities.listEntities({
      entityType: "social-post",
      options: {
        filter: {
          visibilityScope: internalFullScope(
            "a post whose draft was made private has its draft",
          ),
        },
      },
    }),
    context.entities.getEntity({
      entityType: "style-guide",
      id: "style-guide",
    }),
    context.resolvePrompt(templateName, platform.template.basePrompt ?? ""),
    context.appInfo(),
  ]);

  const sources = posts
    .map(toSourcePost)
    .filter((post): post is NonNullable<typeof post> => post !== null)
    .sort((left, right) => left.id.localeCompare(right.id));
  const existingSourceIds = existingSocialPosts
    .flatMap((entity) => {
      const sourceEntityId = sourceEntityIdOf(entity);
      return sourceEntityId ? [sourceEntityId] : [];
    })
    .sort();
  const voiceGuidance = styleGuideEntity
    ? formatVoiceGuidance(styleGuideFromRecord(styleGuideEntity, READ_FORM))
    : "";

  return {
    sources,
    existingSourceIds: [...new Set(existingSourceIds)],
    templatePrompt,
    voiceGuidance,
    model: appInfo.ai.model,
    identity: context.identityInput(),
  };
}

async function deriveSocialPosts(
  input: SocialPostProjectionInput,
  context: Parameters<ProjectionRule["derive"]>[1],
  signal: AbortSignal,
  platform: SocialPlatform,
  templateName: string,
): Promise<readonly ProjectionWriteIntent[]> {
  const existingSourceIds = new Set(input.existingSourceIds);
  const missing = input.sources.filter(
    (source) => !existingSourceIds.has(source.id),
  );
  const intents: ProjectionWriteIntent[] = [];
  const platformId = platformSchema.parse(platform.id);
  // One at a time, in order, so a cancelled wave stops between posts.
  for (const source of missing) {
    if (signal.aborted) throw signal.reason;
    const generated = await context.ai.generate(
      {
        prompt: `Write a ${platform.label} post to share this post:\n\nSource: post/${source.slug}\n\nTitle: ${source.title}\n\n${source.content}`,
        templateName,
        representedIdentity: "anchor",
        ...(input.voiceGuidance && {
          styleGuide: { voice: input.voiceGuidance },
        }),
      },
      generatedPostSchema,
    );
    const metadata: SocialPostMetadata = {
      title: generated.title,
      platform: platformId,
      status: "draft",
      sourceEntityId: source.id,
      sourceEntityType: "post",
      slug: socialPostSlug(platformId, generated.title),
    };
    intents.push({
      operation: "upsert",
      entity: {
        id: `${platformId}-${source.id}`,
        entityType: "social-post",
        content: socialPostDocument({ content: generated.content, metadata }),
        metadata: ProjectionJsonObjectSchema.parse(metadata),
        visibility: source.visibility,
      },
    });
  }
  return intents;
}

/**
 * The rule that writes a draft for one platform for each queued blog post
 * that has none, through that platform's template, named by its
 * registered name.
 */
export function createSocialPostProjectionRule(
  platform: SocialPlatform,
  templateName: string,
): ProjectionRule {
  return defineProjectionRule({
    id: SOCIAL_POST_GENERATION_PROJECTION_ID,
    version: "1",
    sources: [{ kind: "entity", types: ["post"] }],
    targetType: "social-post",
    inputSchema: socialPostProjectionInputSchema,
    selectInput: async (_trigger, context) =>
      selectSocialPostInput(context, platform, templateName),
    derive: (input, context, signal) =>
      deriveSocialPosts(input, context, signal, platform, templateName),
  });
}
