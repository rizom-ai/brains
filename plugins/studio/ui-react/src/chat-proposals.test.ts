import { describe, expect, it } from "bun:test";
import { splitProposals } from "./chat-proposals";

// An answer beside an open entry can write text for its fields.
describe("text in an answer for the open entry", () => {
  const fields = [
    { name: "excerpt", label: "Excerpt" },
    { name: "body", label: "Body" },
  ];

  it("takes each proposal out of the prose, for its own field", () => {
    expect(
      splitProposals(
        "Here is one.\n\n```proposal excerpt\nA commons starts with provenance.\n```\n\nThe argument holds.",
        fields,
      ),
    ).toEqual({
      prose: "Here is one.\n\nThe argument holds.",
      proposals: [
        {
          kind: "proposal",
          field: "excerpt",
          label: "Excerpt",
          text: "A commons starts with provenance.",
        },
      ],
    });
  });

  it("tells a change that was asked for from a proposal", () => {
    expect(
      splitProposals(
        [
          "Done.",
          "```change excerpt",
          "Shorter.",
          "```",
          "```edit body",
          "The lanterns go out at eleven.",
          "=== becomes ===",
          "The lanterns go out at ten.",
          "",
          "Bring a coat.",
          "```",
        ].join("\n"),
        fields,
      ),
    ).toEqual({
      prose: "Done.",
      proposals: [
        {
          kind: "change",
          field: "excerpt",
          label: "Excerpt",
          text: "Shorter.",
        },
        {
          kind: "edit",
          field: "body",
          label: "Body",
          from: "The lanterns go out at eleven.",
          text: "The lanterns go out at ten.\n\nBring a coat.",
        },
      ],
    });
  });

  it("never takes a passage for the whole field, whatever the block is called", () => {
    const passage = "At eleven.\n=== becomes ===\nAt ten.";
    const { proposals } = splitProposals(
      `\`\`\`proposal body\n${passage}\n\`\`\`\n\`\`\`change body\n${passage}\n\`\`\``,
      fields,
    );
    expect(proposals).toMatchObject([
      { kind: "proposal", from: "At eleven.", text: "At ten." },
      { kind: "edit", from: "At eleven.", text: "At ten." },
    ]);
  });

  it("reads an edit without a replacement as taking the passage out", () => {
    const { proposals } = splitProposals(
      "```edit body\nAnd coffee.\n=== becomes ===\n```",
      fields,
    );
    expect(proposals).toMatchObject([{ from: "And coffee.", text: "" }]);
  });

  it("keeps code that is part of the text", () => {
    const body = "Run it:\n\n```sh\nbun start\n```\n\nThen look.";
    expect(
      splitProposals(`\`\`\`change body\n${body}\n\`\`\`\nDone.`, fields),
    ).toMatchObject({ prose: "Done.", proposals: [{ text: body }] });
    const plain = "Run it:\n\n```\nbun start\n```\n\nThen look.";
    expect(
      splitProposals(`\`\`\`\`change body\n${plain}\n\`\`\`\`\nDone.`, fields),
    ).toMatchObject({ prose: "Done.", proposals: [{ text: plain }] });
  });

  it("leaves other code, and text for fields the entry lacks, as written", () => {
    const content =
      "```ts\nconst x = 1;\n```\n\n```proposal cover\nnope\n```\n\n```edit body\nNo replacement.\n```";
    expect(splitProposals(content, fields)).toEqual({
      prose: content,
      proposals: [],
    });
  });

  it("keeps text that is still streaming in the prose until it closes", () => {
    const content = "Draft:\n\n```proposal body\nHalf a para";
    expect(splitProposals(content, fields)).toEqual({
      prose: content,
      proposals: [],
    });
  });
});
