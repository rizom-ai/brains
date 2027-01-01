import { createMockEntityService } from "@brains/entity-service/test";
import { createMockEntityPluginContext } from "@brains/plugins/test";
import { describe, expect, it } from "bun:test";
import type {
  BaseEntity,
  ProjectionExecutionContext,
  ProjectionInputContext,
  ProjectionJsonObject,
} from "@brains/plugins";
import { isVisibleWithinScope } from "@brains/contracts";
import { createSilentLogger } from "@brains/test-utils";
import { createSocialPostProjectionRule } from "../src/lib/social-post-projection";
import { linkedinPlatform } from "../src/platforms/linkedin";

function entity(input: {
  id: string;
  entityType: string;
  content: string;
  metadata: Record<string, unknown>;
}): BaseEntity {
  return {
    ...input,
    contentHash: `${input.id}-hash`,
    visibility: "public",
    created: "2025-01-01T00:00:00.000Z",
    updated: "2025-01-01T00:00:00.000Z",
  };
}

function inputContext(entities: BaseEntity[]): ProjectionInputContext {
  const service = createMockEntityService({
    entityTypes: ["post", "social-post", "style-guide"],
    getEntityImpl: async ({ entityType, id }) =>
      entities.find(
        (candidate) =>
          candidate.entityType === entityType && candidate.id === id,
      ) ?? null,
    listEntitiesImpl: async ({ entityType, options }) =>
      entities.filter(
        (candidate) =>
          candidate.entityType === entityType &&
          isVisibleWithinScope(
            candidate.visibility,
            options?.filter?.visibilityScope ?? "public",
          ),
      ),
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
    identityInput: (): ProjectionJsonObject => ({ id: "brain" }),
  };
}

function executionContext(generated: { title: string; content: string }): {
  context: ProjectionExecutionContext;
  generate: ProjectionExecutionContext["ai"]["generate"];
} {
  const pluginContext = createMockEntityPluginContext({
    returns: { ai: { generate: generated } },
  });
  return {
    context: {
      ai: pluginContext.ai,
      logger: createSilentLogger("social-post-projection-test"),
    },
    generate: pluginContext.ai.generate,
  };
}

const queuedPost = entity({
  id: "post-1",
  entityType: "post",
  content: "Queued source body",
  metadata: {
    title: "Queued source",
    slug: "queued-source",
    status: "queued",
  },
});

const draftPost = entity({
  id: "post-2",
  entityType: "post",
  content: "Draft source body",
  metadata: {
    title: "Draft source",
    slug: "draft-source",
    status: "draft",
  },
});

const existingSocialPost = entity({
  id: "linkedin-post-1",
  entityType: "social-post",
  content: `---\ntitle: Existing post\nplatform: linkedin\nstatus: draft\nsourceEntityType: post\nsourceEntityId: post-1\n---\nExisting body`,
  // A read's metadata holds every field its file states.
  metadata: {
    title: "Existing post",
    slug: "linkedin-existing-post",
    platform: "linkedin",
    status: "draft",
    sourceEntityType: "post",
    sourceEntityId: "post-1",
  },
});

// A social post as a declared type reads it: its text, its source in its metadata.
const declaredSocialPost = entity({
  id: "linkedin-post-2",
  entityType: "social-post",
  content: "Declared body",
  metadata: {
    title: "Declared post",
    slug: "linkedin-declared-post",
    platform: "linkedin",
    status: "draft",
    sourceEntityType: "post",
    sourceEntityId: "post-2",
  },
});

describe("social post projection rule", () => {
  it("selects queued posts and records existing source-derived outputs", async () => {
    const rule = createSocialPostProjectionRule(
      linkedinPlatform,
      "social-media:linkedin",
    );

    const selected = await rule.selectInput(
      { waveId: "wave-1", inputs: [] },
      inputContext([
        queuedPost,
        draftPost,
        existingSocialPost,
        declaredSocialPost,
      ]),
      new AbortController().signal,
    );

    expect(selected).toMatchObject({
      sources: [{ id: "post-1", title: "Queued source" }],
      existingSourceIds: ["post-1", "post-2"],
      templatePrompt: "resolved LinkedIn prompt",
      model: "test-model",
      identity: { id: "brain" },
    });
  });

  it("derives one stable social post for each missing queued source", async () => {
    const rule = createSocialPostProjectionRule(
      linkedinPlatform,
      "social-media:linkedin",
    );
    const selected = await rule.selectInput(
      { waveId: "wave-1", inputs: [] },
      inputContext([queuedPost, draftPost]),
      new AbortController().signal,
    );
    const execution = executionContext({
      title: "A generated title",
      content: "Generated social body",
    });

    const intents = await rule.derive(
      selected,
      execution.context,
      new AbortController().signal,
    );

    expect(execution.generate).toHaveBeenCalledTimes(1);
    expect(intents).toHaveLength(1);
    expect(intents[0]).toMatchObject({
      operation: "upsert",
      entity: {
        id: "linkedin-post-1",
        entityType: "social-post",
        metadata: {
          title: "A generated title",
          platform: "linkedin",
          status: "draft",
        },
        visibility: "public",
      },
    });
    expect(execution.generate).toHaveBeenCalledWith(
      expect.objectContaining({
        prompt:
          "Write a LinkedIn post to share this post:\n\nSource: post/queued-source\n\nTitle: Queued source\n\nQueued source body",
        templateName: "social-media:linkedin",
        representedIdentity: "anchor",
      }),
      expect.anything(),
    );
    expect(
      intents[0]?.operation === "upsert" ? intents[0].entity : undefined,
    ).toMatchObject({
      content:
        "---\ntitle: A generated title\nplatform: linkedin\nstatus: draft\nsourceEntityId: post-1\nsourceEntityType: post\n---\nGenerated social body\n",
      metadata: {
        sourceEntityId: "post-1",
        sourceEntityType: "post",
        slug: "linkedin-a-generated-title",
      },
    });
  });

  it.each(["public", "restricted"] as const)(
    "does not call the model when every queued source already has a %s output",
    async (visibility) => {
      const rule = createSocialPostProjectionRule(
        linkedinPlatform,
        "social-media:linkedin",
      );
      const selected = await rule.selectInput(
        { waveId: "wave-1", inputs: [] },
        inputContext([queuedPost, { ...existingSocialPost, visibility }]),
        new AbortController().signal,
      );
      const execution = executionContext({
        title: "Unexpected",
        content: "Unexpected",
      });

      const intents = await rule.derive(
        selected,
        execution.context,
        new AbortController().signal,
      );

      expect(execution.generate).not.toHaveBeenCalled();
      expect(intents).toEqual([]);
    },
  );
});
