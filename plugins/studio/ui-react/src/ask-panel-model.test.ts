import { describe, expect, it } from "bun:test";
import {
  ASK_STARTERS,
  askFields,
  askPlaceholder,
  peerAnswerCards,
  peerAnswerError,
  peerPassage,
  replacePassage,
  pageQuery,
} from "./ask-panel-model";

const body = "One. The usual reason is privacy. Three.";
const selection = { from: 5, to: 33, text: "The usual reason is privacy." };
const passage = { ...selection, body };

// Replace selection changes only the draft, and only what was selected.
describe("replacing the passage a question was about", () => {
  it("replaces it where it still stands", () => {
    expect(replacePassage(body, passage, "Privacy is the excuse.")).toBe(
      "One. Privacy is the excuse. Three.",
    );
  });

  it("finds it once the text around it has changed", () => {
    expect(
      replacePassage(`Zero. ${body}`, passage, "Privacy is the excuse."),
    ).toBe("Zero. One. Privacy is the excuse. Three.");
    expect(
      replacePassage(`Zero. ${body} Four.`, passage, "Privacy is the excuse."),
    ).toBe("Zero. One. Privacy is the excuse. Three. Four.");
  });

  it("refuses when it is gone, or cannot be told from another", () => {
    expect(replacePassage("Rewritten.", passage, "x")).toBeNull();
    const twice = `${body} ${selection.text}`;
    expect(
      replacePassage(
        `One.${selection.text} Three.`,
        { ...selection, body: twice },
        "x",
      ),
    ).toBeNull();
    expect(replacePassage(`Zero. ${twice} Four.`, passage, "x")).toBeNull();
  });
});

describe("what an answer may fill", () => {
  const descriptors = [
    { name: "title", label: "Title", widget: "string" },
    { name: "excerpt", label: "Excerpt", widget: "text" },
    { name: "status", label: "Status", widget: "select" },
    { name: "token", label: "Token", widget: "string", secret: true as const },
  ];

  it("offers the entry's text fields, its body and the selection", () => {
    expect(askFields(descriptors)).toEqual([
      { name: "title", label: "Title" },
      { name: "excerpt", label: "Excerpt" },
      { name: "body", label: "Body" },
      { name: "selection", label: "Selection" },
    ]);
  });
});

describe("asking a connected brain", () => {
  it("sends the selection, or the post when nothing is selected", () => {
    expect(peerPassage(body, selection)).toBe(selection.text);
    expect(peerPassage(body, null)).toBe(body);
    expect(peerPassage("x".repeat(8_000), null)).toHaveLength(8_000);
  });

  it("never sends a truncated selection or body", () => {
    const text = "x".repeat(8_001);
    expect(peerPassage(text, null)).toBeNull();
    expect(peerPassage(text, { from: 0, to: text.length, text })).toBeNull();
    expect(peerPassage(text, selection)).toBe(selection.text);
  });

  it("only accepts nonempty, completed answers as proposed text", () => {
    const reply = { response: "Please try again.", sources: [] };
    for (const state of [
      "failed",
      "input-required",
      "canceled",
      "working",
      "unknown",
    ]) {
      expect(peerAnswerError({ ...reply, state })).toBe(reply.response);
    }
    expect(peerAnswerError({ ...reply, state: "completed" })).toBeNull();
    expect(
      peerAnswerError({ ...reply, state: "completed", response: "  \n" }),
    ).toBe("No completed answer was received.");
  });

  it("keeps the peer's sources attached without mistaking a remote ID for a local one", () => {
    const answer = {
      state: "completed",
      response: "See the guide.",
      sources: [],
    };
    expect(peerAnswerCards(answer, "Docs")).toEqual([]);
    const source = {
      id: "post:guide",
      source: "entity",
      entityType: "post",
      entityId: "guide",
    };
    const linked = {
      ...source,
      address: "@docs.example/post/guide",
      url: "https://docs.example/articles/guide",
    };
    const cards = peerAnswerCards(
      { ...answer, sources: [linked, source] },
      "Docs",
    );
    expect(cards).toMatchObject([
      {
        kind: "sources",
        sources: [linked, { ...source, brain: { name: "Docs" } }],
      },
    ]);
    for (const url of [
      "/studio/entities/post/guide",
      "http://docs.example/guide",
      "https://secret@docs.example/guide",
      "javascript:alert(1)",
    ]) {
      const [card] = peerAnswerCards(
        { ...answer, sources: [{ ...linked, url }] },
        "Docs",
      );
      expect(card).toMatchObject({
        kind: "sources",
        sources: [{ address: linked.address, url: undefined }],
      });
    }
  });
});

describe("the composer", () => {
  it("says who is asked and about what", () => {
    expect(
      askPlaceholder({ who: null, selected: false, typeLabel: "post" }),
    ).toBe("Ask about this post…");
    expect(
      askPlaceholder({ who: "City Pulse", selected: true, typeLabel: "post" }),
    ).toBe("Ask City Pulse about the selection…");
  });

  it("keeps the rewrite bar's presets as starters", () => {
    expect(ASK_STARTERS.map((starter) => starter.label)).toEqual([
      "Review",
      "Fact-check",
      "Related",
      "Rewrite",
    ]);
  });
});

it("carries a page's filters, and nothing that is not one", () => {
  expect(
    pageQuery({ assigned: "me", offset: 20, card: undefined, project: "" }),
  ).toEqual({ assigned: "me", offset: "20" });
  expect(pageQuery({ trackSummary: "x".repeat(501) })).toEqual({});
});
