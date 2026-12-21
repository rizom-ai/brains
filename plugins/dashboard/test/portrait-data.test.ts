import { describe, it, expect } from "bun:test";
import { defaultDashboardAppearance } from "@brains/contracts/dashboard-appearance";
import { publishedWorks } from "../src/portrait-data";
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
        url: "https://brain.test/essays/context",
      },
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
