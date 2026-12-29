import { describe, expect, test } from "bun:test";
import { methodMetadataSchema, parseMethodSteps } from "../src";

const fields = {
  title: "Peer review",
  purpose: "Find assumptions before making a decision.",
  version: "0.10",
  maturity: "draft",
} as const;

describe("method metadata", () => {
  test("needs only four fields and keeps the edition as text", () => {
    expect(methodMetadataSchema.parse(fields)).toEqual(fields);
  });

  test.each([
    { title: " " },
    { purpose: "" },
    { version: 0.1 },
    { version: "1" },
    { version: "1.01" },
    { maturity: "published" },
    { audience: [] },
    { audience: ["Teams", "  "] },
    { outputs: [{ name: "Map" }] },
  ])("rejects %j", (invalid) => {
    expect(
      methodMetadataSchema.safeParse({ ...fields, ...invalid }).success,
    ).toBe(false);
  });
});

describe("method steps", () => {
  test("keeps nested Markdown in its step and excludes preparation and limits", () => {
    const instructions = [
      "### Before you ask",
      "",
      "1. Who did you ask?",
      "2. Who answered?",
      "",
      "> ## 7. A quoted example",
      "",
      "- ## 8. A heading inside a list",
      "",
      "```md",
      "## 9. A heading in a worksheet",
      "```",
    ].join("\n");
    const body = [
      "## Prepare\n\nAgree who can read the results.",
      "## 1. Ask **independently**",
      instructions,
      "## 2. Compare routes",
      "| Question | Adviser |\n| --- | --- |\n| | |",
      "## Limits\n\nNo personal ratings.",
    ].join("\n\n");
    expect(parseMethodSteps(body)).toEqual([
      { number: 1, title: "Ask independently", instructions },
      {
        number: 2,
        title: "Compare routes",
        instructions: "| Question | Adviser |\n| --- | --- |\n| | |",
      },
    ]);
  });

  test("one step in any language; keep indentation and CRLF inside it", () => {
    expect(
      parseMethodSteps("## 1. Vergelijk\r\n\r\n    A\r\n    B\r\n"),
    ).toEqual([
      { number: 1, title: "Vergelijk", instructions: "    A\r\n    B" },
    ]);
  });

  test.each([
    ["## Background\n\nOnly prose", "first step"],
    ["```md\n## 1. Example\n\nText\n```", "first step"],
    ["## 1.\n\nText", "title"],
    ["## 1. Empty\n\n## Notes\n\nSupport", "instructions"],
    ["## 2. Later\n\nText", "Expected step 1"],
    ["## 1. A\n\nText\n\n## 1. Again\n\nText", "Expected step 2"],
    ["## 1. A\n\nText\n\n## 3. Gap\n\nText", "Expected step 2"],
    ["## 1. A\n\nText\n\n## Limits\n\n## 2. B\n\nText", "subsection"],
  ])("rejects malformed steps: %s", (body, reason) => {
    expect(() => parseMethodSteps(body)).toThrow(reason);
  });
});
