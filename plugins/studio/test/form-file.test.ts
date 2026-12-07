import { describe, expect, test } from "bun:test";
import type { FormFileRequest } from "../src/form-file-contract";
import { handleFormFile, type FormFileContext } from "../src/form-file";

const table: FormFileRequest["table"] = {
  noun: "result texts",
  cell: "text",
  language: "zh-TW",
  columns: [{ key: "text", label: "Text" }],
  rows: [
    {
      key: "brand/seeking",
      labels: ["Brand type", "The Cartographer"],
      cells: { text: "Discovery." },
    },
    {
      key: "brand/care",
      labels: ["Brand type", "The Innkeeper"],
      cells: { text: "" },
    },
  ],
};

const post = (body: unknown): Request =>
  new Request("https://brain.test/studio/api/form-file", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });

function contextAnswering(answer: unknown): {
  context: FormFileContext;
  prompts: string[];
} {
  const prompts: string[] = [];
  const generateObject: FormFileContext["ai"]["generateObject"] = async (
    prompt,
    schema,
  ) => {
    prompts.push(prompt);
    return {
      object: schema.parse(answer),
      usage: { promptTokens: 0, completionTokens: 0, totalTokens: 0 },
    };
  };
  return { prompts, context: { ai: { generateObject } } };
}

describe("reading an owner's own file into a form's table", () => {
  test("gives the brain the table with its keys, the language and the file", async () => {
    const { context, prompts } = contextAnswering({
      placed: [],
      notPlaced: [],
    });
    await handleFormFile(
      context,
      post({
        file: { name: "Results Map.csv", text: "製圖者,探索。" },
        table,
      }),
    );
    const prompt = prompts[0] ?? "";
    expect(prompt).toContain("brand/seeking");
    expect(prompt).toContain("The Cartographer");
    expect(prompt).toContain("zh-TW");
    expect(prompt).toContain("製圖者,探索。");
  });

  test("returns what the brain placed, and moves placements without a cell to not placed", async () => {
    const { context } = contextAnswering({
      placed: [
        { row: "brand/care", column: "text", value: "照顧。" },
        { row: "brand/lost", column: "text", value: "迷路。" },
        { row: "brand/seeking", column: "body", value: "探索。" },
      ],
      notPlaced: [{ text: "Notes for Becca", why: "Not a result text." }],
    });
    const response = await handleFormFile(
      context,
      post({ file: { name: "map.csv", text: "..." }, table }),
    );
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      placed: [{ row: "brand/care", column: "text", value: "照顧。" }],
      notPlaced: [
        { text: "Notes for Becca", why: "Not a result text." },
        {
          text: "迷路。",
          why: 'The brain put this in row "brand/lost", column "text", which the table does not have.',
        },
        {
          text: "探索。",
          why: 'The brain put this in row "brand/seeking", column "body", which the table does not have.',
        },
      ],
    });
  });

  test("refuses a request without a file or a table", async () => {
    const { context, prompts } = contextAnswering({
      placed: [],
      notPlaced: [],
    });
    const response = await handleFormFile(
      context,
      post({ file: { name: "empty.csv", text: "  " }, table }),
    );
    expect(response.status).toBe(400);
    expect(prompts).toEqual([]);
  });

  test("says so when the brain cannot read it", async () => {
    const context: FormFileContext = {
      ai: {
        generateObject: async () => {
          throw new Error("model down");
        },
      },
    };
    const response = await handleFormFile(
      context,
      post({ file: { name: "map.csv", text: "a,b" }, table }),
    );
    expect(response.status).toBe(502);
    expect(await response.json()).toEqual({
      error: "The brain could not read map.csv. Try again in a moment.",
    });
  });
});
