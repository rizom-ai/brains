import type {
  ClassRuntimeStateStore,
  ContentVisibility,
} from "@brains/sdk/internal/service-runtime";
import { generateIdFromText } from "@brains/utils/string-utils";
import type { TopicSelection } from "../schemas/votes";
import { topicDocument } from "./topic-document";
import { earlierTopicIds } from "./topic-extraction-decisions";
import type { ActiveTopic } from "./topic-selection";
import type { TopicService } from "./topic-service";
import {
  topicStandingMachine,
  type TopicStanding,
} from "./topic-standing-machine";

export interface TopicStandingsDeps {
  topics: Pick<
    TopicService,
    "listTopics" | "listTopicIds" | "createTopic" | "deleteTopic"
  >;
  /** The visibility whose topics stand. */
  visibility: ContentVisibility;
  promptVersion: string;
  /** A slug merged into another topic, by slug. */
  aliases: ClassRuntimeStateStore<string>;
  selections: ClassRuntimeStateStore<TopicSelection>;
}

interface StandingTopic extends ActiveTopic {
  standing: TopicStanding;
}

type TopicReader = Pick<TopicStandingsDeps, "visibility"> & {
  topics: Pick<TopicService, "listTopics">;
};

/** A runtime-state store's records by key. */
export async function storeEntries<T>(
  store: Pick<ClassRuntimeStateStore<T>, "list">,
): Promise<Map<string, T>> {
  return new Map((await store.list()).map(({ key, value }) => [key, value]));
}

async function readTopics(reader: TopicReader): Promise<ActiveTopic[]> {
  const topics = await reader.topics.listTopics({
    visibility: reader.visibility,
  });
  return topics.map((topic) => {
    const { title } = topicDocument.parseTopicBody(topic.content);
    return { id: topic.id, title, slug: generateIdFromText(title) };
  });
}

/**
 * The merges votes are counted by, for a reader that changes nothing: a name
 * a topic has is its own, whatever it was once merged into.
 */
export async function readAliases(
  reader: TopicReader & Pick<TopicStandingsDeps, "aliases">,
): Promise<Map<string, string>> {
  const aliases = await storeEntries(reader.aliases);
  if (aliases.size === 0) return aliases;
  const topics = await readTopics(reader);
  const carried = new Set(topics.map(({ slug }) => slug));
  return new Map([...aliases].filter(([slug]) => !carried.has(slug)));
}

/**
 * The topics and where their names stand, for the one extraction job that
 * changes them. Every step a name takes is one of `topicStandingMachine`'s.
 */
export class TopicStandings {
  private current: StandingTopic[] = [];
  private outside: ReadonlySet<string> = new Set();
  private readonly deps: TopicStandingsDeps;
  private readonly merged: Map<string, string>;

  private constructor(deps: TopicStandingsDeps, merged: Map<string, string>) {
    this.deps = deps;
    this.merged = merged;
  }

  static async load(deps: TopicStandingsDeps): Promise<TopicStandings> {
    const standings = new TopicStandings(
      deps,
      await storeEntries(deps.aliases),
    );
    await standings.refresh();
    const selection = await deps.selections.get("current");
    const earlier = earlierTopicIds(
      selection,
      deps.promptVersion,
      standings.current,
    );
    standings.current = standings.current.map((topic) =>
      earlier.has(topic.id) ? step(topic, "outdate") : topic,
    );
    if (selection?.promptVersion !== deps.promptVersion)
      await standings.record();
    return standings;
  }

  /** The topics there are, chosen under this prompt or an earlier one. */
  get active(): readonly ActiveTopic[] {
    return this.current;
  }

  /** The topics chosen under an earlier prompt. */
  get earlier(): readonly ActiveTopic[] {
    return this.current.filter(({ standing }) => standing === "earlier");
  }

  /** The ids of topics at another visibility, such as one made private. */
  get hiddenIds(): ReadonlySet<string> {
    return this.outside;
  }

  /** The names merged into another, by slug: no topic has any of them. */
  get aliases(): ReadonlyMap<string, string> {
    return this.merged;
  }

  /** Read the topics again: their owner may have renamed or removed one. */
  async refresh(): Promise<void> {
    const before = new Map(this.current.map((topic) => [topic.id, topic]));
    const read: StandingTopic[] = [];
    for (const topic of await readTopics(this.deps)) {
      const known = before.get(topic.id);
      const standing =
        known?.slug === topic.slug
          ? known.standing
          : await this.carry(topic.slug);
      read.push({ ...topic, standing: known?.standing ?? standing });
    }
    this.current = read;
    const standing = new Set(read.map(({ id }) => id));
    this.outside = new Set(
      (await this.deps.topics.listTopicIds()).filter((id) => !standing.has(id)),
    );
  }

  /** A topic chosen for this title, described. */
  async admit(
    candidate: Pick<ActiveTopic, "slug" | "title">,
    content: string,
  ): Promise<void> {
    const created = await this.deps.topics.createTopic({
      title: candidate.title,
      content,
      visibility: this.deps.visibility,
    });
    if (!created) return;
    const standing = await this.carry(candidate.slug);
    this.current = [
      ...this.current,
      {
        id: created.id,
        slug: candidate.slug,
        title: candidate.title,
        standing,
      },
    ];
  }

  async remove(topic: Pick<ActiveTopic, "id">): Promise<void> {
    step(this.standing(topic), "remove");
    await this.leave(topic);
  }

  /**
   * A duplicate leaves, and its votes count for the topic it duplicates. The
   * merge is stored before the topic goes: cut off in between, the topic
   * still has its name, and is judged again.
   */
  async absorb(topic: ActiveTopic, into: ActiveTopic): Promise<void> {
    step(this.standing(topic), "absorb");
    // A name another topic also has stays that topic's own.
    const shared = this.current.some(
      ({ id, slug }) => id !== topic.id && slug === topic.slug,
    );
    if (!shared) await this.deps.aliases.set(topic.slug, into.slug);
    await this.leave(topic);
    if (!shared) this.merged.set(topic.slug, into.slug);
  }

  /** The new votes support every topic still chosen under an earlier prompt. */
  async supportEarlier(): Promise<void> {
    this.current = this.current.map((topic) =>
      topic.standing === "earlier" ? step(topic, "support") : topic,
    );
    await this.record();
  }

  private standing({ id }: Pick<ActiveTopic, "id">): StandingTopic {
    const topic = this.current.find((candidate) => candidate.id === id);
    if (!topic) throw new Error(`No topic "${id}" stands`);
    return topic;
  }

  private async leave({ id }: Pick<ActiveTopic, "id">): Promise<void> {
    await this.deps.topics.deleteTopic(id);
    this.current = this.current.filter((topic) => topic.id !== id);
  }

  /** A topic has the name now, so its votes count for that topic. */
  private async carry(slug: string): Promise<TopicStanding> {
    const from = this.merged.has(slug) ? "absorbed" : "removed";
    const standing = topicStandingMachine.take(from, "carry");
    if (from === "absorbed") {
      await this.deps.aliases.delete(slug);
      this.merged.delete(slug);
    }
    return standing;
  }

  private async record(): Promise<void> {
    await this.deps.selections.set("current", {
      promptVersion: this.deps.promptVersion,
      earlier: this.earlier.map(({ id }) => id).sort(),
    });
  }
}

function step(
  topic: StandingTopic,
  name: Parameters<typeof topicStandingMachine.take>[1],
): StandingTopic {
  return {
    ...topic,
    standing: topicStandingMachine.take(topic.standing, name),
  };
}
