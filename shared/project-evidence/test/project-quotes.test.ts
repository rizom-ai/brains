import { expect, it } from "bun:test";
import { foundQuotes, says } from "../src/project-quotes";

it("finds a quote past markup, line breaks and typography, and nothing the text does not say", () => {
  const text =
    "We open on **Saturday\n17 April 2027**.\n\n| Maps and signs | €18,000 |\n\n1. A “short” plan – two pages.\n2. See [the call](https://example.com).";
  for (const quote of [
    "Saturday 17 April 2027",
    "Maps and signs | €18,000",
    '"short" plan - two pages',
    "See the call.",
    "We open … €18,000",
  ])
    expect(says(text, quote)).toBe(true);
  for (const quote of [
    "Saturday 18 April 2027",
    "€18,000 … We open",
    "€80,000",
    "…",
    "a",
  ])
    expect(says(text, quote)).toBe(false);
});

it("puts a wrong source number right only when one source says it", () => {
  const sources = [
    { text: "Budget €500" },
    { text: "Opens in May" },
    { text: "Budget €500, agreed" },
  ];
  expect(
    foundQuotes(sources, [
      { source: 1, quote: "Budget €500" },
      { source: 1, quote: "Opens in May" },
      { source: 2, quote: "Budget €500" },
      { source: 9, quote: "agreed" },
      { source: 1, quote: "Opens in June" },
    ]),
  ).toEqual([
    { source: 1, quote: "Budget €500" },
    { source: 2, quote: "Opens in May" },
    { source: 3, quote: "agreed" },
  ]);
});
