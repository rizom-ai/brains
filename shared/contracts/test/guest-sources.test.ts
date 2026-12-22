import { describe, expect, it } from "bun:test";
import {
  getGuestSourceCards,
  getGuestDisplayCards,
  RELATED_READING_ID,
} from "../src/chat";

const citation = {
  id: "note:public-note",
  source: "note",
  entityType: "note",
  entityId: "public-note",
  title: "Public note",
  excerpt: "Public evidence",
  url: "https://example.org/source",
  provenance: { toolName: "system_get", privateDiagnostic: "must not escape" },
};
const card = {
  kind: "sources",
  id: "sources:tool-results",
  sources: [citation],
};

describe("guest source projection", () => {
  it("keeps bounded citations, not raw provenance or unrelated cards", () => {
    const result = getGuestSourceCards([
      { kind: "actions", id: "operator", actions: [] },
      { ...card, id: "sources:context" },
      { ...card, privateDiagnostic: "hidden" },
    ]);
    expect(result).toEqual([
      {
        kind: "sources",
        id: "sources:tool-results",
        title: "Retrieved sources",
        sources: [
          {
            id: citation.id,
            source: citation.source,
            entityType: citation.entityType,
            entityId: citation.entityId,
            title: citation.title,
            excerpt: citation.excerpt,
            url: citation.url,
          },
        ],
      },
    ]);
    expect(getGuestSourceCards(result)).toEqual(result);
  });

  it("keeps reading out of evidence, even when suggestions arrive first", () => {
    const suggestion = (
      id: string,
      url = `https://example.org/${id}`,
    ): typeof citation => ({
      ...citation,
      id: `note:${id}`,
      entityId: id,
      url,
    });
    const recommendations = {
      ...card,
      id: RELATED_READING_ID,
      sources: [
        citation,
        suggestion("duplicate", citation.url),
        suggestion("credentials", "https://user:pass@example.org/s"),
        { ...suggestion("peer"), brain: { name: "Jo" } },
        {
          ...suggestion("docs"),
          id: "agent:docs",
          entityType: "agent",
          source: "agent",
        },
        ...["one", "two", "three", "four"].map((id) => suggestion(id)),
      ],
    };
    const display = getGuestDisplayCards([recommendations, card]);
    expect(display.map((item) => item.id)).toEqual([
      card.id,
      RELATED_READING_ID,
    ]);
    expect(display[1]?.sources.map((item) => item.id)).toEqual([
      "note:one",
      "note:two",
      "note:three",
    ]);
    expect(JSON.stringify(display[1])).not.toContain("excerpt");
    expect(getGuestDisplayCards(display)).toEqual(display);
    expect(getGuestSourceCards(display)).toEqual(getGuestSourceCards([card]));
    expect(getGuestSourceCards([recommendations])).toEqual([]);
  });

  it("omits unsafe and operator-relative navigation", () => {
    for (const url of [
      "/admin",
      "http://localhost:8080/admin",
      "https://user:password@example.org/source",
    ]) {
      const result = getGuestSourceCards([
        { ...card, sources: [{ ...citation, url }] },
      ]);
      expect(result[0]?.sources[0]?.url).toBeUndefined();
    }
    expect(
      getGuestSourceCards([
        { ...card, sources: [{ ...citation, url: "javascript:alert(1)" }] },
      ]),
    ).toEqual([]);
  });

  it("keeps a saved agent's title but not a machine endpoint as its link", () => {
    const agent = {
      id: "agent:docs.example",
      source: "agent",
      entityType: "agent",
      entityId: "docs.example",
      title: "Docs",
    };
    const read = (url: string): unknown =>
      getGuestSourceCards([{ ...card, sources: [{ ...agent, url }] }])[0]
        ?.sources[0];
    expect(read("https://docs.example/a2a")).toEqual(agent);
    expect(read("https://docs.example/a2a/?v=1")).toEqual(agent);
    const url = "https://example.org/agents/docs-example";
    expect(read(url)).toEqual({ ...agent, url });
  });

  it("deduplicates and bounds presentation size", () => {
    const result = getGuestSourceCards([
      {
        ...card,
        sources: Array.from({ length: 50 }, (_, i) => ({
          ...citation,
          id: `note:n${i}`,
          entityId: `n${i}`,
          title: "t".repeat(1000),
          excerpt: "e".repeat(5000),
        })),
      },
      card,
      card,
    ]);
    expect(result[0]?.sources).toHaveLength(15);
    expect(result[0]?.sources[0]?.title).toHaveLength(160);
    expect(result[0]?.sources[0]?.excerpt).toHaveLength(280);
    expect(getGuestSourceCards([card, card])[0]?.sources).toHaveLength(1);
  });

  it("rejects malformed and unbound citations without a raw-data fallback", () => {
    for (const value of [
      null,
      {},
      [{ kind: "sources", id: "sources:tool-results" }],
      [{ ...card, sources: [{ ...citation, entityId: "other" }] }],
    ]) {
      expect(getGuestSourceCards(value)).toEqual([]);
    }
  });
});

describe("a guest source's brain", () => {
  const cited = (brain: unknown): unknown[] => [
    {
      kind: "sources",
      id: "sources:tool-results",
      sources: [
        {
          id: "post:handoffs",
          source: "post",
          entityType: "post",
          entityId: "handoffs",
          title: "Handoffs",
          brain,
        },
      ],
    },
  ];
  it("carries the brain through, with its address vetted like a source's", () => {
    expect(
      getGuestSourceCards(
        cited({ name: "Becca", url: "https://becca.rizom.ai" }),
      )[0]?.sources[0]?.brain,
    ).toEqual({ name: "Becca", url: "https://becca.rizom.ai/" });
    expect(
      getGuestSourceCards(
        cited({ name: "Becca", url: "http://becca.rizom.ai" }),
      )[0]?.sources[0]?.brain,
    ).toEqual({ name: "Becca" });
  });
  it("leaves a source without a brain as it was", () => {
    expect(
      getGuestSourceCards(cited(undefined))[0]?.sources[0],
    ).not.toHaveProperty("brain");
  });
});
