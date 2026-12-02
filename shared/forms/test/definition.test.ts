import { describe, expect, it } from "bun:test";
import { isRecord } from "@brains/utils/is-record";
import { z } from "@brains/utils/zod";
import {
  formDefinitionSchema,
  formFields,
  formFrontmatterSchema,
} from "../src";

const minimal = {
  id: "feedback",
  target: "contact-request",
  title: "Tell us",
  steps: [{ fields: [{ kind: "text", id: "name", label: "Name" }] }],
};

describe("a form definition", () => {
  it("fills in what a form leaves out", () => {
    const form = formDefinitionSchema.parse(minimal);
    expect(form.path).toBe("/forms/feedback");
    expect(form.submitLabel).toBe("Send");
    expect(form.notify).toEqual({
      enabled: true,
      title: "New submission: Tell us",
    });
    expect(form.thanks.title).toBe("Thank you");
    expect(formFields(form)).toEqual([
      {
        kind: "text",
        id: "name",
        label: "Name",
        required: false,
        maxLength: 200,
      },
    ]);
  });

  it("bounds each kind of field to what a post can carry", () => {
    const form = formDefinitionSchema.parse({
      ...minimal,
      steps: [
        {
          fields: [
            { kind: "email", id: "email", label: "Email", required: true },
            { kind: "longText", id: "message", label: "Message" },
          ],
        },
      ],
    });
    expect(formFields(form)).toEqual([
      {
        kind: "email",
        id: "email",
        label: "Email",
        required: true,
        maxLength: 254,
      },
      {
        kind: "longText",
        id: "message",
        label: "Message",
        required: false,
        maxLength: 4000,
      },
    ]);
    for (const field of [
      { kind: "email", id: "email", label: "Email", maxLength: 255 },
      { kind: "longText", id: "message", label: "Message", maxLength: 4001 },
      { kind: "text", id: "name", label: "" },
      { kind: "date", id: "when", label: "When" },
    ])
      expect(
        formDefinitionSchema.safeParse({
          ...minimal,
          steps: [{ fields: [field] }],
        }).success,
      ).toBe(false);
  });

  it("refuses the token and honeypot ids, repeated ids and a form without fields", () => {
    for (const steps of [
      [{ fields: [{ kind: "text", id: "token", label: "Token" }] }],
      [{ fields: [{ kind: "text", id: "website", label: "Website" }] }],
      [
        { fields: [{ kind: "text", id: "name", label: "Name" }] },
        { fields: [{ kind: "text", id: "name", label: "Name again" }] },
      ],
      [{ fields: [] }],
      [],
    ])
      expect(
        formDefinitionSchema.safeParse({ ...minimal, steps }).success,
      ).toBe(false);
  });

  it("takes a site path of its own, never another origin's or the thanks page's", () => {
    expect(
      formDefinitionSchema.parse({ ...minimal, path: "/contact" }).path,
    ).toBe("/contact");
    for (const path of [
      "contact",
      "//evil.test/x",
      "/a/../b",
      "/x?y",
      "/",
      "/x/",
    ])
      expect(formDefinitionSchema.safeParse({ ...minimal, path }).success).toBe(
        false,
      );
    for (const id of ["Feedback", "a b", "-x", "x".repeat(65)])
      expect(formDefinitionSchema.safeParse({ ...minimal, id }).success).toBe(
        false,
      );
  });
});

describe("a form's own limits and alert", () => {
  it("takes admission limits of its own, within the policy's bounds, and may send no alert", () => {
    const form = formDefinitionSchema.parse({
      ...minimal,
      limits: { globalSubmissions: 500, networkSubmissions: 20 },
      notify: { enabled: false },
    });
    expect(form.limits).toEqual({
      globalSubmissions: 500,
      networkSubmissions: 20,
    });
    expect(form.notify.enabled).toBe(false);
    for (const limits of [{ globalSubmissions: 0 }, { submissions: 5 }])
      expect(
        formDefinitionSchema.safeParse({ ...minimal, limits }).success,
      ).toBe(false);
  });
});

describe("choice fields", () => {
  const options = [
    { value: "a", label: "Seeking" },
    { value: "b", label: "Play" },
  ];
  it("asks one of a list, or several, each option with a value of its own", () => {
    const form = formDefinitionSchema.parse({
      ...minimal,
      steps: [
        {
          fields: [
            { kind: "choice", id: "q1", label: "One", options, required: true },
            { kind: "choices", id: "q2", label: "Some", options, max: 2 },
          ],
        },
      ],
    });
    expect(formFields(form)).toEqual([
      { kind: "choice", id: "q1", label: "One", options, required: true },
      {
        kind: "choices",
        id: "q2",
        label: "Some",
        options,
        required: false,
        max: 2,
      },
    ]);
    for (const field of [
      { kind: "choice", id: "q1", label: "One", options: [] },
      {
        kind: "choice",
        id: "q1",
        label: "One",
        options: [options[0], options[0]],
      },
      {
        kind: "choice",
        id: "q1",
        label: "One",
        options: [{ value: "A b", label: "x" }],
      },
      { kind: "choices", id: "q2", label: "Some", options, max: 3 },
    ])
      expect(
        formDefinitionSchema.safeParse({
          ...minimal,
          steps: [{ fields: [field] }],
        }).success,
      ).toBe(false);
  });
});

describe("a form's report", () => {
  it("holds the owner's instructions for writing one from each submission", () => {
    expect(formDefinitionSchema.parse(minimal).report).toBeUndefined();
    const form = formDefinitionSchema.parse({
      ...minimal,
      report: { instructions: "  Open with a one-line diagnosis.  " },
    });
    expect(form.report).toEqual({
      instructions: "Open with a one-line diagnosis.",
    });
  });

  it("refuses empty instructions and anything else in the block", () => {
    expect(
      formDefinitionSchema.safeParse({
        ...minimal,
        report: { instructions: " " },
      }).success,
    ).toBe(false);
    expect(
      formDefinitionSchema.safeParse({
        ...minimal,
        report: { instructions: "Write it.", deliver: "send" },
      }).success,
    ).toBe(false);
  });
});

describe("where Studio writes a form's translations", () => {
  const translations = formFrontmatterSchema.shape.translations;
  const declared = z
    .record(z.string(), z.string())
    .parse(translations.meta()?.["studioTranslations"]);

  /** A text placed at a path, through the lists and maps it reaches. */
  function placed(
    node: unknown,
    path: ReadonlyArray<string | number>,
  ): unknown {
    const [segment, ...rest] = path;
    if (segment === undefined) return "text";
    if (typeof segment === "number") {
      const list: unknown[] = Array.isArray(node) ? [...node] : [];
      list[segment] = placed(list[segment], rest);
      return list;
    }
    const record = isRecord(node) ? node : {};
    return { ...record, [segment]: placed(record[segment], rest) };
  }

  /** A translation with a text at every declared place: a position taken
   * by a step's text is its first, an id is "x". */
  function everyText(): unknown {
    return Object.entries(declared).reduce<unknown>(
      (entry, [source, target]) => {
        const captures = [...source.matchAll(/\[([^\]]*)\]/gu)]
          .map(([, inner]) => inner)
          .filter((inner) => inner !== "*")
          .map((inner) => (inner === "" ? 0 : "x"));
        const path = target
          .split(".")
          .map((segment) =>
            segment.startsWith("$")
              ? (captures[Number(segment.slice(1)) - 1] ?? segment)
              : segment,
          );
        return placed(entry, path);
      },
      {},
    );
  }

  it("names texts the form has, each by a path into its own fields", () => {
    const fields = new Set([
      ...Object.keys(formFrontmatterSchema.shape),
      "intro",
    ]);
    for (const source of Object.keys(declared))
      expect(fields.has(source.split(/[.[]/u)[0] ?? "")).toBe(true);
  });

  it("puts each one where the translation keeps it, in the shape it reads", () => {
    const entry = everyText();
    expect(() => translations.parse({ "zh-TW": entry })).not.toThrow();
    expect(entry).toMatchObject({
      title: "text",
      intro: "text",
      thanks: { title: "text", body: "text" },
      steps: [{ title: "text", intro: "text" }],
      fields: { x: { label: "text", options: { x: "text" } } },
      dimensions: { x: { title: "text", outcomes: { x: { title: "text" } } } },
    });
  });
});
