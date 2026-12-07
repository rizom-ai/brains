/** @jsxImportSource react */
import { describe, expect, test } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";
import { createChatClient } from "@brains/contracts/chat";
import { ChatEmptyState, ChatTurn } from "./studio-chat-thread";

describe("a turn's sources", () => {
  test("name each source and link it to its entry, without its raw record or excerpt", () => {
    const html = renderToStaticMarkup(
      <ChatTurn
        disabled={false}
        client={createChatClient()}
        onAction={async () => {}}
        onApproval={async () => {}}
        message={{
          id: "m1",
          role: "assistant",
          content: "Answer.",
          timestamp: "2026-10-12T00:00:00.000Z",
          cards: [
            {
              kind: "sources",
              id: "sources:tool-results",
              title: "Retrieved sources",
              sources: [
                {
                  id: "book-section:ecce-homo:00008-3",
                  title: "EH-Weise-3",
                  source: "book-section",
                  entityType: "book-section",
                  entityId: "ecce-homo:00008-3",
                  url: "https://friedrich.rizom.ai/books/ecce-homo/8",
                  excerpt: "… der tiefste Einwand …",
                  provenance: { toolName: "system_search", score: 0.8 },
                },
              ],
            },
          ],
        }}
      />,
    );

    // A cited entry opens in Studio, not on the public site.
    expect(html).toMatch(/href="[^"]*\/entities\/book-section\/[^"]+"/);
    expect(html).not.toContain("friedrich.rizom.ai");
    expect(html).toContain(">EH-Weise-3</a>");
    expect(html).toContain("book-section");
    expect(html).not.toContain("Source details");
    expect(html).not.toContain("provenance");
    expect(html).not.toContain("der tiefste Einwand");
  });
});

describe("an approval card", () => {
  function renderApproval(
    state: "approval-requested" | "output-available",
  ): string {
    return renderToStaticMarkup(
      <ChatTurn
        disabled={false}
        client={createChatClient()}
        onAction={async () => {}}
        onApproval={async () => {}}
        message={{
          id: "m2",
          role: "assistant",
          content: "Confirmation required.",
          timestamp: "2026-10-31T00:00:00.000Z",
          cards: [
            {
              kind: "tool-approval",
              id: "approval:call-1",
              toolName: "system_create",
              summary: "Save 2 uploaded files?",
              completionSummary: 'Saved 2 uploaded files: note "Harbor Log".',
              state,
            },
          ],
        }}
      />,
    );
  }

  test("does not say what was saved while it waits for approval", () => {
    const html = renderApproval("approval-requested");
    expect(html).toContain("Save 2 uploaded files?");
    expect(html).not.toContain("Saved 2 uploaded files");
  });

  test("says what was saved once the action completed", () => {
    expect(renderApproval("output-available")).toContain(
      "Saved 2 uploaded files",
    );
  });
});

describe("a new conversation", () => {
  test("offers ways to start that fill the composer", () => {
    const html = renderToStaticMarkup(
      <ChatEmptyState
        starters={["What did I publish last month?"]}
        onStart={() => {}}
      />,
    );
    expect(html).toContain("data-studio-chat-starters");
    expect(html).toContain(">What did I publish last month?</button>");
  });
});

describe("a source from another brain", () => {
  test("names that brain and opens on it", () => {
    const html = renderToStaticMarkup(
      <ChatTurn
        disabled={false}
        client={createChatClient()}
        onAction={async () => {}}
        onApproval={async () => {}}
        message={{
          id: "m2",
          role: "assistant",
          content: "Peer Brain says so.",
          timestamp: "2026-11-28T00:00:00.000Z",
          cards: [
            {
              kind: "sources",
              id: "sources:network",
              sources: [
                {
                  id: "post:commons",
                  title: "Data Commons Basics",
                  source: "post",
                  entityType: "post",
                  entityId: "commons",
                  url: "https://peer.test/posts/commons",
                  brain: { name: "Peer Brain", url: "https://peer.test" },
                },
              ],
            },
          ],
        }}
      />,
    );
    expect(html).toContain('href="https://peer.test/posts/commons"');
    expect(html).not.toContain("/entities/post/commons");
    expect(html).toContain("Peer Brain</span>");
  });
});

describe("a source by another brain's address, without a page", () => {
  test("opens through that address, named by its brain, never into this Studio", () => {
    const html = renderToStaticMarkup(
      <ChatTurn
        disabled={false}
        client={createChatClient()}
        onAction={async () => {}}
        onApproval={async () => {}}
        message={{
          id: "m3",
          role: "assistant",
          content: "The peer says so.",
          timestamp: "2026-12-07T00:00:00.000Z",
          cards: [
            {
              kind: "sources",
              id: "sources:tool-results",
              sources: [
                {
                  id: "post:commons",
                  title: "Data Commons Basics",
                  source: "post",
                  entityType: "post",
                  entityId: "commons",
                  address: "@peer.test/post/commons",
                },
              ],
            },
          ],
        }}
      />,
    );
    expect(html).toContain(
      'data-studio-chat-source-address="@peer.test/post/commons"',
    );
    expect(html).toContain(">Data Commons Basics</button>");
    expect(html).not.toContain("/entities/post/commons");
    expect(html).toContain("@peer.test</span>");
  });
});
