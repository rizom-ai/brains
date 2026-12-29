/** @jsxImportSource react */
import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import { Window } from "happy-dom";
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { installDomGlobals, type RestoreGlobals } from "@brains/test-utils";
import { useChatQuestion } from "./use-chat-question";

let restoreGlobals: RestoreGlobals;
let windowInstance: Window;
let root: Root;
let drafts: string[];

beforeEach(() => {
  windowInstance = new Window({ url: "http://brain.test/chat" });
  restoreGlobals = installDomGlobals(windowInstance);
  const container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
  drafts = [];
});

afterEach(async () => {
  await act(async () => root.unmount());
  await windowInstance.happyDOM.abort();
  windowInstance.close();
  restoreGlobals();
});

function Probe(props: {
  question: string | null;
  sessionId: string | null;
}): null {
  useChatQuestion({
    question: props.question,
    sessionId: props.sessionId,
    setDraft: (text) => drafts.push(text),
  });
  return null;
}

async function render(
  question: string | null,
  sessionId: string | null = null,
): Promise<void> {
  await act(async () =>
    root.render(createElement(Probe, { question, sessionId })),
  );
}

describe("a question carried into Chat", () => {
  it("is put in the composer of a new conversation, for the person to send", async () => {
    await render("company field");

    expect(drafts).toEqual(["company field"]);
  });

  it("is put there once, however often Chat redraws", async () => {
    await render("company field");
    await render("company field");

    expect(drafts).toEqual(["company field"]);
  });

  it("is a new question when it changes", async () => {
    await render("company field");
    await render("newsletter");

    expect(drafts).toEqual(["company field", "newsletter"]);
  });

  it("leaves an open conversation's composer alone", async () => {
    await render("company field", "conversation-1");
    await render(null);

    expect(drafts).toEqual([]);
  });
});
