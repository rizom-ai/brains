/** @jsxImportSource react */
import { AppFetchProvider, type AppFetch } from "@brains/app-ui-react";
import { installDomGlobals, type RestoreGlobals } from "@brains/test-utils";
import { z } from "@brains/utils/zod";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, expect, it } from "bun:test";
import { Window } from "happy-dom";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import type { StudioChatHandoff } from "../../src/chat-handoff-contract";
import { untilShown, watchRequests } from "../../test/fixtures/settled";
import { StudioApi } from "./api";
import { StudioApiProvider } from "./studio-api-context";
import { studioChatDraftKey } from "./studio-chat-draft-key";
import { StudioChatDraftStore } from "./studio-chat-drafts";
import { StudioChatWorkspace } from "./studio-chat-workspace";

const ITEM: StudioChatHandoff = {
  sourceId: "unified-inbox",
  itemId: "item-1",
  label: "Release decision",
  prompt: "Help me decide.",
};
const NEW = studioChatDraftKey("/api/chat", null);
const ABOUT_ITEM = studioChatDraftKey("/api/chat", "about-item");

const { watch, held, settle } = watchRequests();
let restoreGlobals: RestoreGlobals;
let windowInstance: Window;
let root: Root;
let queries: QueryClient;
let store: StudioChatDraftStore;
/** Answers the item that is being attached. */
let attach: (response?: Response) => Promise<void>;
let opened: number;
/** The conversation each question was sent to, with its words. */
let asked: [string, string][];
let sessionId: string | null;
let handoff: StudioChatHandoff | null;
let question: string | null;

const questionSchema = z.object({
  id: z.string(),
  messages: z.array(
    z.object({ parts: z.array(z.object({ text: z.string() })) }),
  ),
});

const fetch: AppFetch = watch(async (input, init) => {
  const { pathname } = new URL(String(input), "http://brain.test");
  if (pathname === "/api/chat/context-sessions") {
    opened += 1;
    return held(
      new Promise<Response>((resolve) => {
        attach = async (
          response = Response.json({ conversationId: "about-item" }),
        ): Promise<void> => {
          await act(async () => resolve(response));
          await settle();
        };
      }),
    );
  }
  if (pathname === "/api/chat/sessions") return Response.json({ sessions: [] });
  if (pathname.startsWith("/api/chat/messages"))
    return Response.json({ messages: [] });
  if (pathname === "/api/chat") {
    const { id, messages } = questionSchema.parse(
      JSON.parse(String(init?.body)),
    );
    asked.push([id, messages[0]?.parts[0]?.text ?? ""]);
    return new Response('data: {"type":"finish"}\n\n', {
      headers: { "Content-Type": "text/event-stream" },
    });
  }
  return Response.json({}, { status: 404 });
});

async function render(): Promise<void> {
  await act(async () =>
    root.render(
      <AppFetchProvider fetch={fetch}>
        <QueryClientProvider client={queries}>
          <StudioApiProvider
            api={new StudioApi({ basePath: "/studio", fetch })}
          >
            <StudioChatWorkspace
              draftStore={store}
              apiPath="/api/chat"
              studioBasePath="/studio"
              sessionId={sessionId}
              handoff={handoff}
              question={question}
              types={[]}
              workspaces={[]}
              navigate={(href): void => {
                sessionId = new URL(href, "http://brain.test").searchParams.get(
                  "session",
                );
                handoff = null;
              }}
              selectEntityType={() => undefined}
              selectWorkspace={() => undefined}
            />
          </StudioApiProvider>
        </QueryClientProvider>
      </AppFetchProvider>,
    ),
  );
  await settle();
}
/** Goes to a conversation, or with none to where the item was brought in. */
async function go(to: string | null, entry = "item"): Promise<void> {
  window.history.pushState({ __TSR_key: to ?? entry }, "");
  sessionId = to;
  handoff = to ? null : ITEM;
  await render();
}
const field = (): HTMLTextAreaElement => {
  const found = document.querySelector<HTMLTextAreaElement>(
    ".studio-chat-composer textarea",
  );
  if (!found) throw new Error("No composer");
  return found;
};
async function write(text: string): Promise<void> {
  await act(async () => {
    Object.getOwnPropertyDescriptor(
      windowInstance.HTMLTextAreaElement.prototype,
      "value",
    )?.set?.call(field(), text);
    field().dispatchEvent(new Event("input", { bubbles: true }));
  });
}
async function send(): Promise<void> {
  await act(async () => field().form?.requestSubmit());
  await settle();
}
async function press(label: string): Promise<void> {
  const button = [...document.querySelectorAll("button")].find(
    (one) => one.textContent === label,
  );
  if (!button) throw new Error(`No ${label}: ${document.body.textContent}`);
  await act(async () => button.click());
  await settle();
}
const shown = (): string => document.body.textContent;

beforeEach(() => {
  windowInstance = new Window({ url: "http://brain.test/chat" });
  restoreGlobals = installDomGlobals(windowInstance, {
    HTMLInputElement: windowInstance.HTMLInputElement,
    HTMLFormElement: windowInstance.HTMLFormElement,
    Event: windowInstance.Event,
    MutationObserver: windowInstance.MutationObserver,
    ResizeObserver: windowInstance.ResizeObserver,
    getComputedStyle: windowInstance.getComputedStyle.bind(windowInstance),
  });
  window.history.replaceState({ __TSR_key: "item" }, "");
  root = createRoot(document.body.appendChild(document.createElement("div")));
  queries = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  store = new StudioChatDraftStore();
  opened = 0;
  asked = [];
  sessionId = null;
  handoff = ITEM;
  question = null;
});
afterEach(async () => {
  await act(async () => root.unmount());
  queries.clear();
  await windowInstance.happyDOM.close();
  restoreGlobals();
});

it("is not sent before its item is attached, and then goes with it", async () => {
  await render();
  await write("Should we release?");
  await send();
  expect(asked).toEqual([]);
  expect(field().value).toBe("Should we release?");
  expect(shown()).toContain("Attaching “Release decision”…");
  await attach();
  await render();
  expect(field().value).toBe("Should we release?");
  await send();
  expect(asked).toEqual([["about-item", "Should we release?"]]);
});

it("is attached after all when the person comes back to it", async () => {
  await render();
  await write("Should we release?");
  await go("elsewhere");
  await attach();
  expect(sessionId).toBe("elsewhere");
  await go(null);
  expect(field().value).toBe("Should we release?");
  await send();
  expect(asked).toEqual([]);
  expect(opened).toBe(2);
  await attach();
  await render();
  await send();
  expect(asked).toEqual([["about-item", "Should we release?"]]);
});

it("is attached again when the item is opened again while Chat stays open", async () => {
  await go(null, "first");
  await attach();
  await go("elsewhere");
  await go(null, "second");
  expect(opened).toBe(2);
  expect(field().value).toBe(ITEM.prompt);
  await attach();
  expect(sessionId).toBe("about-item");
});

it("leads no one on again who goes back past it", async () => {
  await go(null, "first");
  await attach();
  await go("about-item");
  await go(null, "first");
  await act(async () => root.unmount());
  root = createRoot(document.body.appendChild(document.createElement("div")));
  await go("about-item");
  await go(null, "first");
  expect(opened).toBe(1);
  expect(sessionId).toBeNull();
});

it("can be opened again after it was asked without", async () => {
  await go(null, "first");
  await attach(new Response("Source context is unavailable", { status: 409 }));
  await press("Ask without it");
  await render();
  expect(opened).toBe(1);
  await go(null, "second");
  expect(opened).toBe(2);
  expect(shown()).toContain("Attaching “Release decision”…");
});

it("waits until it is attached, or sent without the item on purpose", async () => {
  await render();
  await attach(new Response("Source context is unavailable", { status: 409 }));
  expect(shown()).toContain("“Release decision” is not attached");
  await send();
  expect(asked).toEqual([]);
  await press("Try again");
  expect(opened).toBe(2);
  await attach(new Response("Source context is unavailable", { status: 409 }));
  await press("Ask without it");
  await send();
  expect(asked.map(([, text]) => text)).toEqual([ITEM.prompt]);
  expect(asked[0]?.[0]).not.toBe("about-item");
});

it("leaves the draft of a new conversation as it was", async () => {
  store.update(NEW, { text: "My own question" });
  await render();
  expect(field().value).toBe(ITEM.prompt);
  await attach();
  expect(store.read(NEW).text).toBe("My own question");
  expect(store.read(ABOUT_ITEM).text).toBe(ITEM.prompt);
});

it("stays in the composer in its conversation, before the draft that is there", async () => {
  store.update(ABOUT_ITEM, { text: "Asked about it before" });
  await render();
  await write("Should we release?");
  await attach();
  await render();
  expect(store.read(NEW).text).toBe("");
  expect(field().value).toBe("Should we release?");
  await press("Switch draft");
  expect(field().value).toBe("Asked about it before");
});

it("leaves the draft in its conversation alone when nothing was written", async () => {
  store.update(ABOUT_ITEM, { text: "Asked about it before" });
  await render();
  await attach();
  await render();
  expect(field().value).toBe("Asked about it before");
  expect(store.hasOtherDrafts(ABOUT_ITEM)).toBe(false);
});

it("focuses the carried question once and leaves it ready for review", async () => {
  handoff = null;
  question = "When does the Lantern project meet?";
  await render();
  await untilShown(
    () => document.activeElement === field(),
    "the message field to receive focus",
  );
  expect(field().value).toBe(question);
  expect(asked).toEqual([]);
  const other = document.body.appendChild(document.createElement("button"));
  other.focus();
  await render();
  expect(document.activeElement).toBe(other);
});

it("requires a fresh Enter before sending a carried draft", async () => {
  handoff = null;
  question = "What is next this week?";
  await render();
  const enter = async (repeat: boolean): Promise<void> => {
    await act(async () => {
      field().dispatchEvent(
        new window.KeyboardEvent("keydown", {
          key: "Enter",
          bubbles: true,
          cancelable: true,
          repeat,
        }),
      );
    });
    await settle();
  };
  await enter(true);
  expect(asked).toEqual([]);
  expect(field().value).toBe(question);
  await enter(false);
  expect(asked.map(([, text]) => text)).toEqual([question]);
});

it("keeps a question asked from elsewhere apart from the item", async () => {
  await render();
  question = "What is next this week?";
  handoff = null;
  await render();
  expect(field().value).toBe("What is next this week?");
  expect(shown()).not.toContain("Release decision");
  await send();
  expect(asked.map(([, text]) => text)).toEqual(["What is next this week?"]);
  expect(asked[0]?.[0]).not.toBe("about-item");
});
