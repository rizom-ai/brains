/** @jsxImportSource react */
import { AppFetchProvider, type AppFetch } from "@brains/app-ui-react";
import { installDomGlobals, type RestoreGlobals } from "@brains/test-utils";
import { deferred, type Deferred } from "@brains/utils/deferred";
import { QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import { Window } from "happy-dom";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { StudioApi } from "./api";
import { createStudioQueryClient } from "./query-client";
import { StudioApiProvider } from "./studio-api-context";
import { StudioAskPanel } from "./studio-ask-panel";
import { studioChatDraftKey } from "./studio-chat-draft-key";
import { StudioChatDraftStore } from "./studio-chat-drafts";
import { untilShown } from "../../test/fixtures/settled";

const FAILED = "The selection could not be attached.";
const UPLOAD_ID = "upload-6f1d2c3b-8a4e-4d5f-9b6a-7c8d9e0f1a2b";

let restoreGlobals: RestoreGlobals;
let windowInstance: Window;
let root: Root;
let store: StudioChatDraftStore;
/** The passages that were uploaded, in order. */
let uploads: string[];
let refuses: boolean;
/** Keeps an upload of this passage back until it is released. */
let held: { passage: string; gate: Deferred } | undefined;
let asked: string[];

const fetch: AppFetch = async (input, init) => {
  const { pathname } = new URL(String(input), "http://brain.test");
  if (pathname === "/api/chat/uploads") {
    const file = init?.body instanceof FormData ? init.body.get("file") : null;
    if (!(file instanceof Blob)) throw new Error("No passage");
    const passage = await file.text();
    // As from a server: the answer never comes in the same turn.
    await Bun.sleep(1);
    const isRefused = refuses;
    uploads.push(passage);
    if (held?.passage === passage) await held.gate.promise;
    return isRefused
      ? new Response("Unavailable", { status: 503 })
      : Response.json({
          id: UPLOAD_ID,
          ref: { kind: "upload", id: UPLOAD_ID },
          filename: "selection.md",
          mediaType: "text/markdown",
          sizeBytes: file.size,
          createdAt: "2026-12-24T12:00:00Z",
          url: `/api/chat/uploads/${UPLOAD_ID}`,
          downloadUrl: `/api/chat/uploads/${UPLOAD_ID}?download=true`,
        });
  }
  if (pathname === "/api/chat/context-sessions")
    return Response.json({ conversationId: "own" });
  if (pathname.startsWith("/api/chat/messages"))
    return Response.json({ messages: [] });
  if (pathname === "/api/chat" && init?.method === "POST") {
    asked.push(String(init.body));
    return new Response('data: {"type":"finish"}\n\n', {
      headers: { "Content-Type": "text/event-stream" },
    });
  }
  return Response.json({}, { status: 404 });
};
const api = new StudioApi({ basePath: "/studio", fetch });
const queries = createStudioQueryClient();

beforeEach(() => {
  windowInstance = new Window({ url: "http://brain.test/studio" });
  restoreGlobals = installDomGlobals(windowInstance, {
    ResizeObserver: windowInstance.ResizeObserver,
    Event: windowInstance.Event,
  });
  root = createRoot(document.body.appendChild(document.createElement("div")));
  store = new StudioChatDraftStore();
  uploads = [];
  asked = [];
  refuses = true;
  held = undefined;
});
afterEach(async () => {
  await act(async () => root.unmount());
  queries.clear();
  await windowInstance.happyDOM.abort();
  windowInstance.close();
  restoreGlobals();
});

async function select(passage: string | null): Promise<void> {
  await act(async () =>
    root.render(
      <AppFetchProvider fetch={fetch}>
        <QueryClientProvider client={queries}>
          <StudioApiProvider api={api}>
            <StudioAskPanel
              chatApiPath="/api/chat"
              draftStore={store}
              entityType="note"
              entityId="lantern"
              title="Lantern night"
              typeLabel="note"
              savedBody="The lanterns go out at eleven."
              unsaved={false}
              selection={
                passage === null
                  ? null
                  : { from: 0, to: passage.length, text: passage }
              }
              onClearSelection={() => undefined}
              fields={[]}
              agents={[{ id: "boreal.example", label: "Boreal" }]}
              onApply={() => null}
              onClose={() => undefined}
            />
          </StudioApiProvider>
        </QueryClientProvider>
      </AppFetchProvider>,
    ),
  );
}
async function turn(): Promise<void> {
  await act(async () => {
    await Bun.sleep(1);
  });
}
/** Enough turns for an upload that starts again by itself to be seen. */
async function turns(count: number): Promise<void> {
  if (count === 0) return;
  await turn();
  return turns(count - 1);
}
const shown = (): string => document.body.textContent;
const failed = (): Promise<void> =>
  untilShown(() => shown().includes(FAILED), "the failure to be shown");
const button = (label: string): HTMLButtonElement => {
  const found = [...document.querySelectorAll("button")].find(
    (one) => one.textContent === label,
  );
  if (!found) throw new Error(`No ${label} in: ${shown()}`);
  return found;
};

describe("a selected passage that cannot be attached", () => {
  it("is uploaded once, and again only when the reader asks", async () => {
    await select("The lanterns");
    await failed();
    await turns(20);
    expect(uploads).toEqual(["The lanterns"]);

    await act(async () => button("Try again").click());
    await untilShown(() => uploads.length === 2, "the second upload");
    await failed();
    await turns(20);
    expect(uploads).toHaveLength(2);

    refuses = false;
    await act(async () => button("Try again").click());
    await untilShown(() => uploads.length === 3, "the third upload");
    await turns(20);
    expect(uploads).toHaveLength(3);
    expect(shown()).not.toContain(FAILED);
  });

  it("does not stop a question to the brain", async () => {
    await select("The lanterns");
    await failed();
    const field = document.querySelector("textarea");
    if (!field) throw new Error("Nowhere to write");
    await act(async () => {
      Object.getOwnPropertyDescriptor(
        windowInstance.HTMLTextAreaElement.prototype,
        "value",
      )?.set?.call(field, "Is eleven right?");
      field.dispatchEvent(new Event("input", { bubbles: true }));
    });
    await act(async () =>
      document
        .querySelector<HTMLButtonElement>('[aria-label="Send message"]')
        ?.click(),
    );
    await untilShown(() => asked.length === 1, "the question to be sent");
    expect(asked[0]).toContain("Is eleven right?");
    expect(asked[0]).not.toContain(UPLOAD_ID);
    expect(uploads).toHaveLength(1);
  });

  it("gives way to a new selection", async () => {
    await select("The lanterns");
    await failed();
    refuses = false;
    await select("eleven");
    await untilShown(() => uploads.length === 2, "the new passage");
    await turns(20);
    expect(uploads).toEqual(["The lanterns", "eleven"]);
    expect(shown()).not.toContain(FAILED);
  });

  it("does not leave the passage before it with the question", async () => {
    const attached = (): number =>
      store.read(studioChatDraftKey("/api/chat", "own")).uploads.length;
    refuses = false;
    await select("The lanterns");
    await untilShown(
      () => attached() === 1,
      "the first passage to be attached",
    );
    refuses = true;
    await select("eleven");
    await failed();
    expect(attached()).toBe(0);

    // The first passage is known already; the second is tried afresh.
    await select("The lanterns");
    await untilShown(() => attached() === 1, "the first passage to be back");
    expect(shown()).not.toContain(FAILED);
    refuses = false;
    await select("eleven");
    await untilShown(
      () => uploads.length === 3,
      "the second passage to be tried",
    );
    await turns(20);
    expect(uploads).toEqual(["The lanterns", "eleven", "eleven"]);
    expect(attached()).toBe(1);
    expect(shown()).not.toContain(FAILED);
  });

  it("is tried afresh when it is selected again", async () => {
    await select("The lanterns");
    await failed();
    await select(null);
    expect(shown()).not.toContain(FAILED);
    refuses = false;
    await select("The lanterns");
    await untilShown(() => uploads.length === 2, "the passage to be uploaded");
    await turns(20);
    expect(shown()).not.toContain(FAILED);
  });

  it("says nothing when a newer selection has taken its place", async () => {
    held = { passage: "The lanterns", gate: deferred() };
    await select("The lanterns");
    await untilShown(() => uploads.length === 1, "the first upload");
    refuses = false;
    await select("eleven");
    await untilShown(() => uploads.length === 2, "the new passage");
    held.gate.resolve();
    await turns(20);
    expect(uploads).toHaveLength(2);
    expect(shown()).not.toContain(FAILED);
  });
});
