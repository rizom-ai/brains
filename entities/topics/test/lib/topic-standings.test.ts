import { describe, expect, it } from "bun:test";
import { createTestEntity } from "@brains/entity-service/test";
import { createMockEntityPluginContext } from "@brains/plugins/test";
import { topicDocument } from "../../src/lib/topic-document";
import { topicExtractionStores } from "../../src/lib/topic-extraction-run";
import {
  readAliases,
  TopicStandings,
  type TopicStandingsDeps,
} from "../../src/lib/topic-standings";
import { topicEntitySchema } from "../../src/schemas/topic";
import type { TopicEntity } from "../../src/types";

/** Topics by id, with their titles. */
function setup(titles: Record<string, string>): {
  topics: Map<string, string>;
  deps: TopicStandingsDeps;
} {
  const topics = new Map(Object.entries(titles));
  const stored = (id: string, title: string): TopicEntity =>
    topicEntitySchema.parse(
      createTestEntity("topic", {
        id,
        visibility: "public",
        content: topicDocument.createTopicBody({ title, content: "About it." }),
      }),
    );
  const { aliases, selections } = topicExtractionStores(
    createMockEntityPluginContext(),
  );
  return {
    topics,
    deps: {
      topics: {
        listTopics: async () => [...topics].map((entry) => stored(...entry)),
        listTopicIds: async () => [...topics.keys()],
        createTopic: async ({ title }): Promise<TopicEntity> => {
          topics.set(title.toLowerCase(), title);
          return stored(title.toLowerCase(), title);
        },
        deleteTopic: async (id) => topics.delete(id),
      },
      visibility: "public",
      promptVersion: "prompt-1",
      aliases,
      selections,
    },
  };
}

const titles = (standings: TopicStandings): string[] =>
  standings.active.map(({ title }) => title);

describe("topic standings", () => {
  it("gives a name back to a topic renamed to it while the job runs", async () => {
    const { topics, deps } = setup({ systems: "Systems", craft: "Craft" });
    const standings = await TopicStandings.load(deps);
    const [systems, craft] = standings.active;
    if (!systems || !craft) throw new Error("no topics");
    await standings.absorb(craft, systems);
    expect([...standings.aliases]).toEqual([["craft", "systems"]]);

    topics.set("systems", "Craft");
    await standings.refresh();

    expect(titles(standings)).toEqual(["Craft"]);
    expect(standings.aliases.size).toBe(0);
    expect(await deps.aliases.list()).toEqual([]);
  });

  it("reads a name a topic has as its own before the next job clears the merge", async () => {
    const { deps } = setup({ systems: "Craft" });
    await deps.aliases.set("craft", "systems");
    await deps.aliases.set("making", "craft");

    expect([...(await readAliases(deps))]).toEqual([["making", "craft"]]);
  });

  it("holds the topics there were as earlier once the prompt changed, until the votes support them", async () => {
    const { deps } = setup({ systems: "Systems", craft: "Craft" });
    await deps.selections.set("current", {
      promptVersion: "prompt-0",
      earlier: [],
    });

    const standings = await TopicStandings.load(deps);
    expect(standings.earlier.map(({ id }) => id)).toEqual(["systems", "craft"]);
    expect(await deps.selections.get("current")).toEqual({
      promptVersion: "prompt-1",
      earlier: ["craft", "systems"],
    });

    await standings.remove({ id: "craft" });
    await standings.supportEarlier();
    expect(titles(standings)).toEqual(["Systems"]);
    expect(standings.earlier).toEqual([]);
    expect(await deps.selections.get("current")).toEqual({
      promptVersion: "prompt-1",
      earlier: [],
    });
  });
});
