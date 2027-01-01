/** @jsxImportSource react */
import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import { QueryClientProvider } from "@tanstack/react-query";
import { act, createElement } from "react";
import { AppFetchProvider } from "@brains/app-ui-react";
import { StudioChatWorkspace } from "./studio-chat-workspace";
import { StudioChatDraftStore } from "./studio-chat-drafts";
import { studioChatDraftKey } from "./studio-chat-draft-key";
import { untilShown } from "../../test/fixtures/settled";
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

describe("Studio Chat deletion, sending and context", () => {
  it("offers deletion for archived conversations but not an unsaved conversation", async () => {
    const previous = fixture.chatFetch;
    fixture.chatFetch = async (input, init): Promise<Response> => {
      if (String(input) === "/api/chat/sessions")
        return Response.json({
          sessions: [
            {
              id: "conversation-1",
              title: "Archived conversation",
              archived: true,
              lastActiveAt: "2026-09-27T09:00:00Z",
            },
          ],
        });
      return previous(input, init);
    };
    const store = new StudioChatDraftStore();
    await fixture.mountChat(store);
    await fixture.openDetails();
    expect(
      document.querySelector('[aria-label="Delete conversation"]'),
    ).not.toBeNull();
    expect(document.querySelector(".studio-chat-header-action")).toBeNull();
    await fixture.mountChat(store, null);
    await fixture.openDetails();
    expect(
      document.querySelector('[aria-label="Delete conversation"]'),
    ).toBeNull();
  });

  it("requires explicit confirmation and supports cancelling conversation deletion", async () => {
    const previous = fixture.chatFetch;
    const deletions: string[] = [];
    fixture.chatFetch = async (input, init): Promise<Response> => {
      if (init?.method !== "DELETE") return previous(input, init);
      deletions.push(String(input));
      return Response.json({ deleted: true });
    };
    await fixture.mountChat(new StudioChatDraftStore());
    await fixture.openDetails();
    click(
      document.querySelector('[aria-label="Delete conversation"]'),
      "Delete",
    );
    await fixture.settle();
    expect(deletions).toEqual([]);
    expect(
      document.querySelector(
        '[role="group"][aria-label="Confirm conversation deletion"]',
      )?.textContent,
    ).toContain("cannot be undone");
    click(
      document.querySelector('[aria-label="Cancel conversation deletion"]'),
      "Cancel",
    );
    await fixture.settle();
    expect(
      document.querySelector('[aria-label="Permanently delete conversation"]'),
    ).toBeNull();
    expect(deletions).toEqual([]);
    click(
      document.querySelector('[aria-label="Delete conversation"]'),
      "Delete",
    );
    await fixture.settle();
    click(
      document.querySelector('[aria-label="Permanently delete conversation"]'),
      "Confirm",
    );
    await fixture.settle();
    expect(deletions).toEqual(["/api/chat/sessions?id=conversation-1"]);
    expect(fixture.navigations).toEqual(["/chat"]);
  });

  for (const result of ["rejected", "unacknowledged"] as const) {
    it(`keeps the conversation and offers no automatic retry when deletion is ${result}`, async () => {
      const previous = fixture.chatFetch;
      let deletions = 0;
      fixture.chatFetch = async (input, init): Promise<Response> => {
        if (init?.method !== "DELETE") return previous(input, init);
        deletions++;
        return result === "rejected"
          ? new Response("Unavailable", { status: 503 })
          : Response.json({ deleted: false });
      };
      await fixture.mountChat(new StudioChatDraftStore());
      await fixture.openDetails();
      click(
        document.querySelector('[aria-label="Delete conversation"]'),
        "Delete",
      );
      await fixture.settle();
      click(
        document.querySelector(
          '[aria-label="Permanently delete conversation"]',
        ),
        "Confirm",
      );
      await fixture.settle();
      expect(deletions).toBe(1);
      expect(fixture.navigations).toEqual([]);
      expect(
        document.querySelector(
          '[role="group"][aria-label="Confirm conversation deletion"] [role="alert"]',
        )?.textContent,
      ).toContain("Deletion could not be confirmed");
      expect(
        document.querySelector<HTMLTextAreaElement>("textarea")?.disabled,
      ).toBe(false);
    });
  }

  for (const switchSession of [false, true]) {
    it(`locks composition during deletion and ignores stale completion=${switchSession}`, async () => {
      const previous = fixture.chatFetch,
        store = new StudioChatDraftStore();
      const pending: { finish?: () => void } = {};
      let deletions = 0;
      fixture.chatFetch = async (input, init): Promise<Response> => {
        if (init?.method !== "DELETE") return previous(input, init);
        deletions++;
        return fixture.held(
          new Promise<Response>((resolve) => {
            pending.finish = (): void =>
              resolve(Response.json({ deleted: true }));
          }),
        );
      };
      await fixture.mountChat(store);
      await fixture.openDetails();
      click(
        document.querySelector('[aria-label="Delete conversation"]'),
        "Delete",
      );
      await fixture.settle();
      const confirm = document.querySelector(
        '[aria-label="Permanently delete conversation"]',
      );
      click(confirm, "Confirm");
      click(confirm, "Duplicate confirm");
      await fixture.settle();
      expect(deletions).toBe(1);
      expect(
        document.querySelector<HTMLTextAreaElement>("textarea")?.disabled,
      ).toBe(true);
      if (switchSession) await fixture.mountChat(store, "conversation-2");
      await act(async () => pending.finish?.());
      await fixture.settle();
      expect(fixture.navigations).toEqual(switchSession ? [] : ["/chat"]);
      expect(
        document.querySelector<HTMLTextAreaElement>("textarea")?.disabled,
      ).toBe(false);
    });
  }

  it("protects unsent work and never carries deletion confirmation into another session", async () => {
    const store = new StudioChatDraftStore();
    const key = studioChatDraftKey("/api/chat", "conversation-1");
    store.update(key, { text: "Keep my draft" });
    await fixture.mountChat(store);
    await fixture.openDetails();
    const blocked = document.querySelector<HTMLButtonElement>(
      '[aria-label="Delete conversation"]',
    );
    expect(blocked?.disabled).toBe(true);
    // Why it is blocked is on screen, not only in a tooltip, and names it.
    const reason = document.getElementById(
      blocked?.getAttribute("aria-describedby") ?? "",
    );
    expect(reason?.textContent).toBe(
      "Send or clear the draft before archiving or deleting.",
    );
    // Deleting reads as destructive.
    expect(blocked?.getAttribute("data-variant")).toBe("danger");
    await act(async () => store.update(key, { text: "" }));
    click(
      document.querySelector('[aria-label="Delete conversation"]'),
      "Delete",
    );
    await fixture.settle();
    expect(
      document
        .querySelector('[aria-label="Permanently delete conversation"]')
        ?.getAttribute("data-variant"),
    ).toBe("danger");
    await fixture.mountChat(store, "conversation-2");
    await fixture.openDetails();
    expect(
      document.querySelector('[aria-label="Permanently delete conversation"]'),
    ).toBeNull();
  });

  for (const switchSession of [false, true]) {
    it(`protects composition during archive and ${switchSession ? "ignores a late result after switching sessions" : "returns after acknowledgement"}`, async () => {
      const store = new StudioChatDraftStore(),
        previous = fixture.chatFetch;
      const pending: { finish?: () => void } = {};
      fixture.chatFetch = async (
        input: RequestInfo | URL,
        init?: RequestInit,
      ): Promise<Response> => {
        if (init?.method !== "PUT") return previous(input, init);
        return fixture.held(
          new Promise<Response>((resolve) => {
            pending.finish = (): void =>
              resolve(Response.json({ archived: true }));
          }),
        );
      };
      await fixture.mountChat(store);
      await fixture.openDetails();
      click(document.querySelector(".studio-chat-header-action"), "Archive");
      await fixture.settle();
      expect(
        document.querySelector<HTMLTextAreaElement>("textarea")?.disabled,
      ).toBe(true);
      expect(fixture.navigations).toHaveLength(0);
      if (switchSession) await fixture.mountChat(store, "conversation-2");
      await act(async () => pending.finish?.());
      await fixture.settle();
      expect(
        document.querySelector<HTMLTextAreaElement>("textarea")?.disabled,
      ).toBe(false);
      expect(fixture.navigations).toEqual(switchSession ? [] : ["/chat"]);
    });
  }

  it("adopts a new session only after acceptance and carries text composed while waiting", async () => {
    const store = new StudioChatDraftStore(),
      key = studioChatDraftKey("/api/chat", null);
    store.update(key, { text: "First message" });
    const previous = fixture.chatFetch;
    const pending: { accept?: () => void } = {};
    fixture.chatFetch = async (
      input: RequestInfo | URL,
      init?: RequestInit,
    ): Promise<Response> => {
      if (String(input) !== "/api/chat" || init?.method !== "POST")
        return previous(input, init);
      return fixture.held(
        new Promise<Response>((resolve, reject) => {
          pending.accept = (): void =>
            resolve(
              new Response(
                'data: {"type":"text-delta","id":"reply","delta":"Accepted"}\n\n',
                { headers: { "Content-Type": "text/event-stream" } },
              ),
            );
          init.signal?.addEventListener(
            "abort",
            () => reject(new DOMException("Stopped", "AbortError")),
            { once: true },
          );
        }),
      );
    };
    await fixture.mountChat(store, null);
    click(document.querySelector('[aria-label="Send message"]'), "Send");
    await fixture.settle();
    expect(fixture.navigations).toHaveLength(0);
    // The sent text leaves the composer immediately; only a refusal returns it.
    expect(store.read(key).text).toBe("");
    await act(async () =>
      store.update(key, { text: "My next unsent thought" }),
    );
    await act(async () => pending.accept?.());
    await fixture.settle();
    const href = fixture.navigations[0];
    if (!href) throw new Error("Missing adopted conversation route");
    const sessionId = new URL(href, "http://brain.test").searchParams.get(
      "session",
    );
    if (!sessionId) throw new Error("Missing adopted conversation id");
    expect(store.read(key).text).toBe("");
    expect(store.read(studioChatDraftKey("/api/chat", sessionId)).text).toBe(
      "My next unsent thought",
    );
  });

  it("reconciles the first persisted turn without duplicating its optimistic messages", async () => {
    const store = new StudioChatDraftStore();
    store.update(studioChatDraftKey("/api/chat", null), {
      text: "First message",
    });
    const previous = fixture.chatFetch;
    let conversationId = "";
    fixture.chatFetch = async (
      input: RequestInfo | URL,
      init?: RequestInit,
    ): Promise<Response> => {
      const url = String(input);
      if (url === "/api/chat" && init?.method === "POST") {
        const body: unknown = JSON.parse(String(init.body));
        if (
          typeof body !== "object" ||
          body === null ||
          !("id" in body) ||
          typeof body.id !== "string"
        )
          throw new Error("Missing streamed conversation id");
        conversationId = body.id;
        return new Response(
          'data: {"type":"text-delta","id":"reply","delta":"Accepted"}\n\n',
          { headers: { "Content-Type": "text/event-stream" } },
        );
      }
      if (
        conversationId &&
        url === `/api/chat/messages?id=${encodeURIComponent(conversationId)}`
      ) {
        return Response.json({
          messages: [
            {
              id: "stored-user",
              role: "user",
              content: "First message",
            },
            {
              id: "stored-assistant",
              role: "assistant",
              content: "Accepted",
            },
          ],
        });
      }
      return previous(input, init);
    };

    await fixture.mountChat(store, null);
    click(document.querySelector('[aria-label="Send message"]'), "Send");
    await untilShown(
      () => fixture.navigations.length > 0,
      "the new conversation",
    );
    const href = fixture.navigations[0];
    if (!href) throw new Error("Missing adopted conversation route");
    const adoptedId = new URL(href, "http://brain.test").searchParams.get(
      "session",
    );
    if (!adoptedId) throw new Error("Missing adopted conversation id");

    await fixture.mountChat(store, adoptedId);
    expect(
      document.querySelectorAll('.studio-chat-turn[data-role="user"]'),
    ).toHaveLength(1);
    expect(
      document.querySelectorAll('.studio-chat-turn[data-role="assistant"]'),
    ).toHaveLength(1);
  });

  it("stops the active stream, retains received text, and does not erase the next draft", async () => {
    const store = new StudioChatDraftStore(),
      key = studioChatDraftKey("/api/chat", "conversation-1");
    store.update(key, { text: "Start a response" });
    const previous = fixture.chatFetch;
    const request: { signal?: AbortSignal | null | undefined } = {};
    fixture.chatFetch = async (
      input: RequestInfo | URL,
      init?: RequestInit,
    ): Promise<Response> => {
      if (String(input) !== "/api/chat" || init?.method !== "POST")
        return previous(input, init);
      request.signal = init.signal;
      return new Response(
        new ReadableStream<Uint8Array>({
          start(controller): void {
            controller.enqueue(
              new TextEncoder().encode(
                'data: {"type":"text-delta","id":"reply","delta":"Received partial response"}\n\n',
              ),
            );
            init.signal?.addEventListener(
              "abort",
              () => controller.error(new DOMException("Stopped", "AbortError")),
              { once: true },
            );
          },
        }),
        { headers: { "Content-Type": "text/event-stream" } },
      );
    };
    await fixture.mountChat(store);
    click(document.querySelector('[aria-label="Send message"]'), "Send");
    await fixture.settle();
    expect(request.signal).toBeDefined();
    expect(store.read(key).text).toBe("");
    await act(async () => store.update(key, { text: "My next thought" }));
    const stop = [...document.querySelectorAll("button")].find(
      (button) => button.textContent === "Stop",
    );
    click(stop, "Stop");
    await fixture.settle();
    expect(request.signal?.aborted).toBe(true);
    expect(document.body.textContent).toContain("Received partial response");
    expect(store.read(key).text).toBe("My next thought");
    expect(
      document.querySelector('[aria-label="Send message"]'),
    ).not.toBeNull();
    expect(document.querySelector('[role="alert"]')).toBeNull();
    expect(
      document.querySelector(".studio-chat-interruption")?.textContent,
    ).toContain("Stopped");
    const retry = [...document.querySelectorAll("button")].find(
      (button) => button.textContent === "Review retry in composer",
    );
    expect(retry?.disabled).toBe(true);
  });

  for (const [ending, label] of [
    ["", "Connection lost"],
    ['data: {"type":"abort","reason":"Server stopped"}\n\n', "Stopped"],
    [
      'data: {"type":"error","errorText":"Provider unavailable"}\n\n',
      "Response failed",
    ],
  ] as const) {
    it(`preserves partial output after ${label} and only stages a retry`, async () => {
      const store = new StudioChatDraftStore();
      const key = studioChatDraftKey("/api/chat", "conversation-1");
      store.update(key, { text: "Perform the requested task" });
      const previous = fixture.chatFetch;
      let sends = 0;
      let reads = 0;
      fixture.chatFetch = async (
        input: RequestInfo | URL,
        init?: RequestInit,
      ): Promise<Response> => {
        if (String(input).startsWith("/api/chat/messages?id=")) reads += 1;
        if (String(input) === "/api/chat" && init?.method === "POST") {
          sends += 1;
          return new Response(
            'data: {"type":"text-delta","id":"reply","delta":"Partial output"}\n\n' +
              ending,
            { headers: { "Content-Type": "text/event-stream" } },
          );
        }
        return previous(input, init);
      };
      await fixture.mountChat(store);
      click(document.querySelector('[aria-label="Send message"]'), "Send");
      await fixture.settle();
      expect(document.body.textContent).toContain(label);
      expect(document.body.textContent).toContain("Partial output");
      expect(document.body.textContent).toContain(
        "may repeat completed actions",
      );
      expect(reads).toBe(1);
      expect(store.read(key).text).toBe("");
      const retry = [...document.querySelectorAll("button")].find(
        (button) => button.textContent === "Review retry in composer",
      );
      click(retry, "Review retry");
      await fixture.settle();
      expect(sends).toBe(1);
      expect(store.read(key).text).toBe("Perform the requested task");
      expect(document.activeElement?.tagName).toBe("TEXTAREA");
      await fixture.mountChat(store, "conversation-2");
      expect(document.querySelector(".studio-chat-interruption")).toBeNull();
      expect(store.read(key).text).toBe("Perform the requested task");
    });
  }

  it("opens an authorized context session and seeds the native composer", async () => {
    let contextBody: unknown;
    const store = new StudioChatDraftStore();
    fixture.chatFetch = async (
      input: RequestInfo | URL,
      init?: RequestInit,
    ): Promise<Response> => {
      const url = String(input);
      if (url === "/custom/chat/sessions") {
        return Response.json({ sessions: [] });
      }
      if (url === "/custom/chat/messages?id=context-conversation")
        return Response.json({ messages: [] });
      if (url === "/custom/chat/context-sessions" && init?.method === "POST") {
        contextBody = JSON.parse(String(init.body));
        return Response.json({ conversationId: "context-conversation" });
      }
      throw new Error(`Unexpected Studio Chat request: ${url}`);
    };

    await act(async () => {
      fixture.root.render(
        createElement(
          AppFetchProvider,
          {
            fetch: fixture.watch((input, init) =>
              fixture.chatFetch(input, init),
            ),
          },
          createElement(
            QueryClientProvider,
            { client: fixture.queryClient },
            createElement(StudioChatWorkspace, {
              apiPath: "/custom/chat",
              draftStore: store,
              studioBasePath: "/studio",
              sessionId: null,
              handoff: {
                sourceId: "mail-items",
                itemId: "mail-1",
                label: "Mercury launch",
                prompt:
                  "Help me understand this Inbox item and decide what to do next.",
              },
              types: [],
              workspaces: [],
              navigate: (href: string) => fixture.navigations.push(href),
              selectEntityType: () => {},
              selectWorkspace: () => {},
            }),
          ),
        ),
      );
    });
    await fixture.settle();

    expect(contextBody).toEqual({
      version: 1,
      sourceId: "mail-items",
      itemId: "mail-1",
      titleSeed: "Mercury launch",
    });
    expect(fixture.navigations).toContain("/chat?session=context-conversation");
    await fixture.mountChat(store, "context-conversation", "/custom/chat");
    expect(
      document.querySelector<HTMLTextAreaElement>(
        ".studio-chat-composer textarea",
      )?.value,
    ).toBe("Help me understand this Inbox item and decide what to do next.");
  });

  it("keeps history and context out of the conversation at every width", async () => {
    const store = new StudioChatDraftStore();
    store.update(studioChatDraftKey("/api/chat", "conversation-1"), {
      text: "Keep this draft",
    });
    await fixture.mountChat(store);
    expect(document.querySelector(".studio-chat-sessions")).toBeNull();
    expect(document.querySelector(".studio-chat-context")).toBeNull();
    expect(document.body.textContent).not.toContain("Working set");
    await fixture.openDetails();
    expect(document.querySelector('[role="dialog"]')?.textContent).toContain(
      "Conversation details",
    );
    expect(document.querySelector('[role="dialog"]')?.textContent).toContain(
      "Release decision",
    );
    expect(
      document.querySelector(".studio-chat-thread-scroll .studio-chat-context"),
    ).toBeNull();
    await act(async () => {
      fixture.windowInstance.happyDOM.setWindowSize({
        width: 390,
        height: 844,
      });
    });
    expect(document.querySelectorAll(".studio-chat-context")).toHaveLength(1);
    expect(document.querySelector<HTMLTextAreaElement>("textarea")?.value).toBe(
      "Keep this draft",
    );
    await fixture.mountChat(store, "conversation-2");
    expect(
      document
        .querySelector('[aria-label="Conversation details and options"]')
        ?.getAttribute("aria-expanded"),
    ).toBe("false");
  });

  it("says which entry a conversation is about, and opens it", async () => {
    const previous = fixture.chatFetch;
    fixture.chatFetch = async (
      input: RequestInfo | URL,
      init?: RequestInit,
    ): Promise<Response> => {
      if (
        new URL(String(input), "http://brain.test").pathname ===
        "/api/chat/sessions"
      )
        return Response.json({
          sessions: [
            {
              id: "conversation-1",
              title: "Is the provenance argument sound?",
              lastActiveAt: "2026-09-11T12:00:00Z",
              contextHandoff: {
                version: 1,
                sourceId: "studio-entry",
                itemId: "post:urban-sensing",
                titleSeed: "Urban Sensing Networks",
              },
            },
          ],
        });
      return previous(input, init);
    };
    await fixture.mountChat(new StudioChatDraftStore());
    await fixture.settle();
    await fixture.settle();
    expect(
      document.querySelector("[data-studio-chat-about]")?.textContent,
    ).toBe("About: Urban Sensing Networks");
    expect(
      document.querySelector(".studio-chat-session-note")?.textContent,
    ).toBe("Urban Sensing Networks");
    const open = document.querySelector<HTMLAnchorElement>(
      ".studio-chat-open-entry",
    );
    expect(open?.getAttribute("href")).toBe(
      "/studio/entities/post/urban-sensing",
    );
    expect(open?.getAttribute("title")).toBe("Open Urban Sensing Networks");
    click(open, "Open entry");
    expect(fixture.navigations).toContain(
      "/studio/entities/post/urban-sensing",
    );
  });

  it("starts a new chat from the phone bar without moving the current draft", async () => {
    const store = new StudioChatDraftStore();
    const key = studioChatDraftKey("/api/chat", "conversation-1");
    store.update(key, { text: "Still writing" });
    await fixture.mountChat(store);
    click(
      document.querySelector(
        '[data-studio-phone-action] [aria-label="New conversation"]',
      ),
      "New conversation in the phone bar",
    );
    expect(fixture.navigations).toEqual(["/chat"]);
    expect(store.read(key).text).toBe("Still writing");
    expect(store.read(studioChatDraftKey("/api/chat", null)).text).toBe("");
  });

  it("keeps the conversations in view, choosing one keeping messages and drafts", async () => {
    const store = new StudioChatDraftStore();
    store.update(studioChatDraftKey("/api/chat", "conversation-1"), {
      text: "Keep this draft",
    });
    await fixture.mountChat(store);
    await waitForSessions();
    expect(document.querySelector('[role="dialog"]')).toBeNull();
    expect(
      document.querySelector('aside[aria-label="Conversations"]'),
    ).not.toBeNull();
    expect(
      document.querySelector('.studio-chat-session[aria-current="true"]')
        ?.textContent,
    ).toContain("Launch narrative");
    const launch = [...document.querySelectorAll(".studio-chat-session")].find(
      (element) => element.textContent.includes("Launch narrative"),
    );
    click(launch, "Launch narrative session");
    await fixture.settle();
    expect(fixture.navigations).toContain("/chat?session=conversation-1");
    expect(document.querySelector<HTMLTextAreaElement>("textarea")?.value).toBe(
      "Keep this draft",
    );
    expect(document.querySelector("iframe")).toBeNull();
  });

  it("empties the composer as the message enters the transcript, before the response", async () => {
    const previous = fixture.chatFetch;
    let release = (): void => {};
    const accepted = new Promise<void>((resolve) => {
      release = resolve;
    });
    fixture.chatFetch = async (
      input: RequestInfo | URL,
      init?: RequestInit,
    ): Promise<Response> => {
      if (init?.method === "POST" && String(input).endsWith("/api/chat")) {
        await fixture.held(accepted);
        return new Response(`data: {"type":"finish"}\n\n`, {
          status: 200,
          headers: { "content-type": "text/event-stream" },
        });
      }
      return previous(input, init);
    };
    const store = new StudioChatDraftStore();
    const key = studioChatDraftKey("/api/chat", "conversation-1");
    store.update(key, { text: "Send me" });
    await fixture.mountChat(store);
    const form = document.querySelector<HTMLFormElement>(
      ".studio-chat-composer-form",
    );
    if (!form) throw new Error("Composer form missing");
    await act(async () => {
      form.dispatchEvent(
        new Event("submit", { bubbles: true, cancelable: true }),
      );
    });
    // The request has not been answered yet: the transcript owns the message
    // and the composer is already empty, so it never reads as unsent.
    expect(document.querySelector<HTMLTextAreaElement>("textarea")?.value).toBe(
      "",
    );
    expect(document.body.textContent).toContain("Send me");
    expect(store.read(key).text).toBe("");
    await act(async () => {
      release();
      await fixture.settle();
    });
    expect(document.querySelector<HTMLTextAreaElement>("textarea")?.value).toBe(
      "",
    );
  });

  it("restores the composer when the send is refused", async () => {
    const previous = fixture.chatFetch;
    fixture.chatFetch = async (
      input: RequestInfo | URL,
      init?: RequestInit,
    ): Promise<Response> => {
      if (init?.method === "POST" && String(input).endsWith("/api/chat")) {
        return new Response("Unavailable", { status: 503 });
      }
      return previous(input, init);
    };
    const store = new StudioChatDraftStore();
    const key = studioChatDraftKey("/api/chat", "conversation-1");
    store.update(key, { text: "Send me" });
    await fixture.mountChat(store);
    const form = document.querySelector<HTMLFormElement>(
      ".studio-chat-composer-form",
    );
    if (!form) throw new Error("Composer form missing");
    await act(async () => {
      form.dispatchEvent(
        new Event("submit", { bubbles: true, cancelable: true }),
      );
    });
    await fixture.settle();
    expect(document.querySelector<HTMLTextAreaElement>("textarea")?.value).toBe(
      "Send me",
    );
    expect(store.read(key).text).toBe("Send me");
  });
});
