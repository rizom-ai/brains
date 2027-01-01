/** @jsxImportSource react */
import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { Window } from "happy-dom";
import {
  createChatClient,
  chatMessageRequestSchema,
  CHAT_CONVERSATION_ID_HEADER,
  type GuestChatSessionResponse,
} from "@brains/contracts/chat";
import { GuestApp } from "./GuestApp";
import type { GuestBoxCopy } from "./guest-box-types";
const boxCopy: GuestBoxCopy = {
  title: "Ask this brain",
  notice: "Public chat",
  inputHint: "Your question",
  topicsLabel: "Try:",
  topics: ["Energy efficiency"],
};
import { deferred } from "@brains/utils/deferred";
import { installDomGlobals, type RestoreGlobals } from "@brains/test-utils";

let restoreGlobals: RestoreGlobals;
let dom: Window;
let root: Root;
const id = `guest-${"a".repeat(64)}`;
let calls: { path: string; body: unknown; method: string }[];
let available: boolean;
let interrupted: boolean;
let lostResponse: boolean;
let incompleteHistory: boolean;
let unavailableHistory: boolean;
let receiptActive: boolean;
let held: boolean;
let deleted: boolean;
/** What the brain answers a question with instead of an answer, if set. */
let refusal: { status: number; body: unknown } | undefined;
/** What the brain answers a session with while it opens none. */
let closed: { status: number; body: unknown };
let lockNames: string[];
const session = {
  expiresAt: Date.now() + 3600000,
  provider: "Mock provider",
  notice: "Do not share sensitive text.",
  deletionLimitations: "Provider records are separate.",
  retention: { idleSeconds: 3600, maxAgeSeconds: 7200 },
  messageCharacters: 4000,
  canSend: true,
};
const sourceCard = {
  kind: "sources",
  id: "sources:tool-results",
  sources: [
    {
      id: "note:evidence",
      entityId: "evidence",
      entityType: "note",
      source: "note",
      title: "Public evidence",
      url: "https://example.org/source",
      provenance: { diagnostic: "PRIVATE" },
    },
  ],
};
const history = [
  { id: "old", role: "user", content: "Before refresh" },
  {
    id: "answer",
    role: "assistant",
    cards: [
      sourceCard,
      { ...sourceCard, id: "sources:context", title: "PRIVATE CONTEXT" },
    ],
    content:
      "A **public** answer. ![tracker](https://tracker.invalid/image) <script>bad()</script> [unsafe](javascript:alert(1))",
  },
];

beforeEach(() => {
  dom = new Window({ url: "https://brain.test/ask" });
  lockNames = [];
  // Happy DOM does not implement Web Locks. Native cross-tab coordination is
  // exercised separately in Chromium; these are single-mount transport tests.
  Object.defineProperty(dom.navigator, "locks", {
    configurable: true,
    value: {
      request: async (
        name: string,
        _options: LockOptions,
        callback: () => Promise<GuestChatSessionResponse>,
      ): Promise<GuestChatSessionResponse> => {
        lockNames.push(name);
        return callback();
      },
    },
  });
  restoreGlobals = installDomGlobals(dom, {
    sessionStorage: dom.sessionStorage,
    Event: dom.Event,
    MutationObserver: dom.MutationObserver,
    ResizeObserver: dom.ResizeObserver,
    getComputedStyle: dom.getComputedStyle.bind(dom),
  });
  const container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
  calls = [];
  session.expiresAt = Date.now() + 3600000;
  available = true;
  interrupted = false;
  lostResponse = false;
  incompleteHistory = false;
  unavailableHistory = false;
  receiptActive = false;
  held = false;
  deleted = false;
  refusal = undefined;
  closed = { status: 503, body: { error: "unavailable" } };
});
afterEach(async (): Promise<void> => {
  await act(async (): Promise<void> => root.unmount());
  await dom.happyDOM.abort();
  dom.close();
  restoreGlobals();
});
async function mount(
  options: {
    box?: GuestBoxCopy;
    withContent?: boolean;
    initialDraft?: string;
    initialSubmit?: boolean;
  } = {},
): Promise<void> {
  const client = createChatClient({
    apiPath: "/api/chat/guest",
    fetch: async (input, init): Promise<Response> => {
      const path = String(input);
      const body: unknown =
        typeof init?.body === "string" ? JSON.parse(init.body) : undefined;
      calls.push({ path, body, method: init?.method ?? "GET" });
      if (path.endsWith("/session"))
        return available
          ? Response.json({
              ...session,
              presentation:
                options.withContent === false
                  ? undefined
                  : {
                      title: options.box?.title ?? "Authored welcome",
                      introduction:
                        options.box?.notice ?? "Authored introduction",
                      topics: options.box?.topics ?? [
                        "What ideas shape this Brain?",
                      ],
                    },
            })
          : Response.json(closed.body, { status: closed.status });
      if (path.includes("/messages?") && unavailableHistory)
        return Response.json(
          { error: "Conversation unavailable" },
          { status: 404 },
        );
      if (path.includes("/messages?"))
        return Response.json({
          messages: incompleteHistory ? history.slice(0, 1) : history,
          ...(path.includes("submissionId=")
            ? {
                submission: {
                  conversationId: id,
                  state:
                    incompleteHistory || receiptActive ? "active" : "completed",
                },
              }
            : {}),
        });
      if (init?.method === "DELETE") {
        deleted = true;
        return Response.json({ deleted: true });
      }
      if (path === "/api/chat/guest" && refusal)
        return Response.json(refusal.body, { status: refusal.status });
      if (path === "/api/chat/guest" && lostResponse)
        throw new TypeError("PRIVATE transport diagnostic");
      if (path === "/api/chat/guest" && held)
        // The answer has started and stays open, so the box is still waiting.
        return new Response(
          new ReadableStream({
            start(controller): void {
              controller.enqueue(
                new TextEncoder().encode(
                  [
                    { type: "text-start", id: "answer" },
                    { type: "text-delta", id: "answer", delta: "Partial" },
                  ]
                    .map((event) => `data: ${JSON.stringify(event)}\n\n`)
                    .join(""),
                ),
              );
            },
          }),
          {
            headers: {
              [CHAT_CONVERSATION_ID_HEADER]: id,
              "Content-Type": "text/event-stream",
            },
          },
        );
      if (path === "/api/chat/guest")
        return new Response(
          [
            { type: "text-start", id: "answer" },
            {
              type: "text-delta",
              id: "answer",
              delta: "An actual transport reply",
            },
            { type: "data-sources", id: sourceCard.id, data: sourceCard },
            ...(interrupted
              ? []
              : [
                  { type: "text-end", id: "answer" },
                  { type: "finish", finishReason: "stop" },
                ]),
          ]
            .map((event) => `data: ${JSON.stringify(event)}\n\n`)
            .join(""),
          {
            headers: {
              [CHAT_CONVERSATION_ID_HEADER]: id,
              "Content-Type": "text/event-stream",
            },
          },
        );
      throw new Error("Unexpected transport");
    },
  });
  await act(async (): Promise<void> => {
    root.render(<GuestApp client={client} {...options} box={!!options.box} />);
  });
}
async function click(label: string): Promise<void> {
  const button = [...document.querySelectorAll("button")].find(
    (element) =>
      element.textContent.includes(label) ||
      element.getAttribute("aria-label") === label,
  );
  if (!button) throw new Error(`Missing button: ${label}`);
  await act(async (): Promise<void> => button.click());
}
/**
 * The box's scroll region with declared geometry: happy-dom reports zero for
 * every layout box, so it gets 1000px of content inside a 200px viewport.
 */
function boxRegion(): HTMLElement {
  const region = document.querySelector<HTMLElement>(".brain-box-scroll");
  if (!region) throw new Error("Missing box scroll region");
  Object.defineProperty(region, "scrollHeight", {
    value: 1000,
    configurable: true,
  });
  Object.defineProperty(region, "clientHeight", {
    value: 200,
    configurable: true,
  });
  return region;
}
async function scrollRegion(region: HTMLElement, top: number): Promise<void> {
  region.scrollTop = top;
  await act(async (): Promise<void> => {
    region.dispatchEvent(new Event("scroll", { bubbles: false }));
  });
}
/** Every question that reached the brain. */
function sends(): typeof calls {
  return calls.filter((call) => call.path === "/api/chat/guest");
}
async function ask(text: string): Promise<void> {
  const textarea = document.querySelector<
    HTMLInputElement | HTMLTextAreaElement
  >("textarea, input");
  if (!textarea) throw new Error("Missing composer");
  await act(async (): Promise<void> => {
    textarea.value = text;
    textarea.dispatchEvent(new Event("input", { bubbles: true }));
  });
  await act(async (): Promise<void> => {
    document
      .querySelector("form")
      ?.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
  });
}

describe("public Ask UI with mocked Chat transport", () => {
  it("omits optional welcome and topics when no authored entity is available", async () => {
    await mount({ withContent: false });
    expect(document.querySelector(".guest-empty h2")).toBeNull();
    expect(document.querySelectorAll(".guest-topic")).toHaveLength(0);
    expect(document.querySelector("textarea")).not.toBeNull();
    expect(
      calls.filter((call) => call.path === "/api/chat/guest"),
    ).toHaveLength(0);
  });
  it("does not revive the old host-page welcome in embedded chat", async () => {
    await mount({ box: boxCopy, withContent: false });
    expect(document.querySelector(".brain-box-welcome")).toBeNull();
    expect(document.body.textContent).not.toContain(boxCopy.title);
    expect(document.querySelector("textarea")?.getAttribute("aria-label")).toBe(
      "Your question",
    );
  });
  it("presents standalone Ask as one conversation card with quiet, accessible controls", async () => {
    await mount();
    expect(document.querySelector(".guest-card")).not.toBeNull();
    expect(document.querySelector(".guest-introduction > p")).toBeNull();
    expect(document.querySelector(".guest-below > p")).toBeNull();
    expect(
      document.querySelector(".guest-card .guest-transcript-scroll"),
    ).not.toBeNull();
    expect(
      document.querySelector(".guest-conversation-menu .guest-tools"),
    ).not.toBeNull();
    expect(
      document.querySelector<HTMLDetailsElement>(".guest-conversation-menu")
        ?.open,
    ).toBe(false);
    expect(
      document.querySelector<HTMLDetailsElement>(".guest-disclosure")?.open,
    ).toBe(false);
    expect(document.body.textContent).not.toContain("Private conversation");
    expect(document.body.textContent).not.toContain("Illustrative answer");
    expect(calls.filter((c) => c.path === "/api/chat/guest")).toHaveLength(0);
  });

  it("closes the conversation menu before showing deletion confirmation", async () => {
    sessionStorage.setItem("brain-ask-conversation", id);
    await mount();
    const menu = document.querySelector<HTMLDetailsElement>(
      ".guest-conversation-menu",
    );
    if (!menu) throw new Error("Missing conversation menu");
    menu.open = true;
    await click("Delete conversation");
    expect(menu.open).toBe(false);
    expect(document.querySelector(".guest-delete")).not.toBeNull();
    expect(deleted).toBe(false);
  });

  it("fills a standalone topic without submitting or losing the editable draft", async () => {
    await mount();
    const topic = document.querySelector<HTMLButtonElement>(".guest-topic");
    expect(topic).not.toBeNull();
    await act(async () => topic?.click());
    expect(document.querySelector<HTMLTextAreaElement>("textarea")?.value).toBe(
      "What ideas shape this Brain?",
    );
    expect(calls.filter((c) => c.path === "/api/chat/guest")).toHaveLength(0);
    await ask("My edited question");
    expect(calls.filter((c) => c.path === "/api/chat/guest")).toHaveLength(1);
    expect(document.querySelector(".guest-empty")).toBeNull();
  });

  it("uses the existing box and continues the same conversation in standalone Ask without replay", async () => {
    await mount({ box: boxCopy, initialDraft: "An editable suggestion" });
    expect(document.querySelector("main")).toBeNull();
    expect(document.querySelector(".guest-tools")).toBeNull();
    expect(document.querySelector(".guest-panel")).toBeNull();
    expect(document.querySelector("textarea")?.value).toBe(
      "An editable suggestion",
    );
    expect(
      calls.filter((call) => call.path === "/api/chat/guest"),
    ).toHaveLength(0);
    await ask("A deliberate question");
    expect(document.querySelector('a[href="/ask"]')?.textContent).toContain(
      "Full chat",
    );
    expect(sessionStorage.getItem("brain-ask-conversation")).toBe(id);
    await act(async (): Promise<void> => root.unmount());
    const container = document.body.firstElementChild;
    if (!container) throw new Error("Missing root");
    root = createRoot(container);
    await mount();
    expect(
      document.querySelector('.guest-ask section[aria-label="Public Ask"]'),
    ).not.toBeNull();
    expect(document.querySelector("main")).toBeNull(); // The host owns the page landmark.
    expect(
      calls.some((call) => call.path === `/api/chat/guest/messages?id=${id}`),
    ).toBe(true);
    expect(
      calls.filter((call) => call.path === "/api/chat/guest"),
    ).toHaveLength(1);
  });
  it("fills the existing box from a topic without sending or adding management controls", async () => {
    await mount({ box: boxCopy });
    await click("Energy efficiency");
    expect(
      document
        .querySelector(".prompt-row textarea")
        ?.getAttribute("aria-label"),
    ).toBe(boxCopy.title);
    expect(document.querySelector("textarea")?.value).toBe("Energy efficiency");
    expect(document.body.textContent).not.toContain("New conversation");
    expect(document.body.textContent).not.toContain("Delete conversation");
    expect(
      calls.filter((call) => call.path === "/api/chat/guest"),
    ).toHaveLength(0);
  });

  it("opens the box empty on every load, even with a conversation saved in this tab", async () => {
    sessionStorage.setItem("brain-ask-conversation", id);
    sessionStorage.setItem("brain-ask-conversation-list", JSON.stringify([id]));
    await mount({ box: boxCopy });
    expect(
      calls.filter((call) => call.path.includes("/messages?")),
    ).toHaveLength(0);
    expect(document.body.textContent).not.toContain(
      "An actual transport reply",
    );
    await ask("A fresh question");
    const send = calls.find((call) => call.path === "/api/chat/guest");
    if (!send) throw new Error("Question was not sent");
    expect(send.body).toEqual({ messages: expect.any(Array) });
  });

  it("checks an interrupted box answer using history only and preserves partial text", async () => {
    interrupted = true;
    incompleteHistory = true;
    await mount({ box: boxCopy });
    await ask("A question to check");
    expect(document.body.textContent).toContain("An actual transport reply");
    await click("Check answer");
    expect(document.body.textContent).toContain("An actual transport reply");
    expect(document.body.textContent).toContain(
      "No complete answer is confirmed yet",
    );
    incompleteHistory = false;
    await click("Check answer");
    expect(document.body.textContent).not.toContain(
      "No complete answer is confirmed yet",
    );
    expect(
      calls.filter((call) => call.path === "/api/chat/guest"),
    ).toHaveLength(1);
  });

  it("does not mistake an earlier answer for completion of a different pending submission", async () => {
    interrupted = true;
    receiptActive = true;
    await mount({ box: boxCopy });
    await ask("My current question");
    await click("Check answer");
    expect(document.body.textContent).toContain(
      "No complete answer is confirmed yet",
    );
    expect(document.body.textContent).toContain("My current question");
    expect(
      document.querySelector('button[type="submit"]')?.hasAttribute("disabled"),
    ).toBe(true);
    expect(
      calls.filter((call) => call.path === "/api/chat/guest"),
    ).toHaveLength(1);
  });

  it("keeps an uncertain question and draft through a failed and then explicit separate start", async () => {
    lostResponse = true;
    await mount({ box: boxCopy });
    await ask("Preserve my uncertain question");
    expect(document.body.textContent).toContain("Connection lost");
    expect(document.body.textContent).not.toContain("Recovery unavailable");
    expect(
      [...document.querySelectorAll("button")].some(
        (button) => button.textContent === "Check answer",
      ),
    ).toBe(false);
    await ask("My new draft");
    expect(
      calls.filter((call) => call.path === "/api/chat/guest"),
    ).toHaveLength(1);
    await click("New question");
    available = false;
    await click("Continue");
    expect(document.body.textContent).toContain(
      "Preserve my uncertain question",
    );
    expect(document.querySelector("textarea")?.value).toBe("My new draft");
    available = true;
    await click("Continue");
    expect(document.body.textContent).toContain("Earlier text · not resent");
    expect(document.body.textContent).toContain(
      "Preserve my uncertain question",
    );
    expect(document.querySelector("textarea")?.value).toBe("My new draft");
    expect(
      calls.filter((call) => call.path === "/api/chat/guest"),
    ).toHaveLength(1);
    lostResponse = false;
    await ask("A deliberate separate question");
    const sends = calls.filter((call) => call.path === "/api/chat/guest");
    expect(sends).toHaveLength(2);
    expect(sends[1]?.body).not.toHaveProperty("id");
    expect(deleted).toBe(false);
  });

  it("offers a new question when the conversation has reached its limit, as the full page does", async () => {
    await mount({ box: boxCopy });
    await ask("A first question");
    refusal = { status: 429, body: { error: "conversation-limit" } };
    await ask("One question too many");
    expect(document.body.textContent).toContain(
      "This conversation has reached its limit",
    );
    // Nothing more goes to this conversation.
    await ask("And another");
    expect(sends()).toHaveLength(2);
    refusal = undefined;
    await click("New question");
    await click("Continue");
    await ask("A separate question");
    expect(sends()).toHaveLength(3);
    expect(sends()[2]?.body).not.toHaveProperty("id");
    expect(document.body.textContent).toContain("An actual transport reply");
  });

  it.each([
    ["visitor-busy"],
    ["deployment-busy"],
    ["visitor-rate-limit"],
    ["deployment-rate-limit"],
    ["network-busy"],
    ["network-rate-limit"],
  ])(
    "reopens by itself once a %s refusal has passed, and says so",
    async (reason) => {
      await mount({ box: boxCopy });
      refusal = {
        status: 429,
        body: { error: reason, retryAfterSeconds: 1 },
      };
      await ask("Asked too soon");
      expect(document.body.textContent).toContain(
        "You can ask again in less than a minute.",
      );
      await ask("Still too soon");
      expect(sends()).toHaveLength(1);
      refusal = undefined;
      await act(async (): Promise<void> => {
        await new Promise((resolve) => setTimeout(resolve, 1100));
      });
      expect(document.body.textContent).toContain("You can ask again.");
      expect(document.body.textContent).toContain("Asked too soon");
      await ask("Asked in time");
      expect(sends()).toHaveLength(2);
      expect(document.body.textContent).toContain("An actual transport reply");
    },
  );

  it("does not offer to check for an answer to a refused follow-up", async () => {
    await mount({ box: boxCopy });
    await ask("A first question");
    refusal = {
      status: 429,
      body: { error: "visitor-rate-limit", retryAfterSeconds: 60 },
    };
    await ask("A refused follow-up");
    expect(document.body.textContent).toContain("You can ask again in");
    expect(document.body.textContent).not.toContain("Check answer");
  });

  it("says chat is closed once the site's allowance is used up, and offers nothing that pretends otherwise", async () => {
    await mount({ box: boxCopy });
    refusal = { status: 429, body: { error: "budget-exhausted" } };
    await ask("One question past the allowance");
    expect(document.body.textContent).toContain("Chat is closed for now.");
    expect(
      [...document.querySelectorAll("button")].map(
        (button) => button.textContent,
      ),
    ).not.toContainAnyValues([
      "New question",
      "Check availability",
      "Check answer",
    ]);
    await ask("Asked again anyway");
    expect(sends()).toHaveLength(1);
  });

  it("says chat is unavailable when the brain turns a question away unrun, keeps the question, and is not offered until it is back", async () => {
    await mount({ box: boxCopy });
    refusal = { status: 503, body: { error: "unavailable" } };
    available = false;
    await ask("A question the record has no room for");
    expect(document.body.textContent).toContain(
      "Chat isn’t available right now.",
    );
    expect(document.body.textContent).not.toContain("Connection lost");
    expect(document.querySelector("textarea")?.value).toBe(
      "A question the record has no room for",
    );
    await click("Check availability");
    expect(document.body.textContent).toContain(
      "Chat is unavailable. Your text stays here; nothing was sent.",
    );
    expect(sends()).toHaveLength(1);
    refusal = undefined;
    available = true;
    await click("Check availability");
    await act(async (): Promise<void> => {
      document
        .querySelector("form")
        ?.dispatchEvent(
          new Event("submit", { bubbles: true, cancelable: true }),
        );
    });
    expect(sends()).toHaveLength(2);
    expect(document.body.textContent).toContain("An actual transport reply");
  });

  it.each([{ box: boxCopy }, {}])(
    "says that too much came from the visitor's network, and when to come back, where chat cannot be opened",
    async (options) => {
      available = false;
      closed = {
        status: 429,
        body: { error: "network-rate-limit", retryAfterSeconds: 1_200 },
      };
      await mount(options);
      expect(document.body.textContent).toContain(
        "Too many questions came from your network. Everyone on it counts together. You can ask again in about 20 minutes.",
      );
    },
  );

  it("offers a new question after a limit the brain gave no reason for", async () => {
    await mount({ box: boxCopy });
    refusal = { status: 429, body: { error: "Too many requests" } };
    await ask("A refused question");
    expect(document.body.textContent).toContain(
      "No more questions can be sent right now.",
    );
    refusal = undefined;
    await click("New question");
    await click("Continue");
    await ask("A separate question");
    expect(sends()).toHaveLength(2);
    expect(document.body.textContent).toContain("An actual transport reply");
  });

  it("preserves oversized text and never sends it, including an initial send intent", async () => {
    const long = "x".repeat(4010);
    await mount({ box: boxCopy, initialDraft: long, initialSubmit: true });
    expect(document.querySelector("textarea")?.value).toBe(long);
    expect(document.body.textContent).toContain("10 characters over the limit");
    expect(
      calls.filter((call) => call.path === "/api/chat/guest"),
    ).toHaveLength(0);
    await ask("A shorter question");
    expect(
      calls.filter((call) => call.path === "/api/chat/guest"),
    ).toHaveLength(1);
  });

  it("honors an explicit pre-mount send exactly once", async () => {
    await mount({
      box: boxCopy,
      initialDraft: "I clicked the arrow",
      initialSubmit: true,
    });
    expect(
      calls.filter((call) => call.path === "/api/chat/guest"),
    ).toHaveLength(1);
    expect(document.body.textContent).toContain("An actual transport reply");
  });

  it("ends the initial intent after unavailable access; checking availability does not send", async () => {
    available = false;
    await mount({
      box: boxCopy,
      initialDraft: "Keep this question",
      initialSubmit: true,
    });
    available = true;
    await click("Check availability");
    expect(document.querySelector("textarea")?.value).toBe(
      "Keep this question",
    );
    expect(
      calls.filter((call) => call.path === "/api/chat/guest"),
    ).toHaveLength(0);
  });

  it("restores incomplete history honestly without replay and allows an explicit reload", async () => {
    sessionStorage.setItem("brain-ask-conversation", id);
    incompleteHistory = true;
    await mount();
    expect(document.body.textContent).toContain(
      "may still be running or incomplete",
    );
    incompleteHistory = false;
    await click("Reload history");
    expect(document.body.textContent).toContain("Conversation restored");
    expect(
      calls.filter((call) => call.path === "/api/chat/guest"),
    ).toHaveLength(0);
  });

  it("does not promise navigation continuity when locator storage is unavailable", async () => {
    Object.defineProperty(sessionStorage, "setItem", {
      value: (): never => {
        throw new Error("Storage disabled");
      },
    });
    await mount({ box: boxCopy });
    await ask("Stay in this box");
    expect(document.querySelector('a[href="/ask"]')).toBeNull();
    expect(document.body.textContent).toContain("An actual transport reply");
  });

  it("keeps the box's unsent draft visible and cannot send when guest access is unavailable", async () => {
    available = false;
    await mount({ box: boxCopy, initialDraft: "Keep this unsent draft" });
    expect(document.querySelector("textarea")?.value).toBe(
      "Keep this unsent draft",
    );
    expect(
      document.querySelector('button[type="submit"]')?.hasAttribute("disabled"),
    ).toBe(true);
    expect(
      calls.filter((call) => call.path === "/api/chat/guest"),
    ).toHaveLength(0);
  });

  it("does not issue a credential when browser coordination is unavailable", async () => {
    Object.defineProperty(dom.navigator, "locks", { value: undefined });
    await mount();
    expect(calls).toHaveLength(0);
    expect(document.body.textContent).toContain(
      "Guest access or saved history is unavailable",
    );
    expect(document.querySelector('button[type="submit"]')).toBeNull();
  });
  it("cancels a queued session request when the view unmounts", async () => {
    const gate = deferred<void>();
    let signal: AbortSignal | undefined;
    Object.defineProperty(dom.navigator, "locks", {
      value: {
        request: async (
          _name: string,
          options: LockOptions,
          callback: () => Promise<GuestChatSessionResponse>,
        ): Promise<GuestChatSessionResponse> => {
          signal = options.signal;
          await gate.promise;
          signal?.throwIfAborted();
          return callback();
        },
      },
    });
    await mount();
    expect(calls).toHaveLength(0);
    await act(async (): Promise<void> => {
      root.unmount();
      gate.resolve();
    });
    expect(signal?.aborted).toBe(true);
    expect(calls).toHaveLength(0);
  });

  it("keeps provider and retention in the disclosure without duplicate composer copy or generation on mount", async () => {
    await mount();
    expect(lockNames).toEqual(["brain-ask-visitor-session"]);
    expect(document.querySelector("#guest-input-note")).toBeNull();
    const disclosure = document.querySelector(".guest-disclosure");
    expect(disclosure?.textContent).toContain("Mock provider");
    expect(disclosure?.textContent).toContain("Visitor access expires");
    expect(disclosure?.textContent).toContain("maximum age 2 hours");
    expect(calls.map((call) => call.path)).toEqual(["/api/chat/guest/session"]);
  });

  it("shows no retention line with either composer and sends only the question", async () => {
    await mount();
    expect(document.querySelector("#guest-recording-note")).toBeNull();
    await ask("Explore this thought");
    const [send] = calls.filter((call) => call.path === "/api/chat/guest");
    if (!send) throw new Error("Question was not sent");
    expect(send.body).toEqual({ messages: expect.any(Array) });
  });

  it("shows no retention line with the box's composer", async () => {
    await mount({ box: boxCopy });
    expect(document.querySelector("#brain-chat-recording")).toBeNull();
    expect(document.body.textContent).not.toContain("kept for");
  });
  it("adds no note under the box's composer while an answer streams", async () => {
    held = true;
    await mount({ box: boxCopy });
    await ask("Energy efficiency");
    expect(document.body.textContent).toContain("Partial");
    expect(document.querySelector("#brain-chat-notice")).toBeNull();
  });
  it("follows the box to the newest answer when the visitor sends while scrolled back", async () => {
    await mount({ box: boxCopy });
    await ask("First question");
    const region = boxRegion();
    await scrollRegion(region, 100);

    await ask("Second question");

    expect(region.scrollTop).toBe(1000);
  });

  it("offers the rest of the answer once the visitor scrolls back, and it returns them to the newest", async () => {
    await mount({ box: boxCopy });
    await ask("First question");
    const region = boxRegion();
    expect(document.querySelector(".brain-box-latest")).toBeNull();

    await scrollRegion(region, 100);
    await click("Rest of the answer");

    expect(region.scrollTop).toBe(1000);
    expect(document.querySelector(".brain-box-latest")).toBeNull();
  });

  it("preserves the draft and blocks sending after the visitor lease expires", async () => {
    session.expiresAt = Date.now() - 1000;
    await mount();
    await ask("Keep this unsent draft");
    expect(document.body.textContent).toContain("visitor session has expired");
    expect(document.querySelector("textarea")?.value).toBe(
      "Keep this unsent draft",
    );
    expect(document.querySelector("textarea")?.disabled).toBe(true);
    expect(
      calls.filter((call) => call.path === "/api/chat/guest"),
    ).toHaveLength(0);
  });

  it("does not show a composer when guest admission is unavailable", async () => {
    available = false;
    await mount();
    expect(document.querySelector("textarea")).toBeNull();
    expect(document.body.textContent).toContain("unavailable");
    expect(document.querySelector(".guest-unavailable h2")?.textContent).toBe(
      "Asking is unavailable right now.",
    );
    expect(calls.map((call) => call.path)).toEqual(["/api/chat/guest/session"]);
  });
  it("restores authorized history, renders Markdown and blocks images and executable HTML/links", async () => {
    sessionStorage.setItem("brain-ask-conversation", id);
    await mount();
    expect(document.body.textContent).toContain("Before refresh");
    expect(
      document.querySelector('[data-streamdown="strong"]')?.textContent,
    ).toBe("public");
    expect(document.querySelector("img, script, iframe")).toBeNull();
    expect(
      [...document.querySelectorAll("a")].some((link) =>
        link.href.startsWith("javascript:"),
      ),
    ).toBe(false);
    expect(
      calls.filter((call) => call.path === "/api/chat/guest"),
    ).toHaveLength(0);
  });
  it("follows the visitor back to the newest message when they send while scrolled back", async () => {
    await mount({});
    await ask("First question");
    const transcript = document.querySelector<HTMLElement>(
      ".guest-transcript-scroll",
    );
    if (!transcript) throw new Error("Missing transcript");
    // happy-dom reports zero for every layout box, so the transcript's
    // geometry is declared: 1000px of content inside a 200px viewport.
    Object.defineProperty(transcript, "scrollHeight", {
      value: 1000,
      configurable: true,
    });
    Object.defineProperty(transcript, "clientHeight", {
      value: 200,
      configurable: true,
    });
    transcript.scrollTop = 100;
    await act(async (): Promise<void> => {
      transcript.dispatchEvent(new Event("scroll", { bubbles: false }));
    });

    await ask("Second question");

    expect(transcript.scrollTop).toBe(1000);
  });

  it("sends only the new user text, follows up using the server locator and stores no transcript", async () => {
    await mount();
    await ask("Explore this thought");
    expect(document.body.textContent).toContain("An actual transport reply");
    await ask("And then?");
    const sends = calls.filter((call) => call.path === "/api/chat/guest");
    expect(sends).toHaveLength(2);
    expect(sends[0]?.body).not.toHaveProperty("id");
    expect(sends[1]?.body).toMatchObject({
      id,
      messages: [
        { role: "user", parts: [{ type: "text", text: "And then?" }] },
      ],
    });
    expect(JSON.stringify(sessionStorage)).not.toContain(
      "Explore this thought",
    );
    expect(sessionStorage.getItem("brain-ask-conversation")).toBe(id);
  });
  it("shows projected sources after streaming and history refresh, without raw diagnostics", async () => {
    await mount();
    await ask("Question");
    expect(
      document.querySelector('[aria-label="Retrieved sources"]')?.textContent,
    ).toContain("Public evidence");
    expect(document.body.textContent).not.toContain("PRIVATE");
    expect(
      document.querySelector('a[href="https://example.org/source"]'),
    ).not.toBeNull();
    await act(async () => root.unmount());
    const container = document.body.firstElementChild;
    if (!container) throw new Error("Missing root");
    root = createRoot(container);
    await mount();
    expect(
      document.querySelectorAll('[aria-label="Retrieved sources"]'),
    ).toHaveLength(1);
    expect(document.body.textContent).not.toContain("PRIVATE");
  });

  it("does not replay an ambiguous first send without a server locator", async () => {
    lostResponse = true;
    await mount();
    await ask("Keep my uncertain question");
    expect(document.body.textContent).toContain("Keep my uncertain question");
    expect(document.body.textContent).toContain("cannot safely retry");
    expect(document.body.textContent).not.toContain("PRIVATE");
    expect(sessionStorage.getItem("brain-ask-conversation")).toBeNull();
    const recovery = [...document.querySelectorAll("button")].find((button) =>
      button.textContent.includes("Recovery unavailable"),
    );
    expect(recovery?.disabled).toBe(true);
    await act(async (): Promise<void> => {
      recovery?.click();
      document
        .querySelector("form")
        ?.dispatchEvent(
          new Event("submit", { bubbles: true, cancelable: true }),
        );
    });
    expect(
      calls.filter((call) => call.path === "/api/chat/guest"),
    ).toHaveLength(1);
    expect(calls.filter((call) => call.path.endsWith("/session"))).toHaveLength(
      1,
    );
  });

  it("preserves partial replies on truncated streams and retries the exact submission", async () => {
    interrupted = true;
    await mount();
    await ask("Keep my question");
    expect(document.body.textContent).toContain("Keep my question");
    expect(document.body.textContent).toContain("An actual transport reply");
    expect(document.body.textContent).toContain("unavailable or incomplete");
    await click("Check / retry");
    const sends = calls.filter((call) => call.path === "/api/chat/guest");
    expect(sends[1]?.body).toMatchObject({ id });
    expect(sends[1]?.body).toHaveProperty(
      "messages",
      chatMessageRequestSchema.parse(sends[0]?.body).messages,
    );
  });
  it("distinguishes a new conversation from confirmed deletion", async () => {
    await mount();
    await ask("First conversation");
    await click("New conversation");
    expect(deleted).toBe(false);
    expect(document.body.textContent).toContain(
      "Previous conversations are not deleted",
    );
    expect(document.querySelector("select")?.textContent).toContain(
      "Conversation 1",
    );
    await ask("Second conversation");
    await click("Delete conversation");
    expect(deleted).toBe(false);
    await click("Confirm deletion");
    expect(deleted).toBe(true);
    expect(sessionStorage.getItem("brain-ask-conversation")).toBeNull();
  });
});
