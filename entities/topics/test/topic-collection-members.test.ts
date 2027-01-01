import { describe, expect, it } from "bun:test";
import { randomUUID } from "node:crypto";
import {
  collectionMembersContract,
  collectionTypesContract,
} from "@brains/contracts";
import { createPluginHarness } from "@brains/plugins/test";
import type { ContentVisibility } from "@brains/plugins";
import {
  topicExtractionStores,
  topicVotePromptVersion,
} from "../src/lib/topic-extraction-run";
import { installTopics } from "./topics-plugins";

// Studio asks which entries belong to a topic: the topics plugin works that
// out from extraction's votes, so it answers for its own type.
describe("topic members for Studio", () => {
  async function harnessWith(
    topics: Array<[string, ContentVisibility]>,
  ): Promise<ReturnType<typeof createPluginHarness>> {
    const harness = createPluginHarness({
      dataDir: `/tmp/test-topic-members-${randomUUID()}`,
    });
    await installTopics(harness);
    for (const [title, visibility] of topics)
      await harness.getEntityService().createEntity({
        entity: {
          id: title.toLowerCase().replaceAll(" ", "-"),
          entityType: "topic",
          content: `---\ntitle: ${title}\n---\nAbout ${title}.`,
          metadata: {},
          visibility,
        },
      });
    return harness;
  }

  it("answers for the topic type", async () => {
    const harness = await harnessWith([]);
    expect(
      collectionTypesContract.response.parse(
        await harness.sendMessage(collectionTypesContract.name, {}),
      ),
    ).toEqual({ types: ["topic"] });
  });

  it("answers the topics the asker can see, with their members", async () => {
    const harness = await harnessWith([
      ["Ecosystem Architecture", "public"],
      ["Private Plans", "restricted"],
    ]);
    expect(
      collectionMembersContract.response.parse(
        await harness.sendMessage(collectionMembersContract.name, {
          entityType: "topic",
          ids: ["ecosystem-architecture", "private-plans"],
          memberTypes: ["note"],
          visibilityScope: "public",
        }),
      ),
    ).toEqual({
      collections: [{ id: "ecosystem-architecture", counts: [], members: [] }],
    });
  });

  it("counts a merged name's entries for the topic that has the name again", async () => {
    const harness = await harnessWith([["Architecture", "public"]]);
    harness.addEntities([
      {
        id: "one",
        entityType: "note",
        content: "On architecture.",
        metadata: {},
        visibility: "public",
      },
    ]);
    const source = await harness
      .getEntityService()
      .getEntity({ entityType: "note", id: "one" });
    if (!source) throw new Error("no note");
    const context = harness.getEntityContext("topics");
    const stores = topicExtractionStores(context);
    await stores.votes.set("note:one", {
      contentHash: source.contentHash,
      promptVersion: await topicVotePromptVersion(context),
      visibility: "public",
      supported: [
        { slug: "architecture", title: "Architecture", relevanceScore: 0.9 },
      ],
      proposal: null,
    });
    await stores.aliases.set("architecture", "systems");

    expect(
      collectionMembersContract.response.parse(
        await harness.sendMessage(collectionMembersContract.name, {
          entityType: "topic",
          ids: ["architecture"],
          memberTypes: ["note"],
          page: { offset: 0, limit: 50 },
          visibilityScope: "public",
        }),
      ),
    ).toEqual({
      collections: [
        {
          id: "architecture",
          counts: [{ entityType: "note", count: 1 }],
          members: [{ entityType: "note", id: "one" }],
        },
      ],
    });
  });
});
