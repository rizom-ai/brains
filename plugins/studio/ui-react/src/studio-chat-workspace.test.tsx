/** @jsxImportSource react */
import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import { act } from "react";
import { StudioChatDraftStore } from "./studio-chat-drafts";
import { studioChatDraftKey } from "./studio-chat-draft-key";
import { untilShown } from "../../test/fixtures/settled";
import {
  type StudioChatFixture,
  createStudioChatFixture,
  click,
} from "./studio-chat-fixture";

let fixture: StudioChatFixture;
beforeEach(() => {
  fixture = createStudioChatFixture();
});
afterEach(() => fixture.close());

describe("Studio Chat sessions and history", () => {
  it("follows the keyboard only while the visual viewport is reduced, not on focus or zoom", async () => {
    const viewport = Object.assign(new fixture.windowInstance.EventTarget(), {
      height: window.innerHeight,
      offsetTop: 0,
      scale: 1,
    });
    Object.defineProperty(window, "visualViewport", {
      value: viewport,
      configurable: true,
    });
    await fixture.mountChat(new StudioChatDraftStore());
    const shell = document.querySelector<HTMLElement>('[data-view="chat"]');
    const input = document.querySelector<HTMLTextAreaElement>(
      ".studio-chat-message",
    );
    if (!input || !shell) throw Error("Missing Chat shell");
    input.focus();
    expect(shell.hasAttribute("data-chat-keyboard")).toBe(false);
    viewport.height -= 240;
    viewport.scale = 1.5;
    viewport.dispatchEvent(new fixture.windowInstance.Event("resize"));
    expect(shell.hasAttribute("data-chat-keyboard")).toBe(false);
    viewport.scale = 1;
    viewport.dispatchEvent(new fixture.windowInstance.Event("resize"));
    expect(shell.style.getPropertyValue("--chat-height")).toBe(
      `${viewport.height}px`,
    );
    viewport.offsetTop = 30;
    viewport.dispatchEvent(new fixture.windowInstance.Event("scroll"));
    expect(shell.style.getPropertyValue("--chat-offset")).toBe("30px");
    // A tap can blur the field before the keyboard closes. Don't move Send under the finger.
    input.blur();
    expect(shell.hasAttribute("data-chat-keyboard")).toBe(true);
    viewport.height = window.innerHeight;
    viewport.dispatchEvent(new fixture.windowInstance.Event("resize"));
    expect(shell.hasAttribute("data-chat-keyboard")).toBe(false);
    expect(shell.style.getPropertyValue("--chat-height")).toBe("");
  });
  it("opens the composer for the bar's Ask without replacing a draft", async () => {
    const store = new StudioChatDraftStore();
    const key = studioChatDraftKey("/api/chat", null);
    store.update(key, { text: "Still writing" });
    await fixture.mountChat(store, null, "/api/chat", "");
    expect(
      document.querySelector("[data-studio-phone-bar] h1")?.textContent,
    ).toBe("New conversation");
    expect(
      document.querySelector<HTMLTextAreaElement>(".studio-chat-message")
        ?.value,
    ).toBe("Still writing");
    expect(fixture.navigations).toEqual([]);
  });
  it("opens a carried question separately and keeps both drafts editable", async () => {
    const store = new StudioChatDraftStore();
    const key = studioChatDraftKey("/api/chat", null);
    store.update(key, { text: "Unsent message" });
    await fixture.mountChat(store, null, "/api/chat", "New question?");
    const input = document.querySelector<HTMLTextAreaElement>(
      ".studio-chat-message",
    );
    expect(input?.value).toBe("New question?");
    const switcher = [...document.querySelectorAll("button")].find(
      (button) => button.textContent === "Switch draft",
    );
    if (!switcher) throw new Error("Missing draft switch");
    await act(async () => switcher.click());
    expect(input?.value).toBe("Unsent message");
    await act(async () => switcher.click());
    expect(input?.value).toBe("New question?");
    expect(fixture.navigations).toEqual([]);
  });
  for (const historyFails of [false, true]) {
    it(`shows one approval across stream completion when history ${historyFails ? "fails" : "loads"}`, async () => {
      const store = new StudioChatDraftStore();
      store.update(studioChatDraftKey("/api/chat", "conversation-1"), {
        text: "Generate a car without wheels",
      });
      const previous = fixture.chatFetch;
      let reads = 0;
      let sends = 0;
      const transport: {
        controller?: ReadableStreamDefaultController<Uint8Array>;
      } = {};
      const encoder = new TextEncoder();
      const approval = {
        kind: "tool-approval",
        id: "approval-car",
        toolCallId: "call-car",
        toolName: "system_generate",
        state: "approval-requested",
        summary: "Generate Car Without Wheels?",
        input: { entityType: "image", title: "Car Without Wheels" },
      };
      fixture.chatFetch = async (
        input: RequestInfo | URL,
        init?: RequestInit,
      ): Promise<Response> => {
        if (String(input).startsWith("/api/chat/messages?id=")) {
          reads++;
          if (reads === 1) return Response.json({ messages: [] });
          if (historyFails) return new Response("Unavailable", { status: 503 });
          return Response.json({
            messages: [
              {
                id: "saved-response",
                role: "assistant",
                content: "Confirmation required.",
                cards: [approval],
              },
            ],
          });
        }
        if (String(input) === "/api/chat" && init?.method === "POST") {
          sends++;
          return new Response(
            new ReadableStream<Uint8Array>({
              start(controller): void {
                transport.controller = controller;
                for (const event of [
                  {
                    type: "text-delta",
                    id: "reply",
                    delta: "Confirmation required.",
                  },
                  {
                    type: "data-status",
                    data: {
                      status: "tool-running",
                      toolName: "system_generate",
                      label: "image generation",
                    },
                  },
                  {
                    type: "data-progress",
                    data: {
                      type: "job",
                      status: "processing",
                      operationType: "content_operations",
                      message: "Preparing image",
                      progress: { current: 1, total: 3, percentage: 33 },
                    },
                  },
                  {
                    type: "tool-input-available",
                    toolCallId: "call-car",
                    toolName: "system_generate",
                    input: approval.input,
                    title: approval.summary,
                  },
                  {
                    type: "tool-approval-request",
                    toolCallId: "call-car",
                    approvalId: "approval-car",
                  },
                ])
                  controller.enqueue(
                    encoder.encode(`data: ${JSON.stringify(event)}\n\n`),
                  );
              },
            }),
            { headers: { "Content-Type": "text/event-stream" } },
          );
        }
        return previous(input, init);
      };
      const approvals = (): HTMLButtonElement[] =>
        [...document.querySelectorAll("button")].filter(
          (button) => button.textContent === "Approve",
        );
      await fixture.mountChat(store);
      click(document.querySelector('[aria-label="Send message"]'), "Send");
      await untilShown(() => approvals().length > 0, "the approval");
      expect(approvals()).toHaveLength(1);
      expect(
        document.querySelector(".studio-chat-progress summary")?.textContent,
      ).toContain("Preparing image · 1 of 3");
      expect(reads).toBe(1);
      await act(async () => {
        transport.controller?.enqueue(
          encoder.encode('data: {"type":"finish"}\n\n'),
        );
        transport.controller?.close();
      });
      await untilShown(
        () =>
          document.querySelector('button[aria-label="Send message"]') !== null,
        "the answer to finish",
      );
      await fixture.settle();
      expect(reads).toBeGreaterThanOrEqual(2);
      expect(
        document.querySelector(".studio-chat-progress summary")?.textContent,
      ).toContain("2 updates");
      expect(
        document.querySelector(".studio-chat-progress li")?.textContent,
      ).toContain("Running · image generation");
      expect(approvals()).toHaveLength(1);
      expect(sends).toBe(1);
    });
  }

  it("shares collection search and filter disclosure, and needs no pager for one page", async () => {
    await fixture.mountChat(new StudioChatDraftStore());
    await fixture.settle();
    const controls = document.querySelector(
      ".studio-chat-session-controls .studio-collection-controls",
    );
    expect(controls).not.toBeNull();
    expect(controls?.querySelector("summary")?.textContent).toBe("Filter");
    // Two conversations fit on one page, so there is nothing to page through;
    // longer histories keep a range without an invented total (below).
    expect(
      document.querySelector('[aria-label="Conversation pages"]'),
    ).toBeNull();
  });

  it("pages an unknown Chat total through an empty trailing page without dropping the draft", async () => {
    const previous = fixture.chatFetch;
    const reads: string[] = [];
    fixture.chatFetch = async (
      input: RequestInfo | URL,
      init?: RequestInit,
    ): Promise<Response> => {
      const url = new URL(String(input), "http://brain.test");
      if (url.pathname === "/api/chat/sessions") {
        reads.push(url.search);
        return Response.json({
          sessions:
            url.searchParams.get("offset") === "25"
              ? []
              : Array.from({ length: 25 }, (_, index) => ({
                  id: index === 0 ? "conversation-1" : `page-${index}`,
                  title: `Conversation ${index + 1}`,
                  lastActiveAt: "2026-09-11T12:00:00Z",
                })),
        });
      }
      return previous(input, init);
    };
    const store = new StudioChatDraftStore();
    const key = studioChatDraftKey("/api/chat", "conversation-1");
    store.update(key, { text: "Keep this unsent" });
    await fixture.mountChat(store);
    await fixture.settle();
    const pages = (): Element | null =>
      document.querySelector('[aria-label="Conversation pages"]');
    expect(pages()?.textContent).toContain("1–25");
    const next = [...(pages()?.querySelectorAll("button") ?? [])].find(
      (button) => button.textContent === "Next",
    );
    if (!next) throw Error("Missing next page");
    await act(async () => next.click());
    await fixture.settle();
    expect(reads.some((query) => query.includes("offset=25"))).toBe(true);
    expect(pages()?.textContent).toContain("No results on this page");
    expect(pages()?.textContent).not.toContain("26–25");
    const back = [...(pages()?.querySelectorAll("button") ?? [])].find(
      (button) => button.textContent === "Previous",
    );
    if (!back) throw Error("Missing previous page");
    expect(back.disabled).toBe(false);
    await act(async () => back.click());
    await fixture.settle();
    expect(pages()?.textContent).toContain("1–25");
    expect(store.read(key).text).toBe("Keep this unsent");
    expect(fixture.navigations).toHaveLength(0);
  });

  it("loads archived sessions through the scoped API without replacing the open conversation", async () => {
    const previous = fixture.chatFetch;
    const requests: string[] = [];
    fixture.chatFetch = async (
      input: RequestInfo | URL,
      init?: RequestInit,
    ): Promise<Response> => {
      requests.push(String(input));
      if (String(input) === "/api/chat/sessions?archived=true")
        return Response.json({
          sessions: [
            {
              id: "archived-1",
              title: "Archived discussion",
              lastActiveAt: "2026-09-11T12:00:00Z",
              archived: true,
            },
          ],
        });
      return previous(input, init);
    };
    const store = new StudioChatDraftStore();
    const key = studioChatDraftKey("/api/chat", "conversation-1");
    store.update(key, { text: "Keep my draft" });
    await fixture.mountChat(store);
    await fixture.settle();
    const select = document.querySelector<HTMLSelectElement>(
      ".studio-chat-session-controls select",
    );
    if (!select) throw new Error("Missing session archive filter");
    await act(async () => {
      select.value = "archived";
      select.dispatchEvent(new Event("change", { bubbles: true }));
    });
    await fixture.settle();
    expect(requests).toContain("/api/chat/sessions?archived=true");
    expect(document.body.textContent).toContain("Archived discussion");
    expect(
      document.querySelector(".studio-chat-session-heading")?.textContent,
    ).toBe("Launch narrative");
    expect(store.read(key).text).toBe("Keep my draft");
    expect(fixture.navigations).toHaveLength(0);
  });

  it("keeps a proposed rename after failure and sends it only on explicit submit", async () => {
    const previous = fixture.chatFetch;
    let renames = 0;
    fixture.chatFetch = async (
      input: RequestInfo | URL,
      init?: RequestInit,
    ): Promise<Response> => {
      if (init?.method === "PUT") {
        renames += 1;
        return new Response("Unavailable", { status: 503 });
      }
      return previous(input, init);
    };
    const store = new StudioChatDraftStore();
    const key = studioChatDraftKey("/api/chat", "conversation-1");
    store.update(key, { text: "Unsent message" });
    await fixture.mountChat(store);
    await fixture.openDetails();
    click(
      [...document.querySelectorAll("button")].find(
        (button) => button.textContent === "Rename",
      ),
      "Rename",
    );
    await fixture.settle();
    const input = document.querySelector<HTMLInputElement>(
      ".studio-chat-rename input",
    );
    if (!input) throw new Error("Rename input missing");
    expect(document.activeElement).toBe(input);
    expect(renames).toBe(0);
    click(
      [...document.querySelectorAll("button")].find(
        (button) => button.textContent === "Save title",
      ),
      "Save title",
    );
    await fixture.settle();
    expect(renames).toBe(1);
    expect(input.value).toBe("Launch narrative");
    expect(
      document.querySelector(".studio-chat-rename [role=alert]"),
    ).not.toBeNull();
    expect(store.read(key).text).toBe("Unsent message");
    click(
      [...document.querySelectorAll("button")].find(
        (button) => button.textContent === "Cancel",
      ),
      "Cancel rename",
    );
    await fixture.settle();
    expect(renames).toBe(1);
    expect(document.querySelector(".studio-chat-rename")).toBeNull();
  });

  it("shows the current guide, sends the scoped skip and refreshes completion", async () => {
    const previous = fixture.chatFetch;
    let action: unknown;
    fixture.chatFetch = async (input, init): Promise<Response> => {
      if (String(input).startsWith("/api/chat/messages?id="))
        return Response.json({
          messages: [],
          playbook: {
            runId: "run-1",
            title: "First idea",
            completed: Boolean(action),
            linear: true,
            canSkip: !action,
            currentState: action ? "finish" : "personalize",
            steps: [
              {
                id: "save",
                title: "Save a thought",
                done: true,
                skipped: false,
                optional: false,
              },
              {
                id: "personalize",
                title: "Personalize",
                done: Boolean(action),
                skipped: Boolean(action),
                optional: true,
              },
            ],
          },
        });
      if (String(input) === "/api/chat/actions") {
        action = JSON.parse(String(init?.body));
        return Response.json({
          text: "All set.",
          usage: { promptTokens: 0, completionTokens: 0, totalTokens: 0 },
        });
      }
      return previous(input, init);
    };
    await fixture.mountChat(new StudioChatDraftStore());
    await fixture.settle();
    const panel = document.querySelector(".studio-playbook");
    expect(panel?.textContent).toContain("2 / 2 · Personalize · Optional");
    click(panel?.querySelector("button[aria-expanded]"), "Expand guide");
    await fixture.settle();
    expect(panel?.textContent).toContain("Save a thought");
    click(
      [...document.querySelectorAll(".studio-playbook button")].find(
        (button) => button.textContent === "Skip",
      ),
      "Skip",
    );
    await fixture.settle();
    expect(action).toMatchObject({
      conversationId: "conversation-1",
      action: {
        type: "event",
        event: "SKIP",
        runId: "run-1",
        fromState: "personalize",
      },
    });
    expect(panel?.textContent).toContain("Complete");
    expect(panel?.textContent).toContain("Skipped");
  });

  it("preserves a reader's scroll position until Jump to latest is selected", async () => {
    await fixture.mountChat(new StudioChatDraftStore());
    const scroll = document.querySelector<HTMLElement>(
      ".studio-chat-thread-scroll",
    );
    if (!scroll) throw new Error("Missing conversation scroller");
    expect(scroll.tabIndex).toBe(0);
    expect(scroll.getAttribute("aria-label")).toBe("Conversation messages");
    Object.defineProperties(scroll, {
      scrollHeight: { configurable: true, value: 1200 },
      clientHeight: { configurable: true, value: 400 },
    });
    const historyKey = ["studio", "chat", "messages", "conversation-1"];
    const first = { id: "a", role: "assistant", content: "First answer" };
    await act(async () =>
      fixture.queryClient.setQueryData(historyKey, { messages: [first] }),
    );
    await fixture.settle();
    expect(scroll.scrollTop).toBe(1200);
    scroll.scrollTop = 100;
    await act(async () => scroll.dispatchEvent(new Event("scroll")));
    await act(async () =>
      fixture.queryClient.setQueryData(historyKey, {
        messages: [first, { ...first, id: "b", content: "New answer" }],
      }),
    );
    await fixture.settle();
    expect(scroll.scrollTop).toBe(100);
    click(
      [...document.querySelectorAll("button")].find((button) =>
        button.textContent.includes("Jump to latest"),
      ),
      "Jump to latest",
    );
    await fixture.settle();
    expect(scroll.scrollTop).toBe(1200);
    expect(document.body.textContent).not.toContain("Jump to latest");
    expect(document.activeElement).toBe(scroll);
  });

  it("recovers a temporary history and draft outage without sending a message", async () => {
    const host = document.createElement("div");
    host.setAttribute("data-studio-root", "");
    host.setAttribute("data-studio-principal-id", "account");
    document.body.append(host);
    const previous = fixture.chatFetch;
    let reads = 0,
      drafts = 0,
      sends = 0;
    fixture.chatFetch = async (input, init): Promise<Response> => {
      if (String(input) === "/api/chat") sends++;
      if (String(input).startsWith("/api/chat/messages?id=")) {
        reads++;
        return reads === 1
          ? new Response(null, { status: 503 })
          : Response.json({
              messages: [
                { id: "m1", role: "assistant", content: "Recovered history" },
              ],
            });
      }
      if (String(input) === "/api/chat/continuity") {
        const body = String(init?.body);
        if (body.includes('"canvas"'))
          return Response.json({ value: null, revision: "", conflict: false });
        if (body.includes('"session"') && ++drafts === 1)
          throw new TypeError("Private network detail");
        return Response.json({
          since: 1,
          pins: [],
          read: [],
          conflict: false,
          draft: { revision: "1", text: "Recovered draft" },
        });
      }
      return previous(input, init);
    };
    const store = new StudioChatDraftStore();
    await fixture.mountChat(store);
    expect(document.body.textContent).toContain("Retrying…");
    expect(document.body.textContent).not.toContain("Private network detail");
    await untilShown(
      () =>
        document.body.textContent.includes("Recovered history") &&
        store.read(studioChatDraftKey("/api/chat", "conversation-1")).text ===
          "Recovered draft",
      "the history and the draft to be read again",
    );
    await fixture.settle();
    expect([reads, drafts, sends]).toEqual([2, 2, 0]);
  });

  it("retries a refused history read only on request without sending a message or hiding the composer", async () => {
    const previous = fixture.chatFetch;
    let reads = 0;
    let sends = 0;
    fixture.chatFetch = async (
      input: RequestInfo | URL,
      init?: RequestInit,
    ): Promise<Response> => {
      if (init?.method === "POST") sends += 1;
      if (String(input).startsWith("/api/chat/messages?id=")) {
        reads += 1;
        return reads === 1
          ? new Response("Forbidden", { status: 403 })
          : Response.json({
              messages: [
                {
                  id: "recovered",
                  role: "assistant",
                  content: "Recovered history",
                },
              ],
            });
      }
      return previous(input, init);
    };
    await fixture.mountChat(new StudioChatDraftStore());
    expect(document.querySelector("textarea")).not.toBeNull();
    expect(document.body.textContent).toContain(
      "Conversation could not be loaded",
    );
    expect(document.body.textContent).not.toContain("No messages yet");
    click(
      [...document.querySelectorAll("button")].find(
        (button) => button.textContent === "Retry conversation",
      ),
      "Retry conversation",
    );
    await fixture.settle();
    expect(document.body.textContent).toContain("Recovered history");
    expect(reads).toBe(2);
    expect(sends).toBe(0);
  });
});
