import { describe, expect, test } from "bun:test";
import {
  translatableTexts,
  translationAt,
  translationRole,
  withTranslation,
  type TranslationDeclaration,
} from "./translation-paths";

const form: TranslationDeclaration = {
  field: "translations",
  paths: {
    title: "title",
    "thanks.title": "thanks.title",
    "steps[].title": "steps.$1.title",
    "steps[*].fields[id].label": "fields.$1.label",
    "steps[*].fields[id].options[value].label": "fields.$1.options.$2",
    "scoring.dimensions[id].outcomes[id].body":
      "dimensions.$1.outcomes.$2.body",
  },
};

const entry = {
  title: "Brand test",
  thanks: { title: "Thank you", showResults: true },
  steps: [
    {
      title: "Who you are",
      fields: [
        {
          kind: "choice",
          id: "q1",
          label: "Pick one",
          options: [
            { value: "a", label: "Curiosity" },
            { value: "b", label: "Joy" },
          ],
        },
      ],
    },
    { fields: [{ kind: "text", id: "email", label: "Your email" }] },
  ],
  scoring: {
    dimensions: [
      { id: "identity", outcomes: [{ id: "seeking", body: "Discovery" }] },
    ],
  },
};

describe("which text a place in an entry is, and where its translation goes", () => {
  test("a declared text has a place in the translation, by position or by id", () => {
    expect(translationRole(form, ["title"], entry)).toEqual({
      kind: "text",
      target: ["title"],
    });
    expect(translationRole(form, ["steps", 1, "title"], entry)).toEqual({
      kind: "text",
      target: ["steps", 1, "title"],
    });
    expect(
      translationRole(
        form,
        ["steps", 0, "fields", 0, "options", 1, "label"],
        entry,
      ),
    ).toEqual({ kind: "text", target: ["fields", "q1", "options", "b"] });
    expect(
      translationRole(
        form,
        ["scoring", "dimensions", 0, "outcomes", 0, "body"],
        entry,
      ),
    ).toEqual({
      kind: "text",
      target: ["dimensions", "identity", "outcomes", "seeking", "body"],
    });
  });

  test("what leads to texts is a branch; anything else has nothing to translate", () => {
    expect(translationRole(form, ["steps"], entry)).toEqual({
      kind: "branch",
    });
    expect(translationRole(form, ["steps", 0, "fields", 0], entry)).toEqual({
      kind: "branch",
    });
    expect(
      translationRole(form, ["steps", 0, "fields", 0, "id"], entry),
    ).toEqual({ kind: "none" });
    expect(translationRole(form, ["thanks", "showResults"], entry)).toEqual({
      kind: "none",
    });
    expect(translationRole(form, ["notify"], entry)).toEqual({ kind: "none" });
  });

  test("an item without the id its translation is kept by has nothing to translate", () => {
    const unnamed = {
      steps: [{ fields: [{ kind: "text", label: "No id yet" }] }],
    };
    expect(
      translationRole(form, ["steps", 0, "fields", 0, "label"], unnamed),
    ).toEqual({ kind: "none" });
  });
});

test("every text to translate is listed with its place in the translation; empty ones are not", () => {
  expect(
    translatableTexts(form, entry).map(({ original, target }) => [
      original,
      target.join("."),
    ]),
  ).toEqual([
    ["Brand test", "title"],
    ["Thank you", "thanks.title"],
    ["Who you are", "steps.0.title"],
    ["Pick one", "fields.q1.label"],
    ["Your email", "fields.email.label"],
    ["Curiosity", "fields.q1.options.a"],
    ["Joy", "fields.q1.options.b"],
    ["Discovery", "dimensions.identity.outcomes.seeking.body"],
  ]);
});

describe("a translation's text set or cleared in place", () => {
  test("is set at its place, through lists and maps it creates", () => {
    expect(
      withTranslation(
        { title: "品牌" },
        ["fields", "q1", "options", "a"],
        "探索",
      ),
    ).toEqual({ title: "品牌", fields: { q1: { options: { a: "探索" } } } });
    expect(withTranslation(undefined, ["steps", 2, "title"], "第三")).toEqual({
      steps: [{}, {}, { title: "第三" }],
    });
  });

  test("cleared, it goes, and so does whatever it leaves empty", () => {
    const translated = {
      title: "品牌",
      steps: [{ title: "一" }, { title: "二" }],
      fields: { q1: { label: "選" } },
    };
    expect(withTranslation(translated, ["fields", "q1", "label"], "")).toEqual({
      title: "品牌",
      steps: [{ title: "一" }, { title: "二" }],
    });
    // An earlier step holds its place; a trailing empty one goes.
    expect(withTranslation(translated, ["steps", 0, "title"], "")).toEqual({
      title: "品牌",
      steps: [{}, { title: "二" }],
      fields: { q1: { label: "選" } },
    });
    expect(withTranslation(translated, ["steps", 1, "title"], "")).toEqual({
      title: "品牌",
      steps: [{ title: "一" }],
      fields: { q1: { label: "選" } },
    });
    expect(withTranslation({ title: "品牌" }, ["title"], "")).toBeUndefined();
  });

  test("reads back what it keeps", () => {
    expect(
      translationAt({ fields: { q1: { label: "選" } } }, [
        "fields",
        "q1",
        "label",
      ]),
    ).toBe("選");
    expect(translationAt(undefined, ["title"])).toBe("");
  });
});
