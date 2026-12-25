import { describe, expect, it } from "bun:test";
import { carriesProse } from "../src/peer-content-reads";

describe("fields that hold words written in an entry", () => {
  it.each([
    { excerpt: "The lanterns go out at eleven." },
    { status: "draft", tags: ["evening walks"] },
    { sections: [{ intro: "Two words" }] },
  ])("are prose at any depth", (metadata) => {
    expect(carriesProse({ metadata })).toBe(true);
  });

  it.each([
    {},
    { title: "Lantern night", name: "Ada Reed" },
    { status: "draft", date: "2026-11-18", url: "https://a.example/b" },
    { tags: ["walks"], order: 3, done: true, cover: null },
  ])("are not a title, a status, a date or an address", (metadata) => {
    expect(carriesProse({ metadata })).toBe(false);
  });
});
