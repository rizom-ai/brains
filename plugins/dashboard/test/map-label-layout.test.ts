import { expect, test } from "bun:test";
import { layoutMapLabels } from "../src/render/map-label-layout";

test("keeps fitting map labels, counts and authored positions", () => {
  const labels = layoutMapLabels(
    [
      {
        id: "exact:topic/id",
        label: "Plugin based runtime architecture",
        count: 0,
        x: 300,
        y: 40,
      },
    ],
    820,
    480,
  );
  expect(labels.size).toBe(1);
  const label = labels.get("exact:topic/id");
  if (!label) throw Error("Missing label");
  expect(label.text).toBe("Plugin based runtime architecture");
  expect(label.fullText).toBe(label.text);
  expect(label.x).toBe(300);
  expect(label.y).toBe(40);
});

test("budgets the displayed uppercase form without changing source text", () => {
  const fullText = "ß".repeat(40);
  const label = layoutMapLabels(
    [{ id: "case", label: fullText, count: 2, x: 300, y: 40 }],
    820,
    480,
  ).get("case");
  if (!label) throw Error("Missing case-sensitive source label");
  expect(label.fullText).toBe(fullText);
  expect(label.text.toUpperCase().length).toBeLessThanOrEqual(34);
  expect(label.text.endsWith("…")).toBe(true);
});

test("bounds dense labels without cutting graphemes or losing exact source text", () => {
  const source = Array.from({ length: 7 }, (_, index) => ({
    id: `topic:${index}`,
    label: `${"👩🏽‍💻é🇳🇱".repeat(20)} exact ${index}`,
    count: index,
    x: index % 2 === 0 ? 60 : 110,
    y: 24,
  }));
  const labels = layoutMapLabels(source, 820, 480);
  // Shortened, all seven read the same: one stays, the index names the rest.
  expect(labels.size).toBe(1);
  const segmenter = new Intl.Segmenter(undefined, { granularity: "grapheme" });
  for (const item of source) {
    const label = labels.get(item.id);
    if (!label) continue;
    expect(label.fullText).toBe(item.label);
    expect(label.text.endsWith("…")).toBe(true);
    const visible = Array.from(
      segmenter.segment(label.text.slice(0, -1)),
      (part) => part.segment,
    );
    const original = Array.from(
      segmenter.segment(item.label),
      (part) => part.segment,
    );
    expect(visible).toEqual(original.slice(0, visible.length));
    expect(label.x - label.width / 2).toBeGreaterThanOrEqual(12);
    expect(label.x + label.width / 2).toBeLessThanOrEqual(808);
    expect(label.y).toBeGreaterThanOrEqual(16);
    expect(label.y).toBeLessThanOrEqual(468);
    for (const [otherId, other] of labels) {
      if (item.id === otherId) continue;
      expect(
        Math.abs(label.x - other.x) >= (label.width + other.width) / 2 + 12 ||
          Math.abs(label.y - other.y) >= 18,
      ).toBe(true);
    }
  }
});

test("keeps labels off the map's corner coordinates", () => {
  const corner = { x: 0, y: 0, width: 160, height: 34 };
  const label = layoutMapLabels(
    [
      {
        id: "near-corner",
        label: "Human-AI collaboration",
        count: 2,
        x: 90,
        y: 20,
      },
    ],
    820,
    480,
    [corner],
  ).get("near-corner");
  if (!label) throw Error("Missing label");
  const clear =
    label.x - label.width / 2 >= corner.x + corner.width ||
    label.y - label.height / 2 >= corner.y + corner.height;
  expect(clear).toBe(true);
});

test("leaves a label out rather than placing it far from its topic", () => {
  const crowd = Array.from({ length: 16 }, (_, index) => ({
    id: `topic:${index}`,
    label: `Topic ${index}`,
    count: 2,
    x: 400,
    y: 240,
  }));
  const labels = layoutMapLabels(crowd, 820, 480);
  for (const label of labels.values()) {
    expect(Math.abs(label.y - 240)).toBeLessThanOrEqual(6 * 18);
  }
  expect(labels.size).toBeLessThan(16);
});

test("leaves out a shortened label that would read the same as another", () => {
  const long = "Decentralized governance of shared infrastructure";
  const labels = layoutMapLabels(
    [
      { id: "a", label: `${long} in cities`, count: 2, x: 200, y: 100 },
      { id: "b", label: `${long} in villages`, count: 2, x: 600, y: 300 },
    ],
    820,
    480,
  );
  const texts = [...labels.values()].map((label) => label.text);
  expect(new Set(texts).size).toBe(texts.length);
  expect(labels.has("a")).toBe(true);
});
