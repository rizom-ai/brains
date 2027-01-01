/** @jsxImportSource react */
import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import { act } from "react";
import { StudioChatDraftStore } from "./studio-chat-drafts";
import { studioChatDraftKey } from "./studio-chat-draft-key";
import {
  type StudioChatFixture,
  createStudioChatFixture,
  click,
  waitForSessions,
} from "./studio-chat-fixture";

let fixture: StudioChatFixture;
beforeEach(() => {
  fixture = createStudioChatFixture();
});
afterEach(() => fixture.close());

describe("Studio Chat messages and actions", () => {
  it("batches only explicitly selected approvals after a separate confirmation", async () => {
    const transport = fixture.chatFetch;
    const sends: string[] = [];
    fixture.chatFetch = async (input, init): Promise<Response> => {
      if (String(input).startsWith("/api/chat/messages?"))
        return Response.json({
          messages: [
            {
              id: "m",
              role: "assistant",
              content: "Proposals",
              cards: ["first", "second", "third"].map((id) => ({
                id,
                kind: "tool-approval",
                state: "approval-requested",
                toolName: "system_create",
                summary: `Create ${id}`,
                ...(id === "first"
                  ? { playbookLabel: "Save for “Meeting handoff”" }
                  : {}),
              })),
            },
          ],
        });
      if (String(input) === "/api/chat") {
        sends.push(String(init?.body));
        return new Response('data: {"type":"finish"}\n\n');
      }
      return transport(input, init);
    };
    await fixture.mountChat(new StudioChatDraftStore());
    const choose = (text: string): void =>
      click(
        [...document.querySelectorAll("button")].find(
          (button) => button.textContent === text,
        ),
        text,
      );
    choose("Review together");
    await fixture.settle();
    const options = document.querySelectorAll(
      '[role="dialog"] input[type="checkbox"]',
    );
    expect(options).toHaveLength(3);
    expect(document.querySelector('[role="dialog"]')?.textContent).toContain(
      "Batch approval saves without advancing a guide.",
    );
    click(options[0], "first");
    click(options[2], "third");
    choose("Approve selected");
    await fixture.settle();
    expect(sends).toEqual([]);
    choose("Confirm approval · 2");
    await fixture.settle();
    expect(sends).toHaveLength(1);
    expect(sends[0]).toContain("first");
    expect(sends[0]).toContain("third");
    expect(sends[0]).not.toContain("second");
    expect(sends[0]).not.toContain("forPlaybook");
  });

  it("restores a personal draft and saves edits against the remote revision", async () => {
    const host = document.createElement("div");
    host.setAttribute("data-studio-root", "");
    host.setAttribute("data-studio-principal-id", "account");
    document.body.append(host);
    const transport = fixture.chatFetch;
    const writes: string[] = [];
    fixture.chatFetch = async (input, init): Promise<Response> => {
      if (String(input) !== "/api/chat/continuity")
        return transport(input, init);
      const body = String(init?.body);
      const writing = body.includes('"draft"');
      if (writing) writes.push(body);
      return Response.json({
        since: 1,
        pins: [],
        read: [],
        conflict: false,
        draft: {
          revision: writing ? "2" : "1",
          text: writing ? "Edited" : "Remote draft",
        },
      });
    };
    const store = new StudioChatDraftStore();
    await fixture.mountChat(store);
    const key = studioChatDraftKey("/api/chat", "conversation-1");
    expect(store.read(key).text).toBe("Remote draft");
    await act(async () => {
      store.update(key, { text: "Edited" });
      window.dispatchEvent(new window.Event("focus"));
    });
    expect(writes).toHaveLength(1);
    expect(writes[0]).toContain('"expectedUserId":"account"');
    expect(writes[0]).toContain('"revision":"1"');
    expect(writes[0]).toContain("Edited");
  });

  it("does not restore sent text after losing a write response and clearing the composer", async () => {
    const host = document.createElement("div");
    host.setAttribute("data-studio-root", "");
    host.setAttribute("data-studio-principal-id", "account");
    document.body.append(host);
    const previous = fixture.chatFetch;
    let dropped = false;
    fixture.chatFetch = async (input, init): Promise<Response> => {
      if (String(input) !== "/api/chat/continuity")
        return previous(input, init);
      const body = String(init?.body);
      if (body.includes('"canvas"'))
        return Response.json({ value: null, revision: "", conflict: false });
      if (body.includes('"draft"') && !dropped) {
        dropped = true;
        throw new TypeError("response dropped");
      }
      return Response.json({
        since: 1,
        pins: [],
        read: [],
        conflict: dropped && body.includes('"draft"'),
        draft: dropped
          ? { revision: "new", text: "Just sent" }
          : { revision: "old", text: "" },
      });
    };
    const store = new StudioChatDraftStore();
    await fixture.mountChat(store);
    const key = studioChatDraftKey("/api/chat", "conversation-1");
    await act(async () => {
      store.update(key, { text: "Just sent" });
      window.dispatchEvent(new window.Event("focus"));
    });
    await act(async () => {
      store.update(key, { text: "" });
      window.dispatchEvent(new window.Event("online"));
    });
    expect(store.read(key).text).toBe("");
    expect(document.body.textContent).toContain(
      "Draft changed on another device",
    );
  });

  it("asks before restoring local text over a draft cleared elsewhere", async () => {
    const host = document.createElement("div");
    host.setAttribute("data-studio-root", "");
    host.setAttribute("data-studio-principal-id", "account");
    document.body.append(host);
    const transport = fixture.chatFetch;
    const writes: string[] = [];
    fixture.chatFetch = async (input, init): Promise<Response> => {
      if (String(input) !== "/api/chat/continuity")
        return transport(input, init);
      const body = String(init?.body);
      if (body.includes('"draft"')) writes.push(body);
      return Response.json({
        since: 1,
        pins: [],
        read: [],
        conflict: false,
        draft: { revision: "cleared", text: "" },
      });
    };
    const store = new StudioChatDraftStore();
    const key = studioChatDraftKey("/api/chat", "conversation-1");
    store.update(key, { text: "Still on this device" });
    await fixture.mountChat(store);
    expect(document.body.textContent).toContain(
      "Draft changed on another device",
    );
    expect(store.read(key).text).toBe("Still on this device");
    click(
      [...document.querySelectorAll("button")].find(
        (button) => button.textContent === "Use other version",
      ),
      "Use cleared draft",
    );
    await fixture.settle();
    expect(store.read(key).text).toBe("");
    expect(writes).toEqual([]);
  });

  it("shows concrete publish impact and requires a separate decision before replacing a proposal", async () => {
    fixture.serveCard({
      kind: "tool-approval",
      id: "pending",
      toolName: "content-pipeline_act",
      summary: "Publish it?",
      state: "approval-requested",
      input: {
        action: "publish",
        items: [{ platform: "Newsletter", audience: "Members" }],
      },
    });
    const store = new StudioChatDraftStore();
    store.update(studioChatDraftKey("/api/chat", "conversation-1"), {
      text: "Make it shorter",
    });
    const transport = fixture.chatFetch;
    const requests: string[] = [];
    fixture.chatFetch = async (input, init): Promise<Response> => {
      if (String(input) === "/api/chat") {
        requests.push(String(init?.body));
        return new Response('data: {"type":"finish"}\n\n');
      }
      return transport(input, init);
    };
    await fixture.mountChat(store);
    expect(
      document.querySelector(".studio-chat-approval")?.textContent,
    ).toContain("Destination: Newsletter · Audience: Members");
    click(
      document.querySelector('[aria-label="Send message"]'),
      "Request revision",
    );
    await fixture.settle();
    expect(requests).toHaveLength(0);
    click(
      [...document.querySelectorAll('[role="dialog"] button')].find(
        (button) => button.textContent === "Decline and send",
      ),
      "Decline and send",
    );
    await fixture.settle();
    expect(requests).toHaveLength(1);
    expect(requests[0]).toContain("Make it shorter");
    expect(requests[0]).not.toContain("approval-responded");
  });

  it("does not pass a typed yes to an agent awaiting confirmation", async () => {
    fixture.serveCard({
      kind: "tool-approval",
      id: "pending",
      toolName: "system_delete",
      summary: "Delete?",
      state: "approval-requested",
    });
    const store = new StudioChatDraftStore();
    store.update(studioChatDraftKey("/api/chat", "conversation-1"), {
      text: "yes",
    });
    await fixture.mountChat(store);
    click(document.querySelector('[aria-label="Send message"]'), "Send");
    await fixture.settle();
    expect(document.querySelector('[role="dialog"]')?.textContent).toContain(
      "Use the approval card",
    );
    expect(document.querySelector("textarea")?.value).toBe("yes");
  });

  it("restores recorded tool outcomes, stages edits and branches only through the selected message", async () => {
    const transport = fixture.chatFetch;
    const branches: string[] = [];
    fixture.chatFetch = async (input, init): Promise<Response> => {
      if (String(input).startsWith("/api/chat/messages?"))
        return Response.json({
          messages: [
            { id: "q", role: "user", content: "Find the pilot notes" },
            {
              id: "a",
              role: "assistant",
              content: "Here they are",
              toolCalls: [{ toolName: "system_search", ok: true }],
            },
          ],
        });
      if (
        String(input) === "/api/chat/sessions?id=conversation-1" &&
        init?.method === "POST"
      ) {
        branches.push(String(init.body));
        return Response.json({ conversationId: "web-branch" });
      }
      return transport(input, init);
    };
    await fixture.mountChat(new StudioChatDraftStore());
    expect(
      document.querySelector(".studio-chat-progress li")?.textContent,
    ).toContain("Completed · search");
    click(
      document.querySelector('[aria-label="Message options"]'),
      "Message options",
    );
    await fixture.settle();
    click(
      [...document.querySelectorAll('[role="dialog"] button')].find(
        (button) => button.textContent === "Edit and resend",
      ),
      "Edit",
    );
    await fixture.settle();
    expect(document.querySelector("textarea")?.value).toBe(
      "Find the pilot notes",
    );
    click(
      document.querySelector('[aria-label="Reply options"]'),
      "Reply options",
    );
    await fixture.settle();
    click(
      [...document.querySelectorAll('[role="dialog"] button')].find(
        (button) => button.textContent === "Branch from here",
      ),
      "Branch",
    );
    await fixture.settle();
    expect(branches).toEqual([JSON.stringify({ messageId: "a" })]);
    expect(fixture.navigations.at(-1)).toContain("web-branch");
  });

  it("reconnects to a stored job and dismisses tracking without resubmitting a prompt", async () => {
    const host = document.createElement("div");
    host.setAttribute("data-studio-root", "");
    host.setAttribute("data-studio-principal-id", "account");
    document.body.append(host);
    const key =
      "studio.chat.jobs:" +
      JSON.stringify(["/api/chat", "account", "conversation-1"]);
    window.localStorage.setItem(key, JSON.stringify(["job-1"]));
    const transport = fixture.chatFetch;
    const requests: string[] = [];
    fixture.chatFetch = async (input, init): Promise<Response> => {
      const url = String(input);
      if (url === "/api/chat/continuity")
        return Response.json({
          since: 1,
          pins: [],
          read: [],
          draft: { text: "", revision: "" },
          conflict: false,
        });
      if (url === "/api/chat" || url.startsWith("/api/chat/jobs/status"))
        requests.push(url);
      if (url === "/api/chat/jobs/status?id=job-1")
        return Response.json({ id: "job-1", status: "processing" });
      return transport(input, init);
    };
    await fixture.mountChat(new StudioChatDraftStore());
    const tasks = [...document.querySelectorAll("summary")].find((item) =>
      item.textContent.includes("Background work"),
    );
    click(tasks, "Background work");
    await fixture.settle();
    const choose = (name: string): void =>
      click(
        [...document.querySelectorAll("button")].find(
          (item) => item.textContent === name,
        ),
        name,
      );
    choose("Pause tracking");
    await fixture.settle();
    expect(document.body.textContent).toContain("Tracking paused");
    choose("Resume tracking");
    await fixture.settle();
    choose("Dismiss");
    await fixture.settle();
    expect(requests[0]).toBe("/api/chat/jobs/status?id=job-1");
    expect(requests).not.toContain("/api/chat");
    expect(window.localStorage.getItem(key)).toBeNull();
  });

  it("bookmarks an answer, shows the recap and jumps to the saved message", async () => {
    const transport = fixture.chatFetch;
    fixture.chatFetch = async (input, init): Promise<Response> =>
      String(input).startsWith("/api/chat/messages?")
        ? Response.json({
            messages: [
              { id: "q", role: "user", content: "What changed?" },
              {
                id: "a",
                role: "assistant",
                content: "The new deadline is Friday.",
              },
            ],
          })
        : transport(input, init);
    await fixture.mountChat(new StudioChatDraftStore());
    click(
      document.querySelector('[aria-label="Reply options"]'),
      "Reply options",
    );
    await fixture.settle();
    click(
      [...document.querySelectorAll("button")].find(
        (button) => button.textContent === "Bookmark message",
      ),
      "Bookmark message",
    );
    await fixture.settle();
    click(
      document.querySelector('[aria-label="Conversation details and options"]'),
      "Details",
    );
    await fixture.settle();
    const summary = [...document.querySelectorAll("summary")].find((el) =>
      el.textContent.includes("1 bookmarked"),
    );
    click(summary, "Summary");
    await fixture.settle();
    const index = summary?.parentElement;
    expect(index?.textContent).toContain(
      "Latest reply · The new deadline is Friday.",
    );
    click(index?.querySelector('input[type="checkbox"]'), "Bookmarks only");
    await fixture.settle();
    const jumps = [...(index?.querySelectorAll("button") ?? [])].filter(
      (button) => button.textContent === "Go to message",
    );
    expect(jumps).toHaveLength(1);
    click(jumps[0], "Go to saved answer");
    await fixture.settle();
    expect(document.activeElement?.getAttribute("data-chat-turn")).toBe("a");
  });

  it("pins a conversation and filters for pending approvals without opening other threads", async () => {
    const transport = fixture.chatFetch;
    let reads = 0;
    fixture.chatFetch = async (input, init): Promise<Response> => {
      if (String(input) === "/api/chat/sessions")
        return Response.json({
          sessions: [
            {
              id: "conversation-1",
              title: "First",
              lastActiveAt: "2026-09-02T09:48:00.000Z",
            },
            {
              id: "conversation-2",
              title: "Second",
              pendingApprovals: 1,
              lastActiveAt: "2026-09-02T08:12:00.000Z",
            },
          ],
        });
      if (String(input).startsWith("/api/chat/messages?")) reads++;
      return transport(input, init);
    };
    await fixture.mountChat(new StudioChatDraftStore());
    await waitForSessions();
    click(document.querySelector('[aria-label="Pin Second"]'), "Pin");
    await fixture.settle();
    expect(
      document.querySelector(".studio-chat-session-title")?.textContent,
    ).toBe("Second");
    const filter = document.querySelector<HTMLSelectElement>(
      '[aria-label="Filter conversations by status"]',
    );
    if (!filter) throw Error("Missing status filter");
    await act(async () => {
      filter.value = "pending";
      filter.dispatchEvent(new Event("change", { bubbles: true }));
    });
    await fixture.settle();
    expect(document.querySelectorAll(".studio-chat-session")).toHaveLength(1);
    expect(
      document.querySelector(".studio-chat-session")?.textContent,
    ).toContain("Needs approval");
    expect(reads).toBe(1);
  });

  it("stages a revision without sending an approval or losing the draft", async () => {
    fixture.serveCard({
      kind: "tool-approval",
      id: "publish",
      toolName: "content-pipeline_act",
      summary: "Publish June notes?",
      state: "approval-requested",
      input: { action: "publish" },
      preview: "Draft text",
    });
    const store = new StudioChatDraftStore();
    store.update(studioChatDraftKey("/api/chat", "conversation-1"), {
      text: "Change the ending",
    });
    await fixture.mountChat(store);
    const field = document.querySelector("textarea");
    if (!field) throw new Error("Missing composer");
    const actions = [
      ...document.querySelectorAll(".studio-chat-approval-action"),
    ];
    expect(actions.map((action) => action.textContent)).toEqual([
      "Decline",
      "Ask for changes",
      "Publish",
    ]);
    click(actions[1], "Ask for changes");
    await fixture.settle();
    expect(document.activeElement).toBe(field);
    expect(field.value).toContain("Publish June notes?");
    expect(field.value).toContain("Change the ending");
    expect(document.querySelector(".studio-chat-approval")).not.toBeNull();
  });

  for (const preview of [
    "- Review: monthly.\n+ Review: weekly.\n+ ",
    'projects: ["May"] → ["June"]',
  ]) {
    it(`preserves the exact text when highlighting and enlarging an edit: ${preview}`, async () => {
      fixture.serveCard({
        kind: "tool-approval",
        id: "update",
        toolName: "system_update",
        summary: "Update garden log?",
        state: "approval-requested",
        preview,
      });
      await fixture.mountChat(new StudioChatDraftStore());
      const inline = document.querySelector(".studio-chat-card-preview");
      expect(inline?.textContent).toBe(preview);
      expect(inline?.querySelector("del")).not.toBeNull();
      expect(inline?.querySelector("ins")).not.toBeNull();
      const expand = document.querySelector(
        '.studio-chat-approval [aria-haspopup="dialog"]',
      );
      click(expand, "Expand preview");
      await fixture.settle();
      const dialog = document.querySelector('[role="dialog"]');
      expect(dialog?.querySelector("pre")?.textContent).toBe(preview);
      expect(dialog?.querySelector(".studio-chat-approval-action")).toBeNull();
      click(
        dialog?.querySelector('[data-slot="dialog-close"]'),
        "Close preview",
      );
      await fixture.settle();
      expect(document.activeElement).toBe(expand);
    });
  }

  it("does not interpret a draft list as a diff", async () => {
    fixture.serveCard({
      kind: "tool-approval",
      id: "create",
      toolName: "system_create",
      summary: "Create list?",
      state: "approval-requested",
      preview: "- First\n- Second",
    });
    await fixture.mountChat(new StudioChatDraftStore());
    expect(document.querySelector(".studio-chat-card-preview del")).toBeNull();
  });

  it("shows the deletion target and a safe alternative before approval", async () => {
    fixture.serveCard({
      kind: "tool-approval",
      id: "delete",
      toolName: "system_delete",
      summary: "Delete draft?",
      state: "approval-requested",
      input: { entityType: "post", id: "draft-7" },
    });
    await fixture.mountChat(new StudioChatDraftStore());
    const card = document.querySelector(".studio-chat-approval");
    expect(card?.textContent).toContain("post · draft-7");
    expect(card?.textContent).toContain("can’t undo");
    expect(card?.querySelector("button")?.textContent).toBe("Keep");
    expect(card?.querySelector("[data-primary]")?.textContent).toBe("Delete");
  });

  it("inserts a local reference into the current draft without sending or navigating", async () => {
    fixture.serveCard({
      kind: "sources",
      id: "local",
      sources: [
        {
          id: "note:pilot",
          source: "note",
          title: "Garden log",
          entityType: "note",
          entityId: "pilot",
        },
        {
          id: "peer",
          source: "note",
          title: "Remote log",
          entityType: "note",
          entityId: "other",
          address: "@peer.test/note/other",
        },
      ],
    });
    const store = new StudioChatDraftStore();
    const key = studioChatDraftKey("/api/chat", "conversation-1");
    store.update(key, { text: "Compare these" });
    await fixture.mountChat(store, "conversation-1", "/api/chat", null, true);
    const field = document.querySelector("textarea");
    field?.setSelectionRange(7, 7);
    click(
      document.querySelector('[aria-label="Reference a saved entry"]'),
      "Reference",
    );
    await fixture.settle();
    const dialog = document.querySelector('[role="dialog"]');
    if (!dialog) throw new Error("Reference picker did not open");
    expect(dialog.textContent).toContain("Garden log");
    expect(dialog.textContent).not.toContain("Remote log");
    click(
      [...document.querySelectorAll('[role="dialog"] button')].find((button) =>
        button.textContent.includes("Garden log"),
      ),
      "Choose entry",
    );
    await fixture.settle();
    expect(store.read(key).text).toBe(
      "Compare [[note/pilot|Garden log]] these",
    );
    expect(document.activeElement).toBe(field);
    expect(fixture.navigations).toHaveLength(0);
  });

  it("omits old playbook instructions from citations", async () => {
    fixture.serveCard({
      kind: "sources",
      id: "sources:agent-context",
      sources: [
        {
          id: "run",
          source: "active-playbook",
          excerpt: "Current state id (tool use only)",
        },
      ],
    });
    await fixture.mountChat(new StudioChatDraftStore());
    expect(document.querySelector(".studio-chat-sources")).toBeNull();
    expect(document.body.textContent).not.toContain("tool use only");
  });

  it("expands and collapses a long footnote in place without navigating", async () => {
    const excerpt =
      "Two missed watering shifts. The tomatoes and climbing beans wilted in the afternoon sun. Next time we should arrange cover before the weekend and leave the gate unlocked.";
    fixture.serveCard({
      kind: "sources",
      id: "garden",
      sources: [
        {
          id: "note:pilot",
          source: "note",
          title: "Garden log",
          excerpt,
        },
      ],
    });
    await fixture.mountChat(new StudioChatDraftStore());
    const button = document.querySelector(
      '[aria-label="Excerpt from Garden log"]',
    );
    expect(button?.textContent).toContain("Two missed watering shifts.");
    expect(button?.textContent).not.toContain("leave the gate unlocked");
    expect(button?.getAttribute("aria-expanded")).toBe("false");
    click(button, "Expand excerpt");
    await fixture.settle();
    expect(button?.textContent).toBe(excerpt);
    expect(button?.getAttribute("aria-expanded")).toBe("true");
    click(button, "Collapse excerpt");
    await fixture.settle();
    expect(button?.getAttribute("aria-expanded")).toBe("false");
    expect(fixture.navigations).toHaveLength(0);
  });
});
