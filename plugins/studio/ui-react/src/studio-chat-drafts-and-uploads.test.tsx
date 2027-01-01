/** @jsxImportSource react */
import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import { act } from "react";
import { StudioChatDraftStore } from "./studio-chat-drafts";
import { studioChatDraftKey } from "./studio-chat-draft-key";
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

describe("Studio Chat drafts and uploads", () => {
  it("restores each session's draft without persisting it outside the mounted Studio", async () => {
    const store = new StudioChatDraftStore();
    store.update(studioChatDraftKey("/api/chat", "conversation-1"), {
      text: "First unfinished message",
    });
    store.update(studioChatDraftKey("/api/chat", "conversation-2"), {
      text: "Second unfinished message",
    });
    await fixture.mountChat(store);
    expect(document.querySelector<HTMLTextAreaElement>("textarea")?.value).toBe(
      "First unfinished message",
    );
    await fixture.mountChat(store, "conversation-2");
    expect(document.querySelector<HTMLTextAreaElement>("textarea")?.value).toBe(
      "Second unfinished message",
    );
    await fixture.mountChat(store);
    expect(document.querySelector<HTMLTextAreaElement>("textarea")?.value).toBe(
      "First unfinished message",
    );
  });

  it("shows the new-conversation prompt while the disabled history query is pending", async () => {
    await fixture.mountChat(new StudioChatDraftStore(), null);
    expect(
      document.querySelector('section[aria-label="New conversation"]')
        ?.textContent,
    ).toContain(
      "No messages yet. Your draft stays in the composer until you send it.",
    );
    expect(document.body.textContent).not.toContain("Opening conversation…");
    expect(document.body.textContent).not.toContain("Working set");
  });

  it("does not reserve an empty desktop conversation rail", async () => {
    const previous = fixture.chatFetch;
    fixture.chatFetch = async (
      input: RequestInfo | URL,
      init?: RequestInit,
    ): Promise<Response> =>
      String(input) === "/api/chat/sessions"
        ? Response.json({ sessions: [] })
        : previous(input, init);
    await fixture.mountChat(new StudioChatDraftStore(), null);
    expect(document.querySelector(".studio-chat-sessions")).toBeNull();
    expect(
      document.querySelector('section[aria-label="New conversation"]'),
    ).not.toBeNull();
  });

  it("can review a refused prompt and its files after sending another message and changing conversations", async () => {
    const store = new StudioChatDraftStore();
    const key = studioChatDraftKey("/api/chat", "conversation-1");
    store.update(key, {
      text: "Earlier",
      uploads: [
        {
          id: "file",
          ref: { kind: "upload", id: "file" },
          filename: "earlier.txt",
          mediaType: "text/plain",
          sizeBytes: 8,
          createdAt: "2026-09-05T12:00:00Z",
          url: "/api/chat/uploads/file",
          downloadUrl: "/api/chat/uploads/file?download=true",
        },
      ],
    });
    const original = store.read(key);
    const previous = fixture.chatFetch;
    const posts: string[] = [];
    fixture.chatFetch = async (input, init): Promise<Response> => {
      if (String(input) !== "/api/chat" || init?.method !== "POST")
        return previous(input, init);
      posts.push(String(init.body));
      if (posts.length === 1) {
        store.update(key, { text: "Later" });
        return new Response("Unavailable", { status: 503 });
      }
      return new Response('data: {"type":"finish"}\n\n', {
        headers: { "Content-Type": "text/event-stream" },
      });
    };
    const review = (): HTMLButtonElement | undefined =>
      [...document.querySelectorAll("button")].find(
        (el) => el.textContent === "Review retry in composer",
      );
    await fixture.mountChat(store);
    click(document.querySelector('[aria-label="Send message"]'), "Send");
    await fixture.settle();
    expect(store.read(key)).toEqual({ text: "Later", uploads: [] });
    expect(review()?.disabled).toBe(true);
    click(document.querySelector('[aria-label="Send message"]'), "Send");
    await fixture.settle();
    expect(posts[1]).toContain("Later");
    expect(posts[1]).not.toContain("data-upload");
    await fixture.mountChat(store, "conversation-2");
    expect(review()).toBeUndefined();
    await fixture.mountChat(store);
    click(review(), "Review earlier request");
    await fixture.settle();
    expect(store.read(key)).toEqual(original);
    expect(posts).toHaveLength(2);
  });

  for (const sessionId of ["conversation-1", null]) {
    it(`keeps a rejected send in ${sessionId ?? "a new conversation"} for correction or retry`, async () => {
      const store = new StudioChatDraftStore(),
        key = studioChatDraftKey("/api/chat", sessionId);
      store.update(key, { text: "Keep this if sending fails" });
      const previous = fixture.chatFetch;
      fixture.chatFetch = async (
        input: RequestInfo | URL,
        init?: RequestInit,
      ): Promise<Response> =>
        String(input) === "/api/chat" && init?.method === "POST"
          ? new Response("Unavailable", { status: 503 })
          : previous(input, init);
      await fixture.mountChat(store, sessionId);
      click(document.querySelector('[aria-label="Send message"]'), "Send");
      await fixture.settle();
      expect(store.read(key).text).toBe("Keep this if sending fails");
      expect(
        document.querySelector<HTMLTextAreaElement>("textarea")?.value,
      ).toBe("Keep this if sending fails");
      expect(document.querySelector('[role="alert"]')).not.toBeNull();
      expect(
        document.querySelectorAll('.studio-chat-turn[data-role="user"]'),
      ).toHaveLength(0);
      expect(fixture.navigations).toHaveLength(0);
    });
  }

  it("only adds reviewed speech to the draft and ignores results after cancellation", async () => {
    const store = new StudioChatDraftStore();
    const key = studioChatDraftKey("/api/chat", "conversation-1");
    store.update(key, { text: "Already typed" });
    let finish = (): void => {
      throw new Error("Not listening");
    };
    let cancelled = 0;
    window.SpeechRecognition = class {
      onresult = (_event: {
        results: ArrayLike<ArrayLike<{ transcript: string }>>;
      }): void => {};
      onend = (): void => {};
      onerror = (): void => {};
      start(): void {
        finish = (): void => {
          this.onresult({ results: [[{ transcript: "voice text" }]] });
          this.onend();
        };
      }
      abort(): void {
        cancelled++;
      }
    };
    await fixture.mountChat(store);
    const choose = (name: string): void =>
      click(
        [...document.querySelectorAll("button")].find(
          (el) => el.textContent.trim() === name,
        ),
        name,
      );
    click(document.querySelector('[aria-label="Dictate message"]'), "Dictate");
    await fixture.settle();
    choose("Start listening");
    await fixture.settle();
    choose("Cancel listening");
    await act(async () => finish());
    expect(cancelled).toBe(1);
    expect(
      document.querySelector<HTMLTextAreaElement>('[aria-label="Transcript"]')
        ?.value,
    ).toBe("");
    choose("Start listening");
    await act(async () => finish());
    expect(store.read(key).text).toBe("Already typed");
    choose("Add to draft");
    await fixture.settle();
    expect(store.read(key).text).toBe("Already typed voice text");
  });

  it("keeps typed text when microphone access is denied and never sends a message", async () => {
    const store = new StudioChatDraftStore();
    const key = studioChatDraftKey("/api/chat", "conversation-1");
    store.update(key, { text: "Keep me" });
    window.SpeechRecognition = class {
      onresult = (): void => {};
      onend = (): void => {};
      onerror = (): void => {};
      start(): void {
        throw new Error("Denied");
      }
      abort(): void {}
    };
    await fixture.mountChat(store);
    click(document.querySelector('[aria-label="Dictate message"]'), "Dictate");
    await fixture.settle();
    click(
      [...document.querySelectorAll("button")].find(
        (b) => b.textContent === "Start listening",
      ),
      "Start",
    );
    await fixture.settle();
    expect(document.body.textContent).toContain("Voice input is unavailable");
    expect(store.read(key).text).toBe("Keep me");
    expect(document.querySelector('[data-role="user"]')).toBeNull();
  });

  it("keeps an unresolved file with its original draft when reviewing a memory", async () => {
    const transport = fixture.chatFetch;
    fixture.chatFetch = async (input, init): Promise<Response> => {
      if (String(input).startsWith("/api/chat/messages?"))
        return Response.json({
          messages: [
            { role: "user", id: "one", content: "We agreed to plant trees." },
          ],
        });
      if (String(input) === "/api/chat/uploads")
        return new Response("Offline", { status: 503 });
      return transport(input, init);
    };
    const store = new StudioChatDraftStore();
    const key = studioChatDraftKey("/api/chat", "conversation-1");
    store.update(key, { text: "Private draft" });
    await fixture.mountChat(store);
    const picker = document.querySelector("input[type=file]");
    if (!picker) throw Error("Missing file picker");
    Object.defineProperty(picker, "files", {
      value: [new File(["private"], "private.txt")],
    });
    await act(async () => {
      picker.dispatchEvent(new Event("change", { bubbles: true }));
    });
    await fixture.settle();
    await fixture.openDetails();
    const section = [...document.querySelectorAll("details")].find(
      (el) =>
        el.querySelector("summary")?.textContent === "Conversation memory",
    );
    if (!section) throw Error("Missing memory section");
    await act(async () => {
      section.open = true;
      section.dispatchEvent(new Event("toggle"));
    });
    await fixture.settle();
    const buttons = [...section.querySelectorAll("button")];
    click(
      buttons.find((b) => b.textContent === "Use quote"),
      "Use quote",
    );
    await fixture.settle();
    expect(section.querySelector("textarea")?.value).toBe(
      "We agreed to plant trees.",
    );
    expect(
      buttons.find((b) => b.textContent === "Draft restricted memory request")
        ?.disabled,
    ).toBe(true);
    expect(section.textContent).not.toContain("Turn this chat into a playbook");
    expect(store.read(key).text).toBe("Private draft");
    expect(store.hasOtherDrafts(key)).toBe(false);
  });

  it("passes dropped files and clipboard images through upload without sending", async () => {
    const transport = fixture.chatFetch;
    const names: string[] = [];
    fixture.chatFetch = async (input, init): Promise<Response> => {
      if (String(input) !== "/api/chat/uploads") return transport(input, init);
      const file =
        init?.body instanceof FormData ? init.body.get("file") : null;
      if (!(file instanceof File)) throw new Error("No file");
      names.push(file.name);
      return Response.json({ error: "Upload refused" }, { status: 400 });
    };
    await fixture.mountChat(new StudioChatDraftStore());
    const field = document.querySelector("textarea");
    if (!field) throw new Error("No composer");
    for (const type of ["drop", "paste"]) {
      const event = new Event(type, { bubbles: true, cancelable: true });
      Object.defineProperty(
        event,
        type === "drop" ? "dataTransfer" : "clipboardData",
        {
          value: {
            files: [new File(["file"], `${type}.png`, { type: "image/png" })],
          },
        },
      );
      await act(async () => {
        field.dispatchEvent(event);
      });
      await fixture.settle();
      expect(event.defaultPrevented).toBe(true);
    }
    expect(names).toEqual(["drop.png", "paste.png"]);
    expect(
      document.querySelector('[aria-label="Retry uploading paste.png"]'),
    ).not.toBeNull();
  });

  it("keeps successful uploads when another file fails and retries only that file", async () => {
    const store = new StudioChatDraftStore();
    const key = studioChatDraftKey("/api/chat", "conversation-1");
    const attempts: string[] = [];
    const previous = fixture.chatFetch;
    fixture.chatFetch = async (
      input: RequestInfo | URL,
      init?: RequestInit,
    ): Promise<Response> => {
      if (String(input) !== "/api/chat/uploads") return previous(input, init);
      if (!(init?.body instanceof FormData))
        throw new Error("Missing upload form");
      const file = init.body.get("file");
      if (!(file instanceof File)) throw new Error("Missing file");
      attempts.push(file.name);
      if (
        file.name === "retry.txt" &&
        attempts.filter((name) => name === file.name).length === 1
      )
        return Response.json(
          { error: "Temporary upload failure" },
          { status: 503 },
        );
      const id = `upload-${crypto.randomUUID()}`;
      return Response.json({
        id,
        ref: { kind: "upload", id },
        filename: file.name,
        mediaType: "text/plain",
        sizeBytes: file.size,
        createdAt: "2026-09-11T12:00:00Z",
        url: `/api/chat/uploads/${file.name}`,
        downloadUrl: `/api/chat/uploads/${file.name}?download=true`,
      });
    };
    await fixture.mountChat(store);
    const picker =
      document.querySelector<HTMLInputElement>('input[type="file"]');
    if (!picker) throw new Error("No upload picker");
    Object.defineProperty(picker, "files", {
      value: [new File(["ok"], "ready.txt"), new File(["retry"], "retry.txt")],
    });
    await act(async () =>
      picker.dispatchEvent(new Event("change", { bubbles: true })),
    );
    await fixture.settle();
    expect(store.read(key).uploads.map((upload) => upload.filename)).toEqual([
      "ready.txt",
    ]);
    expect(document.body.textContent).toContain("1 of 2 ready · 1 failed");
    expect(document.body.textContent).toContain(
      "Chat API could not upload file (503)",
    );
    expect(
      document.querySelector<HTMLButtonElement>('[aria-label="Send message"]')
        ?.disabled,
    ).toBe(true);
    click(
      document.querySelector('[aria-label="Retry uploading retry.txt"]'),
      "Retry file",
    );
    await fixture.settle();
    expect(attempts).toEqual(["ready.txt", "retry.txt", "retry.txt"]);
    expect(store.read(key).uploads.map((upload) => upload.filename)).toEqual([
      "ready.txt",
      "retry.txt",
    ]);
    expect(
      document.querySelector('[aria-label="File upload progress"]'),
    ).toBeNull();
    expect(
      document.querySelector<HTMLButtonElement>('[aria-label="Send message"]')
        ?.disabled,
    ).toBe(false);
  });

  it("does not attach a late upload to another session", async () => {
    const store = new StudioChatDraftStore();
    const previous = fixture.chatFetch;
    let complete: ((response: Response) => void) | undefined;
    fixture.chatFetch = async (
      input: RequestInfo | URL,
      init?: RequestInit,
    ): Promise<Response> => {
      if (String(input) === "/api/chat/uploads")
        return fixture.held(
          new Promise<Response>((resolve) => {
            complete = resolve;
          }),
        );
      return previous(input, init);
    };
    await fixture.mountChat(store);
    const picker =
      document.querySelector<HTMLInputElement>('input[type="file"]');
    if (!picker) throw new Error("No upload picker");
    Object.defineProperty(picker, "files", {
      value: [new File(["text"], "late.txt")],
    });
    await act(async () =>
      picker.dispatchEvent(new Event("change", { bubbles: true })),
    );
    expect(document.body.textContent).toContain("Uploading…");
    await fixture.mountChat(store, "conversation-2");
    const id = `upload-${crypto.randomUUID()}`;
    await act(async () =>
      complete?.(
        Response.json({
          id,
          ref: { kind: "upload", id },
          filename: "late.txt",
          mediaType: "text/plain",
          sizeBytes: 4,
          createdAt: "2026-09-11T12:00:00Z",
          url: `/api/chat/uploads/${id}`,
          downloadUrl: `/api/chat/uploads/${id}?download=true`,
        }),
      ),
    );
    await fixture.settle();
    expect(
      store.read(studioChatDraftKey("/api/chat", "conversation-2")).uploads,
    ).toHaveLength(0);
    expect(document.body.textContent).not.toContain("late.txt");
  });

  it("keeps attached drafts reachable and allows removing an attachment without sending it", async () => {
    const store = new StudioChatDraftStore(),
      key = studioChatDraftKey("/api/chat", "conversation-1");
    store.update(key, {
      uploads: [
        {
          id: "upload-1",
          ref: { kind: "upload", id: "upload-1" },
          filename: "notes.txt",
          mediaType: "text/plain",
          sizeBytes: 3,
          createdAt: "2026-09-05T12:00:00Z",
          url: "/api/chat/uploads/upload-1",
          downloadUrl: "/api/chat/uploads/upload-1?download=true",
        },
      ],
    });
    await fixture.mountChat(store);
    await fixture.openDetails();
    expect(
      document.querySelector<HTMLButtonElement>(".studio-chat-header-action")
        ?.disabled,
    ).toBe(true);
    expect(
      document.querySelector<HTMLButtonElement>(
        '[aria-label="Delete conversation"]',
      )?.disabled,
    ).toBe(true);
    click(
      document.querySelector('[aria-label="Remove notes.txt from message"]'),
      "Remove attachment",
    );
    await fixture.settle();
    expect(store.read(key).uploads).toHaveLength(0);
    expect(store.hasDrafts()).toBe(false);
    expect(
      document.querySelector<HTMLButtonElement>(
        '[aria-label="Delete conversation"]',
      )?.disabled,
    ).toBe(false);
    expect(
      document.querySelector<HTMLButtonElement>(".studio-chat-header-action")
        ?.disabled,
    ).toBe(false);
  });
});
