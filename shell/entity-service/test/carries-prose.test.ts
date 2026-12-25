import { describe, expect, it } from "bun:test";
import { join } from "node:path";
import { carriesProse, PROSE_FIELDS } from "../src/peer-content-reads";

describe("fields that hold words written in an entry", () => {
  it.each([
    { excerpt: "The lanterns go out at eleven." },
    { summary: "Lanterns" },
    { documents: [{ id: "a", description: "Two words" }] },
    { voice: { traits: ["plain and warm"] } },
  ])("are its prose, at any depth: %p", (metadata) => {
    expect(carriesProse({ metadata })).toBe(true);
  });

  it.each([
    {},
    { title: "Lantern night", name: "Ada Reed", author: "Ada Reed" },
    { tags: ["evening walks"], series: ["Night in the city"] },
    {
      participants: [{ displayName: "Ada Reed", roles: ["host of the walk"] }],
    },
    { question: "When do the lanterns go out?", error: "It did not send" },
    { status: "in review", date: "2026-11-18", url: "https://a.example/b" },
    { excerpt: "  ", description: null, order: 3, done: true },
  ])("are not a name, a tag, a person, a date or a link: %p", (metadata) => {
    expect(carriesProse({ metadata })).toBe(false);
  });

  it("are the ones the docs list", async () => {
    const docs = await Bun.file(
      join(import.meta.dir, "../../../docs/agent-discovery.md"),
    ).text();
    expect(
      [...PROSE_FIELDS].filter((field) => !docs.includes(`\`${field}\``)),
    ).toEqual([]);
  });
});
