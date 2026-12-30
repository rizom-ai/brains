/** @jsxImportSource react */
import { AppFetchProvider, type AppFetch } from "@brains/app-ui-react";
import { installDomGlobals, type RestoreGlobals } from "@brains/test-utils";
import { QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, expect, it } from "bun:test";
import { Window } from "happy-dom";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { watchRequests } from "../../test/fixtures/settled";
import { StudioApi } from "./api";
import type { AskSelection } from "./ask-panel-model";
import { createStudioQueryClient } from "./query-client";
import { StudioApiProvider } from "./studio-api-context";
import { StudioAskPanel } from "./studio-ask-panel";
import { StudioChatDraftStore } from "./studio-chat-drafts";

const SAVED = "Bring a coat.\n\nThe lanterns go out at eleven.\n\nBring tea.";
const UPLOADS = {
  coat: "upload-6f1d2c3b-8a4e-4d5f-9b6a-7c8d9e0f1a2b",
  other: "upload-1a2b3c4d-5e6f-4a7b-8c9d-0e1f2a3b4c5d",
};

const { watch, settle } = watchRequests();
let restoreGlobals: RestoreGlobals;
let windowInstance: Window;
let root: Root;
let store: StudioChatDraftStore;
let queries: ReturnType<typeof createStudioQueryClient>;
let body: string;
let selection: AskSelection | null;
let isOpen: boolean;
let messages: Record<string, unknown>[];
let asked: string[];
/** What the brain proposes in the place of the selection. */
let proposed: string;
/** Whether the conversation can be read again once it was answered. */
let isReadable: boolean;

const fetch: AppFetch = watch(async (input, init) => {
  const { pathname } = new URL(String(input), "http://brain.test");
  if (pathname === "/api/chat/uploads") {
    const file = init?.body instanceof FormData ? init.body.get("file") : null;
    if (!(file instanceof Blob)) throw new Error("No passage");
    const passage = await file.text();
    const id = passage === "Bring a coat." ? UPLOADS.coat : UPLOADS.other;
    return Response.json({
      id,
      ref: { kind: "upload", id },
      filename: "selection.md",
      mediaType: "text/markdown",
      sizeBytes: file.size,
      createdAt: "2026-12-24T12:00:00Z",
      url: `/api/chat/uploads/${id}`,
      downloadUrl: `/api/chat/uploads/${id}?download=true`,
    });
  }
  if (pathname === "/api/chat/context-sessions")
    return Response.json({ conversationId: "own" });
  if (pathname === "/api/chat/sessions/sharing")
    return Response.json({
      sharing: null,
      readers: [{ id: "ada", name: "Ada", you: true }],
    });
  if (pathname.startsWith("/api/chat/messages"))
    return isReadable
      ? Response.json({ messages })
      : Response.json({}, { status: 404 });
  if (pathname === "/api/chat" && init?.method === "POST") {
    const sent = String(init.body);
    asked.push(sent);
    const content = `\`\`\`proposal selection\n${proposed}\n\`\`\``;
    const question = QUESTIONS.find((one) => sent.includes(one)) ?? "";
    messages = [
      ...messages,
      { id: `q${asked.length}`, role: "user", content: question },
      { id: `a${asked.length}`, role: "assistant", content },
    ];
    const events = [
      { type: "text-delta", id: "t", delta: content },
      { type: "finish" },
    ];
    return new Response(
      events.map((event) => `data: ${JSON.stringify(event)}\n\n`).join(""),
      { headers: { "Content-Type": "text/event-stream" } },
    );
  }
  return Response.json({}, { status: 404 });
});
const QUESTIONS = ["Rewrite this.", "Is it right?", "Try another selection."];

async function render(): Promise<void> {
  await act(async () =>
    root.render(
      <AppFetchProvider fetch={fetch}>
        <QueryClientProvider client={queries}>
          <StudioApiProvider
            api={new StudioApi({ basePath: "/studio", fetch })}
          >
            {isOpen && (
              <StudioAskPanel
                chatApiPath="/api/chat"
                draftStore={store}
                subject={SUBJECT}
                title="Lantern night"
                typeLabel="note"
                draft={{
                  read: () => body,
                  saved: () => SAVED,
                  write: (_field, text): void => {
                    body = text;
                  },
                }}
                selection={selection}
                onClearSelection={() => undefined}
                fields={[
                  { name: "body", label: "Body" },
                  { name: "selection", label: "Selection" },
                ]}
                agents={[]}
                onClose={() => undefined}
              />
            )}
          </StudioApiProvider>
        </QueryClientProvider>
      </AppFetchProvider>,
    ),
  );
  await settle();
}
const SUBJECT = {
  kind: "entry",
  entityType: "note",
  entityId: "lantern",
} as const;

/** Selects a passage, by which one of those that read so it is. */
async function select(text: string, nth = 0): Promise<void> {
  const from = body
    .split(text)
    .slice(0, nth + 1)
    .join(text).length;
  selection = { from, to: from + text.length, text };
  await render();
}
async function write(text: string): Promise<void> {
  body = text;
  await render();
}
async function ask(question: string): Promise<void> {
  const field = document.querySelector("textarea");
  if (!field) throw new Error("Nowhere to write");
  await act(async () => {
    Object.getOwnPropertyDescriptor(
      windowInstance.HTMLTextAreaElement.prototype,
      "value",
    )?.set?.call(field, question);
    field.dispatchEvent(new Event("input", { bubbles: true }));
  });
  await act(async () =>
    document
      .querySelector<HTMLButtonElement>('[aria-label="Send message"]')
      ?.click(),
  );
  await settle();
}
/** Presses a button of an answer, the first one being the oldest. */
async function press(label: string, nth = 0): Promise<void> {
  const button = [...document.querySelectorAll("button")].filter(
    (one) => one.textContent === label,
  )[nth];
  if (!button) throw new Error(`No ${label}: ${document.body.textContent}`);
  await act(async () => button.click());
  await settle();
}
const said = (): string => document.body.textContent;
const CHANGED = "The selected passage has changed.";

beforeEach(async () => {
  windowInstance = new Window({ url: "http://brain.test/studio" });
  restoreGlobals = installDomGlobals(windowInstance, {
    ResizeObserver: windowInstance.ResizeObserver,
    Event: windowInstance.Event,
  });
  root = createRoot(document.body.appendChild(document.createElement("div")));
  store = new StudioChatDraftStore();
  queries = createStudioQueryClient();
  body = SAVED;
  selection = null;
  isOpen = true;
  isReadable = true;
  messages = [];
  asked = [];
  proposed = "Dress warmly.";
  await render();
});
afterEach(async () => {
  await act(async () => root.unmount());
  queries.clear();
  await windowInstance.happyDOM.abort();
  windowInstance.close();
  restoreGlobals();
});

it("replaces the passage its question was about, whatever was asked since", async () => {
  await select("Bring a coat.");
  await ask("Rewrite this.");
  await select("Bring tea.");
  await ask("Is it right?");
  await press("Replace selection");
  expect(body).toBe(SAVED.replace("Bring a coat.", "Dress warmly."));
  await press("Replace selection", 1);
  expect(body).toBe(
    "Dress warmly.\n\nThe lanterns go out at eleven.\n\nDress warmly.",
  );
});

it("still knows the passage once Ask was closed and opened again", async () => {
  await select("Bring a coat.");
  await ask("Rewrite this.");
  isOpen = false;
  selection = null;
  await render();
  isOpen = true;
  await render();
  await press("Replace selection");
  expect(body).toBe(SAVED.replace("Bring a coat.", "Dress warmly."));
});

it("knows the passage of an answer it could not read back", async () => {
  await select("Bring a coat.");
  isReadable = false;
  await ask("Rewrite this.");
  await press("Replace selection");
  expect(body).toBe(SAVED.replace("Bring a coat.", "Dress warmly."));
});

it("says that the passage changed, and leaves another that reads the same", async () => {
  await write("Bring tea.\n\nAnd bread.\n\nBring tea.");
  await select("Bring tea.", 1);
  await ask("Rewrite this.");
  await write("Bring tea.\n\nAnd bread.\n\nBring coffee.");
  await press("Replace selection");
  expect(body).toBe("Bring tea.\n\nAnd bread.\n\nBring coffee.");
  expect(said()).toContain(CHANGED);
});

it("follows the passage when the text before it changes", async () => {
  await write("Bring tea.\n\nAnd bread.\n\nBring tea.\n\nBring tea.");
  await select("Bring tea.", 1);
  await ask("Rewrite this.");
  // Now the last one stands where the passage was.
  await write("And bread.\n\nBring tea.\n\nBring tea.");
  await press("Replace selection");
  expect(body).toBe("And bread.\n\nDress warmly.\n\nBring tea.");
});

it("replaces a passage once, also when the new text begins with it", async () => {
  proposed = "Bring a coat. Dress warmly.";
  await select("Bring a coat.");
  await ask("Rewrite this.");
  await press("Replace selection");
  await press("Replace selection");
  expect(body).toBe(SAVED.replace("Bring a coat.", proposed));
});

it("asks for another version of the same passage, with that passage", async () => {
  await select("Bring a coat.");
  await ask("Rewrite this.");
  await select("Bring tea.");
  await press("Try another");
  expect(asked[1]).toContain(UPLOADS.coat);
  expect(asked[1]).not.toContain(UPLOADS.other);
  await press("Replace selection", 1);
  expect(body).toBe(SAVED.replace("Bring a coat.", "Dress warmly."));
});

it("does not guess the passage of an answer from before Studio was opened", async () => {
  await select("Bring a coat.");
  await ask("Rewrite this.");
  store = new StudioChatDraftStore();
  isOpen = false;
  await render();
  isOpen = true;
  await render();
  await press("Replace selection");
  expect(body).toBe(SAVED);
  expect(said()).toContain(CHANGED);
});
