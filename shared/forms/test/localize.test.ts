import { describe, expect, it } from "bun:test";
import { hasTranslatableFields } from "@brains/utils/translatable";
import {
  FORM_COPY,
  formCopyFor,
  formDefinitionSchema,
  formSitePages,
  formVersionsOf,
  legacyFormVersions,
  localizeForm,
} from "../src";
import { formObjectSchema } from "../src/definition";

const options = [
  { value: "a", label: "Seeking" },
  { value: "b", label: "Play" },
];
const input = {
  id: "brand-test",
  target: "quiz-result",
  path: "/brand-test",
  title: "Brand test",
  intro: "Twenty-four questions.",
  submitLabel: "See my result",
  thanks: { title: "Your result", body: "Thanks." },
  steps: [
    {
      id: "identity",
      title: "Identity",
      fields: [{ kind: "choice", id: "q1", label: "Who are you?", options }],
    },
  ],
  scoring: {
    dimensions: [
      {
        id: "identity",
        title: "Identity",
        outcomes: [{ id: "seeking", title: "Seeking", body: "Ahead." }],
      },
    ],
  },
};
/** The form's language version in zh-TW: its shape, only translated text. */
const zhTW = {
  title: "品牌測驗",
  intro: "二十四個問題。",
  submitLabel: "看我的結果",
  thanks: { title: "你的結果" },
  steps: [
    {
      id: "identity",
      title: "認同",
      fields: [
        {
          id: "q1",
          label: "你是誰？",
          options: [{ value: "a", label: "探索" }],
        },
      ],
    },
  ],
  scoring: {
    dimensions: [
      {
        id: "identity",
        title: "認同",
        outcomes: [{ id: "seeking", title: "探索", body: "向前。" }],
      },
    ],
  },
};

describe("a form's translatable texts", () => {
  it("are marked on its schema", () => {
    expect(hasTranslatableFields(formObjectSchema)).toBe(true);
  });
});

describe("a form in another language", () => {
  it("lives under the language's path, its version's words in that language and the rest as written", () => {
    const form = formDefinitionSchema.parse(input);
    const zh = localizeForm(form, "zh-TW", zhTW);
    expect(zh).toMatchObject({
      id: "brand-test",
      path: "/zh-tw/brand-test",
      title: "品牌測驗",
      pageTitle: "品牌測驗",
      intro: "二十四個問題。",
      submitLabel: "看我的結果",
      thanks: { title: "你的結果", body: "Thanks." },
      steps: [
        {
          id: "identity",
          title: "認同",
          fields: [
            {
              id: "q1",
              label: "你是誰？",
              options: [
                { value: "a", label: "探索" },
                { value: "b", label: "Play" },
              ],
            },
          ],
        },
      ],
      scoring: {
        dimensions: [
          {
            id: "identity",
            title: "認同",
            outcomes: [{ id: "seeking", title: "探索", body: "向前。" }],
          },
        ],
      },
    });
  });

  it("keeps a page title of its own, and gives one only when the version names one", () => {
    const form = formDefinitionSchema.parse({ ...input, pageTitle: "Test" });
    expect(localizeForm(form, "zh-TW", zhTW).pageTitle).toBe("Test");
    expect(
      localizeForm(form, "zh-TW", { ...zhTW, pageTitle: "測驗" }).pageTitle,
    ).toBe("測驗");
  });

  it("says what the engine says in the page's language, English otherwise", () => {
    expect(formCopyFor(undefined)).toBe(FORM_COPY);
    expect(formCopyFor("fr")).toBe(FORM_COPY);
    expect(formCopyFor("zh-tw").steps.next).not.toBe(FORM_COPY.steps.next);
    expect(formCopyFor("zh-TW").fields.choose("問題")).toContain("問題");
  });
});

describe("a form's old translations block", () => {
  const legacy = {
    ...input,
    steps: [{ ...input.steps[0], id: undefined }],
    translations: {
      "zh-TW": {
        title: "品牌測驗",
        intro: "二十四個問題。",
        submitLabel: "看我的結果",
        thanks: { title: "你的結果" },
        steps: [{ title: "認同" }],
        fields: { q1: { label: "你是誰？", options: { a: "探索" } } },
        dimensions: {
          identity: {
            title: "認同",
            outcomes: { seeking: { title: "探索", body: "向前。" } },
          },
        },
      },
    },
  };

  it("reads as language versions, steps by the ids their places give them", () => {
    const form = formDefinitionSchema.parse(legacy);
    expect(form.steps[0]?.id).toBe("step-1");
    expect(legacyFormVersions(form)).toEqual({
      "zh-TW": {
        ...zhTW,
        steps: [{ ...zhTW.steps[0], id: "step-1" }],
      },
    });
  });

  it("gives way to a version stored for the same language", () => {
    const form = formDefinitionSchema.parse(legacy);
    const stored = { "zh-TW": { title: "新的" }, fr: { title: "Test" } };
    expect(formVersionsOf(form, stored)).toEqual(stored);
    expect(Object.keys(formVersionsOf(form, {}))).toEqual(["zh-TW"]);
  });
});

describe("a translated form's pages on the site", () => {
  it("are built in each language it has a version in, titled in it", () => {
    const form = formDefinitionSchema.parse(input);
    expect(formSitePages(form, "quiz", { "zh-TW": zhTW })).toEqual([
      expect.objectContaining({
        id: "brand-test",
        path: "/brand-test",
        title: "Brand test",
        languages: ["zh-TW"],
        translations: { "zh-TW": { title: "品牌測驗" } },
      }),
      expect.objectContaining({
        id: "brand-test-thanks",
        path: "/brand-test/thanks",
        title: "Your result",
        languages: ["zh-TW"],
        translations: { "zh-TW": { title: "你的結果" } },
      }),
    ]);
    expect(formSitePages(form, "quiz", {})[0]).not.toHaveProperty("languages");
  });

  it("has no thanks page when its posts open a page of their own", () => {
    const form = formDefinitionSchema.parse(input);
    expect(
      formSitePages(form, "quiz", {}, { thanks: false }).map(({ id }) => id),
    ).toEqual(["brand-test"]);
  });
});
