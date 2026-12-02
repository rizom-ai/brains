import { describe, expect, it } from "bun:test";
import { translatableTexts as schemaTexts } from "@brains/utils/translatable";
import { z } from "@brains/utils/zod";
import { zodFieldToStudioWidget, type StudioFieldWidget } from "../src/config";
import {
  containsTranslatable,
  translatableTexts,
  uniqueItemKey,
} from "../src/translation-texts";

const text = z.string().meta({ translatable: true });
const option = z.object({ value: z.string(), label: text, weight: z.number() });
const question = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("choice"),
    id: z.string(),
    label: text,
    options: z.array(option).meta({ translationKey: "value" }),
  }),
  z.object({ kind: z.literal("text"), id: z.string(), label: text }),
]);
const schema = z.object({
  title: text,
  path: z.string(),
  intro: text.optional(),
  steps: z
    .array(
      z.object({
        id: z.string(),
        title: text.optional(),
        fields: z.array(question).meta({ translationKey: "id" }),
      }),
    )
    .meta({ translationKey: "id" }),
  bands: z.record(z.string(), text).optional(),
  lines: z.record(z.string(), z.record(z.string(), text)).optional(),
  tags: z.array(z.object({ label: text })).optional(),
});

const draft = {
  title: "Brand test",
  path: "/brand-test",
  intro: "  ",
  steps: [
    {
      id: "one",
      title: "Who you are",
      fields: [
        {
          kind: "choice",
          id: "q1",
          label: "Which feeling?",
          options: [
            { value: "a", label: "Curiosity", weight: 2 },
            { value: "b", label: "Joy", weight: 1 },
          ],
        },
        { kind: "text", id: "name", label: "Name" },
      ],
    },
    { title: "No id yet", fields: [] },
  ],
  bands: { low: "Quiet", high: "Loud" },
  lines: { care: { play: "Rest first." } },
  tags: [{ label: "Unkeyed" }],
};

const descriptors = Object.entries(schema.shape).map(([name, field]) =>
  zodFieldToStudioWidget(name, field),
);

describe("the texts Studio translates", () => {
  it("are the texts the server translates, at the same paths", () => {
    expect(translatableTexts(descriptors, draft)).toEqual(
      schemaTexts(schema, draft),
    );
  });

  it("find lists by their key, kinds by their discriminator, and maps by key", () => {
    expect(
      translatableTexts(descriptors, draft).map(({ path }) => path),
    ).toContainEqual([
      "steps",
      { key: "id", value: "one" },
      "fields",
      { key: "id", value: "q1" },
      "options",
      { key: "value", value: "b" },
      "label",
    ]);
    expect(
      translatableTexts(descriptors, draft).map(({ path }) => path),
    ).toContainEqual(["lines", "care", "play"]);
  });

  it("know which fields hold texts to translate", () => {
    const named = (name: string): StudioFieldWidget | undefined =>
      descriptors.find((descriptor) => descriptor.name === name);
    expect(containsTranslatable(named("steps"))).toBe(true);
    expect(containsTranslatable(named("lines"))).toBe(true);
    expect(containsTranslatable(named("path"))).toBe(false);
    // A list without a key cannot hold texts a version matches.
    expect(containsTranslatable(named("tags"))).toBe(false);
  });
});

describe("a text the entry leaves empty", () => {
  it("is one to translate when its version translates it", () => {
    const version = {
      intro: "Une intro",
      steps: [{ id: "gone", title: "Disparu" }],
    };
    const texts = translatableTexts(descriptors, draft, version);
    expect(texts).toContainEqual({ path: ["intro"], text: "" });
    // An item the entry no longer has is not.
    expect(texts.map(({ path }) => path)).not.toContainEqual([
      "steps",
      { key: "id", value: "gone" },
      "title",
    ]);
    expect(translatableTexts(descriptors, draft)).not.toContainEqual({
      path: ["intro"],
      text: "",
    });
  });
});

describe("a new item's key", () => {
  it("is the noun and the next free number", () => {
    expect(uniqueItemKey("a step", [{ id: "one" }, {}], "id")).toBe("step-3");
    expect(
      uniqueItemKey("an option", [{ value: "option-2" }, {}], "value"),
    ).toBe("option-3");
  });
});
