import { describe, expect, it } from "bun:test";
import { createMockShell } from "@brains/plugins/test";
import { createBookPlugins } from "./book-plugins";

describe("the book package's instructions", () => {
  it("grounds answers in the books, cited by siglum and quoted verbatim", async () => {
    const shell = createMockShell();
    const registered = await Promise.all(
      createBookPlugins().map((plugin) => plugin.register(shell)),
    );
    const instructions = registered
      .map((capabilities) => capabilities.instructions ?? "")
      .join("\n");

    expect(instructions).toContain(
      'system_search with scope { kind: "type", entityType: "book-section" }',
    );
    expect(instructions).toContain("by its siglum and its book's title");
    expect(instructions).toContain("verbatim, in the language of the text");
    expect(instructions).toContain("still answer as the author would");
    expect(instructions).toContain(
      "say plainly that no passage addresses it directly",
    );
    expect(instructions).toContain(
      "quote or cite only what a section you found contains",
    );
    expect(instructions).not.toContain("do not address it");
  });

  it("answers in the language the question is asked in, whatever language it quotes", async () => {
    const shell = createMockShell();
    const registered = await Promise.all(
      createBookPlugins().map((plugin) => plugin.register(shell)),
    );
    const instructions = registered
      .map((capabilities) => capabilities.instructions ?? "")
      .join("\n");

    expect(instructions).toContain(
      "Answer in the language of the question's own sentences, or the language it asks for: a question that quotes another language, or names works in it, is not asked in that language.",
    );
  });
});
