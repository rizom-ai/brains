/** @jsxImportSource react */
import { describe, expect, test } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";
import { createChatClient } from "@brains/contracts/chat";
import { resolvedApprovalRequests } from "./chat-workspace-model";
import { ChatEmptyState, ChatTurn } from "./studio-chat-thread";
import { ChatActivity, ChatRunStatus } from "./studio-chat-activity";

describe("review activity", () => {
  for (const [toolName, label, name, running] of [
    ["playbook_manage", "playbook", "Progress check", "Checking progress"],
    [
      "unified-inbox_list",
      "unified inbox list",
      "Inbox items",
      "Reading the Inbox",
    ],
    [
      "action-board_list",
      "action board list",
      "Board cards",
      "Checking Board cards",
    ],
    [
      "opportunity-agenda_list",
      "opportunity agenda list",
      "Opportunities",
      "Checking opportunities",
    ],
    ["system_get", "get", "Entry lookup", "Reading an entry"],
  ] as const) {
    test(`${toolName} describes the same work live and after reload`, () => {
      const events = [
        {
          type: "data-status",
          data: { status: "tool-running", toolName, label },
        },
      ] as const;
      const live = renderToStaticMarkup(
        <ChatRunStatus events={events} writing={false} />,
      );
      expect(live).toContain(running);
      expect(
        renderToStaticMarkup(<ChatActivity events={events} live />),
      ).toContain(`Running · ${name}`);
      const history = renderToStaticMarkup(
        <ChatTurn
          disabled={false}
          client={createChatClient()}
          onAction={async () => {}}
          onApproval={async () => {}}
          message={{
            id: "m",
            role: "assistant",
            content: "Not yet.",
            toolCalls: [{ toolName, ok: true }],
          }}
        />,
      );
      expect(history).toContain(`Activity: ${name} · 1 update`);
      expect(history).toContain(`Completed · ${name}`);
      expect(history).not.toContain(toolName);
    });
  }

  test("keeps failed checks visible and does not collapse unrelated tools", () => {
    const html = renderToStaticMarkup(
      <ChatActivity
        live={false}
        events={[
          {
            type: "data-status",
            data: {
              status: "tool-running",
              toolName: "playbook_manage",
              label: "playbook",
            },
          },
          {
            type: "data-status",
            data: {
              status: "tool-failed",
              toolName: "playbook_manage",
              error: "Unavailable",
            },
          },
          {
            type: "data-status",
            data: {
              status: "tool-awaiting-approval",
              toolName: "action-board_act",
              label: "Deadline change",
            },
          },
        ]}
      />,
    );
    expect(html).toContain(
      "Progress check, Deadline change · 3 updates · Includes failures",
    );
    expect(html).toContain("Failed · Progress check");
    expect(html).toContain("Unavailable");
    expect(html).toContain("Needs approval · Deadline change");
  });
});

describe("peer message review", () => {
  test("a decision awaiting its result does not count as a receipt", () => {
    const request = {
      kind: "tool-approval",
      id: "review",
      toolName: "agent_call",
      state: "approval-requested",
      summary: "Send to a.example?",
    } as const;
    const resolved = resolvedApprovalRequests([
      {
        id: "turn",
        role: "assistant",
        content: "Review",
        cards: [
          { ...request, state: "output-available" },
          request,
          { ...request, state: "approval-responded" },
        ],
      },
    ]);
    expect(resolved.has(request)).toBe(false);
  });

  test("shows unformatted text and recipient before Send and removes resolved controls", () => {
    const render = (resolved: boolean, message?: string): string => {
      const request = {
        kind: "tool-approval",
        id: "review",
        toolName: "network_ask",
        summary: "Send to a.example, b.example?",
        state: "approval-requested",
        input: { message },
      } as const;
      const turn = {
        id: "m",
        role: "assistant" as const,
        content: "Review",
        cards: [request],
      };
      return renderToStaticMarkup(
        <ChatTurn
          resolvedApprovals={resolvedApprovalRequests(
            resolved
              ? [
                  turn,
                  {
                    ...turn,
                    id: "result",
                    cards: [{ ...request, state: "output-denied" }],
                  },
                ]
              : [turn],
          )}
          disabled={false}
          client={createChatClient()}
          onAction={async () => {}}
          onApproval={async () => {}}
          message={turn}
        />,
      );
    };
    const html = render(false, "**Hello**\n<em>there</em>");
    expect(html).toContain("a.example, b.example");
    expect(html).toContain("**Hello**\n&lt;em&gt;there&lt;/em&gt;");
    expect(html).not.toContain("<details");
    expect(html).toContain(">Send</button>");
    expect(render(false)).toContain("Cannot show the full message");
    expect(render(true, "Old")).not.toContain(">Send</button>");
  });
});

describe("a turn's sources", () => {
  test("links the original entry and shows a short excerpt without raw provenance", () => {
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
    expect(html).toContain("der tiefste Einwand");
    expect(html).not.toContain("Read excerpt");
    expect(html).not.toContain("aria-expanded");
  });
});

describe("inline citations", () => {
  function render(
    content: string,
    extra = false,
    page = "https://peer.test/posts/orchard",
  ): string {
    return renderToStaticMarkup(
      <ChatTurn
        disabled={false}
        client={createChatClient()}
        onAction={async () => {}}
        onApproval={async () => {}}
        message={{
          id: "reply",
          role: "assistant",
          content,
          timestamp: "2026-10-12T00:00:00.000Z",
          cards: [
            {
              kind: "sources",
              id: "sources:tool-results",
              sources: [
                {
                  id: "note:rota",
                  source: "note",
                  title: "Saturday hours",
                  entityType: "note",
                  entityId: "rota",
                },
                {
                  id: "@peer.test/post/orchard",
                  address: "@peer.test/post/orchard",
                  source: "post",
                  title: "The orchard",
                  entityType: "post",
                  entityId: "orchard",
                  url: page,
                },
                ...(extra
                  ? [
                      {
                        id: "@peer.test/post/rota",
                        address: "@peer.test/post/rota",
                        source: "post",
                        title: "Other rota",
                        entityType: "post",
                        entityId: "rota",
                      },
                    ]
                  : []),
              ],
            },
          ],
        }}
      />,
    );
  }

  test("opens bare record IDs and fragment citations just like their source cards", () => {
    const html = render("[Read the note](rota) and [the decision](#rota).");
    expect(html.match(/href="[^"]*\/entities\/note\/rota"/g)).toHaveLength(3);
    expect(html).not.toContain("[blocked]");
    expect(html).not.toContain('href="#rota"');
  });

  test("resolves a typed record reference only for the cited type and ID", () => {
    const html = render("[Saturday hours](entityType:note,id:rota)", true);
    expect(html.match(/href="[^"]*\/entities\/note\/rota"/g)).toHaveLength(2);
    expect(html).not.toContain("[blocked]");
    const other = render(
      "[wrong type](entityType:post,id:rota) and [wrong ID](entityType:note,id:other)",
    );
    expect(other.match(/href="[^"]*\/entities\/note\/rota"/g)).toHaveLength(1);
    expect(other).not.toContain('href="entityType:');
  });

  test("corrects peer URL text and destination but not code or unrelated sites", () => {
    const html = render(
      "[https://peer.test/orchard](https://peer.test/orchard) and [another](https://other.test/orchard), `https://peer.test/orchard`",
    );
    expect(
      html.match(/href="https:\/\/peer.test\/posts\/orchard"/g),
    ).toHaveLength(2);
    expect(html).toContain(">https://peer.test/posts/orchard</a>");
    expect(html).toContain('href="https://other.test/orchard"');
    expect(html).toContain(">https://peer.test/orchard</code>");
  });

  test("does not redirect an inline peer link to another origin or reuse a previous answer's route", () => {
    const answer = "[the post](https://peer.test/orchard)";
    const html = render(answer, false, "https://elsewhere.test/posts/orchard");
    expect(html).not.toContain('href="https://peer.test/');
    // The original attributed card remains, with no second link in the prose.
    expect(html.match(/href="https:\/\/elsewhere.test\//g)).toHaveLength(1);
    expect(
      render(answer, false, "https://peer.test/articles/orchard").match(
        /href="https:\/\/peer.test\/articles\/orchard"/g,
      ),
    ).toHaveLength(2);
  });

  test("never guesses between two entries or invents a page for an address", () => {
    const html = render(
      "[see](#rota) and [remote](https://peer.test/rota)",
      true,
    );
    expect(html.match(/href="[^"]*\/entities\/note\/rota"/g)).toHaveLength(1);
    expect(html).not.toContain("https://peer.test/rota");
    expect(html).toContain("Other rota");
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
