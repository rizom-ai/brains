import { describe, expect, it } from "bun:test";
import { createMockEntityService } from "@brains/entity-service/test";
import type {
  BaseEntity,
  ContentGenerationConfig,
  ProjectionInputContext,
} from "@brains/plugins";
import {
  defineEntity,
  defineEntityPackage,
  instantiatePluginPackageDefinition,
} from "@brains/plugins";
import { createPluginHarness } from "@brains/plugins/test";
import {
  BODY_OPENING_BLOCK_CASES,
  createMockProgressReporter,
  createSilentLogger,
} from "@brains/test-utils";
import { generateMarkdown } from "@brains/utils/markdown-frontmatter";
import { z } from "@brains/utils/zod";
import { buildSocialPostAtprotoRecord } from "../src/atproto-projection";
import { createSocialPostProjectionRule } from "../src/lib/social-post-projection";
import {
  socialPostDocument,
  socialPostWithData,
} from "../src/lib/social-post-markdown";
import { linkedinPlatform } from "../src/platforms/linkedin";
import type { SocialPost } from "../src/schemas/social-post";
import { socialMediaPlugin } from "./social-media-plugin";

/**
 * A social post, and the post it shares, read in the body form: their
 * content is text, whatever it opens with, and their fields are their
 * metadata. Nothing a body opens with is read as a header.
 */

function record(
  entityType: string,
  id: string,
  content: string,
  metadata: Record<string, unknown>,
): BaseEntity {
  return {
    id,
    entityType,
    content,
    metadata,
    contentHash: `${id}-hash`,
    visibility: "public",
    created: "2026-01-01T00:00:00.000Z",
    updated: "2026-01-01T00:00:00.000Z",
  };
}

function socialPost(content: string): SocialPost {
  return {
    id: "linkedin-launch-day",
    entityType: "social-post",
    content,
    contentHash: "linkedin-launch-day-hash",
    visibility: "public",
    created: "2026-01-01T00:00:00.000Z",
    updated: "2026-01-01T00:00:00.000Z",
    metadata: {
      title: "Launch Day",
      platform: "linkedin",
      status: "published",
      slug: "linkedin-launch-day",
      sourceEntityType: "post",
      sourceEntityId: "post-1",
    },
  };
}

/** A post the brain shares, as a declared type reads it: its body. */
const sharedPost = defineEntity({
  type: "post",
  purpose: "A post a social post shares.",
  metadata: z.object({
    title: z.string(),
    slug: z.string(),
    status: z.string(),
  }),
});

const onSlowness = {
  title: "On slowness",
  slug: "on-slowness",
  status: "published",
};

function asPackage(input: unknown): unknown {
  return {
    authority: {
      actor: { kind: "service", serviceId: "social-media" },
      permissionCeiling: "public",
    },
    input,
    byPackage: true,
  };
}

function projectionContext(entities: BaseEntity[]): ProjectionInputContext {
  const service = createMockEntityService({
    entityTypes: ["post", "social-post", "style-guide"],
    getEntityImpl: async ({ entityType, id }) =>
      entities.find(
        (candidate) =>
          candidate.entityType === entityType && candidate.id === id,
      ) ?? null,
    listEntitiesImpl: async ({ entityType }) =>
      entities.filter((candidate) => candidate.entityType === entityType),
  });
  return {
    entities: service,
    resolvePrompt: async () => "resolved LinkedIn prompt",
    appInfo: async () => ({
      model: "test-brain",
      version: "1.0.0",
      uptime: 0,
      entities: entities.length,
      entityCounts: [],
      embeddings: 0,
      backgroundWork: {
        status: "operational",
        reasons: [],
        worker: {
          state: "active",
          activeSessions: 1,
          staleSessions: 0,
          latestHeartbeatAgeMs: 0,
        },
        queue: {
          duePending: 0,
          processing: 0,
          oldestDuePendingAgeMs: null,
          latestClaimAgeMs: null,
          stalled: false,
        },
      },
      ai: { model: "test-model", embeddingModel: "test-embedding" },
      daemons: [],
      endpoints: [],
      interactions: [],
    }),
    identityInput: () => ({ id: "brain" }),
  };
}

describe.each(BODY_OPENING_BLOCK_CASES)(
  "a body that opens with %s",
  (_name, body) => {
    it("is the text a site shows, under the post's own header", () => {
      const post = socialPost(body);
      const shown = socialPostWithData(post);
      expect(shown.body).toBe(body);
      expect(shown.content).toBe(socialPostDocument(post));
      expect(shown.frontmatter).toEqual({
        title: "Launch Day",
        platform: "linkedin",
        status: "published",
        sourceEntityType: "post",
        sourceEntityId: "post-1",
      });
    });

    it("is the text the AT Protocol record carries", async () => {
      const published = await buildSocialPostAtprotoRecord({
        entity: socialPost(body),
        config: { brainDid: "did:plc:brain" },
        dryRun: false,
        storedDocument: async () => "",
        entities: {
          get: async () => null,
          list: async () => [],
          count: async () => 0,
          readBytes: async () => null,
        },
        uploadBlob: async (): Promise<never> => {
          throw new Error("not used");
        },
      });
      expect(published.body).toBe(body);
    });

    it("is the source text the projection shares, and a social post's source stays readable", async () => {
      const rule = createSocialPostProjectionRule(
        linkedinPlatform,
        "social-media:linkedin",
      );
      const selected = await rule.selectInput(
        { waveId: "wave-1", inputs: [] },
        projectionContext([
          record("post", "post-1", body, {
            title: "Queued source",
            slug: "queued-source",
            status: "queued",
          }),
          { ...socialPost(body), id: "linkedin-other" },
        ]),
        new AbortController().signal,
      );
      expect(selected).toMatchObject({
        sources: [{ id: "post-1", content: body }],
        existingSourceIds: ["post-1"],
      });
    });

    it("is the source text a generation from the post is asked to share", async () => {
      const harness = createPluginHarness({
        logger: createSilentLogger("social-media-body-form"),
      });
      for (const plugin of instantiatePluginPackageDefinition(
        defineEntityPackage({ id: "shared-posts", entities: [sharedPost] }),
        {},
        { name: "@fixture/shared-posts", version: "0.1.0" },
      )) {
        await harness.installPlugin(plugin);
      }
      await harness.installPlugin(socialMediaPlugin());
      harness.getMockShell().addEntities([
        // Stored as the store keeps it: the post's header above its body.
        record(
          "post",
          "post-1",
          generateMarkdown(onSlowness, body),
          onSlowness,
        ),
      ]);
      const configs: ContentGenerationConfig[] = [];
      harness.getMockShell().generateContent = async (
        config: ContentGenerationConfig,
      ): Promise<unknown> => {
        configs.push(config);
        return { title: "Shared", content: "A shared post." };
      };
      const handler = harness
        .getMockShell()
        .getJobQueueService()
        .getHandler("social-post:generation");
      if (!handler) throw new Error("No social post generation");

      const result = await handler.process(
        handler.validateAndParse(
          asPackage({ sourceEntityType: "post", sourceEntityId: "post-1" }),
        ),
        "job-social",
        createMockProgressReporter(),
        new AbortController().signal,
      );

      expect(result).toMatchObject({ success: true });
      expect(configs[0]?.prompt).toBe(
        `Write a LinkedIn post to share this post:\n\nSource: post/on-slowness\n\nTitle: On slowness\n\n${body}`,
      );
    });
  },
);
