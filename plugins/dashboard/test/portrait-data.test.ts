import { describe, it, expect } from "bun:test";
import { defaultDashboardAppearance } from "@brains/contracts/dashboard-appearance";
import { publishedReferences, publishedWorks } from "../src/portrait-data";
import { readingPaths, sourceHref } from "../src/render/reading-paths";
import {
  portraitPicks,
  publicCollections,
  type Collection,
} from "../src/render/explorer-data";
import type { DashboardRenderInput } from "../src/dashboard-page";

describe("public portrait", () => {
  it("loads only published public works with site pages and never sends their content", async () => {
    const post = {
      entityType: "post",
      id: "a",
      content: "Not for the dashboard",
      contentHash: "",
      visibility: "public" as const,
      created: "",
      updated: "",
      metadata: {
        status: "published",
        title: "Context",
        slug: "context",
        excerpt: "Public summary",
        publishedAt: "2024-01-01T00:00:00Z",
      },
    };
    const queries: unknown[] = [];
    const works = await publishedWorks({
      siteUrl: "https://brain.test",
      entityDisplay: {
        post: { label: "Essay", pluralName: "essays" },
        deck: { label: "Talk", pages: false },
      },
      entityReads: {
        hasEntityType: () => true,
        listEntities: async (request) => {
          queries.push(request);
          return [
            post,
            { ...post, visibility: "restricted" },
            { ...post, metadata: { ...post.metadata, status: "draft" } },
            { ...post, metadata: { ...post.metadata, slug: "../unsafe" } },
          ];
        },
      },
    });
    expect(queries).toMatchObject([
      {
        entityType: "post",
        options: { filter: { visibilityScope: "public" }, publishedOnly: true },
      },
    ]);
    expect(works).toEqual([
      {
        id: "post:a",
        title: "Context",
        year: 2024,
        type: "Essay",
        excerpt: "Public summary",
        url: "https://brain.test/essays/context",
      },
    ]);
  });

  it("links only published active references and never treats them as host work", async () => {
    const metadata = {
      status: "published",
      sourceState: "active",
      url: "https://writer.example/one",
      title: "Networks",
      author: "A. Writer",
      summary: "A short introduction.",
    };
    const entry = {
      entityType: "reference",
      id: "one",
      content: "Private notes",
      contentHash: "",
      created: "",
      updated: "",
      visibility: "public" as const,
      metadata,
    };
    const references = await publishedReferences({
      hasEntityType: () => true,
      listEntities: async (request) => {
        expect(request.options).toMatchObject({
          filter: {
            visibilityScope: "public",
            metadata: { sourceState: "active" },
          },
          publishedOnly: true,
        });
        return [
          entry,
          { ...entry, visibility: "restricted" },
          ...[
            { status: "draft" },
            { url: "javascript:alert(1)" },
            { sourceState: "withdrawn" },
          ].map((change) => ({
            ...entry,
            metadata: { ...metadata, ...change },
          })),
        ];
      },
    });
    expect(references).toEqual([
      {
        id: "reference:one",
        title: "Networks",
        type: "Reference · A. Writer",
        url: metadata.url,
        excerpt: metadata.summary,
      },
    ]);
    expect(sourceHref("https://person:password@example.org")).toBeUndefined();
    const topic = {
      id: "topic:networks",
      title: "Networks",
      memberIds: ["reference:one"],
    };
    const paths = readingPaths(
      [{ id: "topics", label: "Topics", items: [topic] }],
      references,
    );
    expect(paths.get(topic)?.mapped?.[0]?.href).toBe(metadata.url);
    expect(paths.get(topic)?.further).toEqual([]);
  });

  it("joins exact membership keys, not labels, and separates literal further reading", () => {
    const topic = {
      id: "topic:a",
      title: "Climate",
      memberIds: [
        "post:x",
        "agent:one",
        "agent:two",
        "post:x",
        "faq:x",
        "skill:removed",
      ],
    };
    const work = {
      id: "post:x",
      title: "Same title",
      type: "Essay",
      url: "https://brain.test/x",
    };
    const paths = readingPaths([
      { id: "topics", label: "Topics", items: [topic] },
      { id: "works", label: "Works", items: [{ ...work, work }] },
      {
        id: "skills",
        label: "Skills",
        items: [
          {
            id: "x",
            title: "Same title",
            description: "Microclimate planning",
          },
          { id: "y", title: "Climate adaptation" },
        ],
      },
      {
        id: "questions",
        label: "Answers",
        items: [{ id: "x", title: "Where?", description: "**Here.**" }],
      },
    ]);
    expect(paths.get(topic)?.mapped?.map((link) => link.href)).toEqual([
      "#works-0",
      "#questions-0",
    ]);
    expect(paths.get(topic)?.mapped?.[1]?.excerpt).toBe("Here.");
    expect(paths.get(topic)?.further?.map((link) => link.href)).toEqual([
      "#skills-1",
    ]);
  });

  it("attributes shared words to the right approved peer despite identical display names", () => {
    const items = ["a", "b", "c"].map((id) => ({
      id,
      title: "Peer",
      badges: [{ label: id === "c" ? "review" : "approved", tone: "good" }],
    }));
    const skills = [
      {
        id: "b:1",
        title: "Gardening",
        description: "Design for biodiversity.",
      },
      { id: "c:0", title: "Hidden", description: "Preserve biodiversity." },
    ];
    const collections = publicCollections({
      widgets: {
        "agent-discovery:agent-network": {
          widget: {
            id: "agent-network",
            pluginId: "agent-discovery",
            title: "Network",
            group: "network",
            section: "primary",
            priority: 1,
            rendererName: "DeclarativeOperatorWidget",
            visibility: "public",
          },
          data: {
            view: {
              blocks: [
                { type: "list", id: "agents", empty: "None", items },
                {
                  type: "list",
                  id: "network-skills",
                  empty: "None",
                  items: skills,
                },
              ],
            },
          },
        },
      },
      questions: [
        {
          id: "q",
          question: "Why garden?",
          answer: "Biodiversity matters.",
          sources: [],
        },
      ],
    });
    const peers = collections.find(({ id }) => id === "peers")?.items ?? [];
    const paths = readingPaths(collections);
    expect(peers.map((peer) => peer.id)).toEqual(["a", "b"]);
    expect(peers.map((peer) => paths.get(peer)?.shared?.word)).toEqual([
      undefined,
      "biodiversity",
    ]);
    expect(peers.map((peer) => paths.get(peer)?.shared?.local.href)).toEqual([
      undefined,
      "#questions-0",
    ]);
  });

  it("uses actual links and examples, then respects valid owner choices without changing the indexes", () => {
    const data = {
      widgets: {},
      works: [
        {
          id: "post:a",
          title: "The latest",
          type: "Article",
          url: "https://brain.test/posts/a",
        },
        {
          id: "post:b",
          title: "Context",
          type: "Essay",
          url: "https://brain.test/posts/b",
        },
      ],
      questions: [
        {
          id: "q",
          question: "What should I read?",
          answer: "Try [Context](https://brain.test/posts/b).",
          sources: [],
        },
      ],
    };
    const skills: Collection = {
      id: "skills",
      label: "Skills",
      items: [
        { id: "investigate", title: "Investigate" },
        { id: "plan", title: "Plan", examples: ["Plan a session."] },
        { id: "write", title: "Write", examples: ["Shape an essay."] },
      ],
    };
    const groups = [skills, ...publicCollections(data)];
    expect(portraitPicks(data, groups)).toMatchObject({
      works: { href: "#works-1" },
      skills: { href: "#skills-2" },
    });
    const picked = portraitPicks(
      {
        ...data,
        artwork: {
          ...defaultDashboardAppearance,
          featured: { works: "post:a", skills: "investigate" },
        },
      },
      groups,
    );
    expect(picked.works?.href).toBe("#works-0");
    expect(picked.skills?.href).toBe("#skills-0");
    expect(picked.skills?.examples).toBeUndefined();
  });

  it("uses confirmed peers without a projection and distinguishes names without counting pending contacts", () => {
    const widgets: DashboardRenderInput["widgets"] = {
      agents: {
        widget: {
          id: "agent-network",
          pluginId: "agent-discovery",
          title: "Peers",
          group: "network",
          section: "secondary",
          priority: 15,
          rendererName: "DeclarativeOperatorWidget",
          visibility: "public",
        },
        data: {
          view: {
            blocks: [
              {
                type: "list",
                id: "agents",
                empty: "None",
                items: ["a", "b", "c", "d"].map((id, i) => ({
                  id: `${id}.example`,
                  title: "Jo",
                  description: "Curates a library",
                  badges: [
                    {
                      label:
                        i < 2 ? "approved" : i === 2 ? "review" : "archived",
                      tone: "neutral",
                    },
                  ],
                })),
              },
            ],
          },
        },
      },
    };
    const [group] = publicCollections({ widgets });
    expect(group?.id).toBe("peers");
    expect(group?.items.map((item) => item.title)).toEqual([
      "Jo · a.example",
      "Jo · b.example",
    ]);
    expect(group?.items[0]?.description).toBe("Curates a library");
  });
});
