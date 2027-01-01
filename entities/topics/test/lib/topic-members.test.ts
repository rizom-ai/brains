import { describe, expect, it, spyOn } from "bun:test";
import { createTestEntity } from "@brains/entity-service/test";
import type { BaseEntity } from "@brains/plugins";
import {
  createMockEntityPluginContext,
  createMockShell,
  type MockShell,
} from "@brains/plugins/test";
import { createSilentLogger } from "@brains/test-utils";
import { topicDocument } from "../../src/lib/topic-document";
import {
  topicExtractionDeps,
  topicVotePromptVersion,
  type TopicExtractionDeps,
} from "../../src/lib/topic-extraction-run";
import { answerTopicMembers } from "../../src/lib/topic-members";
import { TopicVoteIndex } from "../../src/lib/topic-vote-index";
import { topicsPluginConfigSchema } from "../../src/schemas/config";
import { topicVoteSchema, type TopicVote } from "../../src/schemas/votes";

const now = "2026-01-01T00:00:00.000Z";
const request = {
  entityType: "topic",
  ids: ["ethics"],
  visibilityScope: "public" as const,
  memberTypes: ["post", "note"],
  page: { offset: 0, limit: 50 },
};

function topic(id: string, title: string): BaseEntity {
  return createTestEntity("topic", {
    id,
    updated: now,
    content: topicDocument.createTopicBody({ title, content: "About this." }),
  });
}

function source(id: string, type = "note", updated = now): BaseEntity {
  return createTestEntity(type, { id, updated, contentHash: id });
}

interface Fixture {
  shell: MockShell;
  deps: TopicExtractionDeps;
  vote: (source: BaseEntity, ...slugs: string[]) => TopicVote;
}

async function setup(): Promise<Fixture> {
  const shell = createMockShell();
  shell.addEntities([topic("ethics", "Ethics"), topic("design", "Design")]);
  const context = createMockEntityPluginContext({
    entityService: shell.getEntityService(),
  });
  const deps = topicExtractionDeps(
    context,
    topicsPluginConfigSchema.parse({}),
    createSilentLogger(),
  );
  const promptVersion = await topicVotePromptVersion(context);
  return {
    shell,
    deps,
    vote: (item, ...slugs) => ({
      contentHash: item.contentHash,
      promptVersion,
      visibility: "public",
      supported: slugs.map((slug) => ({
        slug,
        title: slug,
        relevanceScore: 0.9,
      })),
      proposal: null,
    }),
  };
}

describe("answerTopicMembers", () => {
  it("answers each visible topic, including empty topics, and keeps colons within ids", async () => {
    const { shell, deps, vote } = await setup();
    const first = source("a", "post", "2026-03-01T00:00:00.000Z");
    const second = source("b:c");
    shell.addEntities([
      first,
      second,
      { ...topic("secret", "Secret"), visibility: "restricted" },
    ]);
    await deps.stores.votes.set("post:a", vote(first, "ethics"));
    await deps.stores.votes.set("note:b:c", vote(second, "ethics"));
    expect(
      await answerTopicMembers(
        { ...request, ids: ["ethics", "secret", "design"] },
        deps,
      ),
    ).toEqual({
      collections: [
        { id: "design", counts: [], members: [] },
        {
          id: "ethics",
          counts: [
            { entityType: "note", count: 1 },
            { entityType: "post", count: 1 },
          ],
          members: [
            { entityType: "post", id: "a" },
            { entityType: "note", id: "b:c" },
          ],
        },
      ],
    });
  });

  it("answers nothing for a type it does not own or a hidden topic", async () => {
    const { shell, deps } = await setup();
    shell.addEntities([
      { ...topic("secret", "Secret"), visibility: "restricted" },
    ]);
    expect(
      await answerTopicMembers({ ...request, entityType: "series" }, deps),
    ).toEqual({ collections: [] });
    expect(
      await answerTopicMembers({ ...request, ids: ["secret"] }, deps),
    ).toEqual({ collections: [] });
  });

  it("counts only current votes on readable eligible sources, without loading unrelated records", async () => {
    const { shell, deps, vote } = await setup();
    const items = [
      source("eligible"),
      source("edited"),
      source("old-prompt"),
      source("wrong-scope"),
      source("unrelated"),
      source("not-readable", "post"),
      source("private"),
      source("draft"),
    ];
    shell.addEntities(items);
    for (const item of items) {
      await deps.stores.votes.set(item.entityType + ":" + item.id, {
        ...vote(item, item.id === "unrelated" ? "design" : "ethics"),
        ...(item.id === "old-prompt" && { promptVersion: "expired" }),
        ...(item.id === "wrong-scope" && { visibility: "restricted" as const }),
      });
    }
    shell.addEntities([
      { ...source("edited"), contentHash: "changed" },
      { ...source("draft"), metadata: { status: "draft" } },
      { ...source("private"), visibility: "restricted" },
    ]);
    await deps.stores.votes.set(
      "note:deleted",
      vote(source("deleted"), "ethics"),
    );
    const read = spyOn(deps.context.entityService, "listEntities");
    const votes = spyOn(deps.stores.votes, "list");
    const { collections } = await answerTopicMembers(
      { ...request, memberTypes: ["note"], page: undefined },
      deps,
    );
    expect(collections).toEqual([
      { id: "ethics", counts: [{ entityType: "note", count: 1 }], members: [] },
    ]);
    expect(read.mock.calls.map(([{ entityType }]) => entityType)).toEqual([
      "topic",
      "note",
    ]);
    expect(
      [...(read.mock.calls[1]?.[0].options?.filter?.ids ?? [])].sort(),
    ).toEqual([
      "deleted",
      "draft",
      "edited",
      "eligible",
      "old-prompt",
      "private",
      "wrong-scope",
    ]);
    expect(votes.mock.calls).toHaveLength(1);
    expect(votes.mock.calls[0]?.[0]?.keys).not.toContain("note:unrelated");
  });

  it("follows chains of merged names, deduplicates support, and reflects changed votes across writer and reader instances", async () => {
    const { shell, deps, vote } = await setup();
    const writer = new TopicVoteIndex(deps.context.runtimeState);
    const item = source("one");
    shell.addEntities([item]);
    await deps.stores.aliases.set("values", "morals");
    await deps.stores.aliases.set("morals", "ethics");
    await writer.set("note:one", {
      ...vote(item, "morals"),
      proposal: {
        slug: "values",
        title: "Values",
        relevanceScore: 0.9,
        content: "A proposal.",
      },
    });
    const rows = async (): Promise<string[]> =>
      (await answerTopicMembers(request, deps)).collections.flatMap(
        ({ members }) => members.map(({ id }) => id),
      );
    expect(await rows()).toEqual(["one"]);
    await deps.stores.aliases.delete("morals");
    expect(await rows()).toEqual([]);
    await writer.set("note:one", vote(item, "ethics"));
    expect(await rows()).toEqual(["one"]);
    await writer.set("note:one", vote(item, "design"));
    expect(await rows()).toEqual([]);
    await writer.delete("note:one");
    expect(
      await Array.fromAsync(deps.stores.votes.candidateKeys("design")),
    ).toEqual([]);
  });

  it("backfills old votes once and pages in global update order past a thousand entries", async () => {
    const { shell, deps, vote } = await setup();
    const notes = Array.from({ length: 1001 }, (_, index) =>
      source(String(index).padStart(4, "0")),
    );
    const newest = source("last", "post", "2026-05-01T00:00:00.000Z");
    const items = [...notes, newest, source("0000", "post")];
    shell.addEntities(items);
    const ledger = deps.context.runtimeState.scoped({
      namespace: "topics.votes",
      schema: topicVoteSchema,
    });
    for (const item of items)
      await ledger.set(item.entityType + ":" + item.id, vote(item, "ethics"));
    await deps.stores.votes.backfill();
    await new TopicVoteIndex(deps.context.runtimeState).backfill();
    const read = spyOn(deps.stores.votes, "list");
    const { collections } = await answerTopicMembers(
      { ...request, page: { offset: 0, limit: 2 } },
      deps,
    );
    const queried = read.mock.calls
      .flatMap(([options]) => options?.keys ?? [])
      .filter((key) => key.startsWith("note:"));
    expect(queried).toEqual(notes.map(({ id }) => "note:" + id));
    expect(collections[0]?.counts).toEqual([
      { entityType: "note", count: 1001 },
      { entityType: "post", count: 2 },
    ]);
    expect(collections[0]?.members).toEqual([
      { entityType: "post", id: "last" },
      { entityType: "note", id: "0000" },
    ]);
    const tail = await answerTopicMembers(
      { ...request, page: { offset: 1001, limit: 2 } },
      deps,
    );
    expect(tail.collections[0]?.members).toEqual([
      { entityType: "note", id: "1000" },
      { entityType: "post", id: "0000" },
    ]);
  });
});
