/** @jsxImportSource react */
import { AppFetchProvider, type AppFetch } from "@brains/app-ui-react";
import { installDomGlobals, type RestoreGlobals } from "@brains/test-utils";
import { deferred, type Deferred } from "@brains/utils/deferred";
import { QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import { Window } from "happy-dom";
import { z } from "@brains/utils/zod";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { StudioApi } from "./api";
import { readOnlyDraft } from "./ask-panel-model";
import { createStudioQueryClient } from "./query-client";
import { StudioApiProvider } from "./studio-api-context";
import { StudioAskPanel } from "./studio-ask-panel";
import { studioChatDraftKey } from "./studio-chat-draft-key";
import { StudioChatDraftStore } from "./studio-chat-drafts";
import { untilShown } from "../../test/fixtures/settled";

const FAILED = "The selection could not be attached.";
const LANTERN = {
  kind: "entry",
  entityType: "note",
  entityId: "lantern",
} as const;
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
/** What a conversation was opened about, each time. */
let opened: unknown[];
/** What the conversation holds, and what a question adds to it. */
let messages: Record<string, unknown>[];
let answer: (() => Record<string, unknown>) | undefined;
/** What was asked last in another window, in place of the question here. */
let elsewhere: string | undefined;

function questionOf(body: string): string {
  const { messages: sent } = z
    .object({
      messages: z.array(
        z.object({ parts: z.array(z.object({ text: z.string().optional() })) }),
      ),
    })
    .parse(JSON.parse(body));
  return sent[0]?.parts[0]?.text ?? "";
}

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
  if (pathname === "/api/chat/sessions/sharing")
    return Response.json({
      sharing: null,
      readers: [{ id: "ada", name: "Ada", you: true }],
    });
  if (pathname === "/api/chat/context-sessions") {
    opened.push(JSON.parse(String(init?.body)));
    return Response.json({ conversationId: "own" });
  }
  if (pathname.startsWith("/api/chat/messages"))
    return Response.json({ messages });
  if (pathname === "/api/chat" && init?.method === "POST") {
    asked.push(String(init.body));
    if (answer)
      messages = [
        ...messages,
        {
          id: `q${messages.length}`,
          role: "user",
          content: elsewhere ?? questionOf(String(init.body)),
        },
        answer(),
      ];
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
  opened = [];
  messages = [];
  answer = undefined;
  elsewhere = undefined;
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
              subject={LANTERN}
              title="Lantern night"
              typeLabel="note"
              draft={readOnlyDraft("The lanterns go out at eleven.")}
              selection={
                passage === null
                  ? null
                  : { from: 0, to: passage.length, text: passage }
              }
              onClearSelection={() => undefined}
              fields={[]}
              agents={[{ id: "boreal.example", label: "Boreal" }]}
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

// Asked to change the text, the brain does: in the open draft, with a way back.
describe("a change this brain was asked to make", () => {
  const SAVED = "The lanterns go out at eleven.\n\nBring a coat.";
  let fields: Record<string, string>;
  let writes: number;

  beforeEach(() => {
    fields = { title: "Lantern night", body: SAVED };
    writes = 0;
  });

  async function open(canEdit = true): Promise<void> {
    await act(async () =>
      root.render(
        <AppFetchProvider fetch={fetch}>
          <QueryClientProvider client={queries}>
            <StudioApiProvider api={api}>
              <StudioAskPanel
                chatApiPath="/api/chat"
                draftStore={store}
                subject={LANTERN}
                title="Lantern night"
                typeLabel="note"
                draft={{
                  read: (field) => fields[field] ?? "",
                  saved: (field) =>
                    field === "body" ? SAVED : "Lantern night",
                  write: (field, text) => {
                    writes += 1;
                    fields = { ...fields, [field]: text };
                  },
                }}
                selection={null}
                onClearSelection={() => undefined}
                fields={
                  canEdit
                    ? [
                        { name: "title", label: "Title" },
                        { name: "body", label: "Body" },
                        { name: "selection", label: "Selection" },
                      ]
                    : []
                }
                agents={[]}
                onClose={() => undefined}
              />
            </StudioApiProvider>
          </QueryClientProvider>
        </AppFetchProvider>,
      ),
    );
    await turns(5);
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
    const before = asked.length;
    await act(async () =>
      document
        .querySelector<HTMLButtonElement>('[aria-label="Send message"]')
        ?.click(),
    );
    await untilShown(() => asked.length > before, "the question to be sent");
    await turns(10);
  }

  const answers = (
    content: string,
    more: Record<string, unknown> = {},
  ): void => {
    answer = (): Record<string, unknown> => ({
      id: `a${messages.length}`,
      role: "assistant",
      content,
      ...more,
    });
  };
  const EDIT =
    "Done.\n\n```edit body\nat eleven.\n=== becomes ===\nat ten.\n```";

  it("is in the text at once, and is taken out again", async () => {
    await open();
    answers(EDIT);
    await ask("They go out at ten.");
    expect(fields["body"]).toBe("The lanterns go out at ten.\n\nBring a coat.");
    expect(shown()).toContain("Body changed");
    expect(shown()).not.toContain("Apply to body");
    await act(async () => button("Undo").click());
    expect(fields["body"]).toBe(SAVED);
    expect(shown()).toContain("Put back as it was.");
    // It can still be had, now as something to apply.
    await act(async () => button("Apply to body").click());
    expect(fields["body"]).toContain("at ten.");
  });

  it("puts an idea for a passage in its place, and takes it out again", async () => {
    await open();
    answers(
      "Two ideas:\n\n```proposal body\nBring a coat.\n=== becomes ===\nDress warmly.\n```\n\n```proposal body\nBring a coat.\n=== becomes ===\nIt gets cold.\n```",
    );
    await ask("Any ideas for the last sentence?");
    expect(writes).toBe(0);
    await act(async () => button("Apply to body").click());
    expect(fields["body"]).toBe(
      "The lanterns go out at eleven.\n\nDress warmly.",
    );
    await act(async () => button("Undo").click());
    expect(fields["body"]).toBe(SAVED);
  });

  it("says after a reload what is in the text and what is not", async () => {
    messages = [{ id: "old", role: "assistant", content: EDIT }];
    fields = {
      ...fields,
      body: "The lanterns go out at ten.\n\nBring a coat.",
    };
    await open();
    expect(shown()).toContain("Body changed");
    expect(shown()).not.toContain("Apply to body");
    fields = { ...fields, body: SAVED };
    await open();
    expect(shown()).not.toContain("Body changed");
    expect(button("Apply to body")).toBeTruthy();
  });

  it("makes every change of one answer, or none", async () => {
    await open();
    answers(
      `${EDIT}\n\n\`\`\`change title\nLanterns out\n\`\`\`\n\n\`\`\`edit body\na coat\n=== becomes ===\na scarf\n\`\`\``,
    );
    await ask("Change these.");
    expect(fields).toEqual({
      title: "Lanterns out",
      body: "The lanterns go out at ten.\n\nBring a scarf.",
    });
    await act(async () => button("Undo").click());
    expect(fields).toEqual({ title: "Lantern night", body: SAVED });

    answers(
      `${EDIT}\n\n\`\`\`edit body\na hat\n=== becomes ===\na scarf\n\`\`\``,
    );
    await ask("Change these too.");
    expect(fields["body"]).toBe(SAVED);
    expect(shown()).toContain("is not in the text as your brain quoted it");
  });

  it("does not take back what someone wrote after it", async () => {
    await open();
    answers(EDIT);
    await ask("They go out at ten.");
    fields = { ...fields, body: `${fields["body"]}\n\nAnd tea.` };
    await act(async () => button("Undo").click());
    expect(fields["body"]).toContain("And tea.");
    expect(shown()).toContain("The text has changed since");
  });

  it("does not replace a text that changed while it was written", async () => {
    await open();
    answer = (): Record<string, unknown> => {
      fields = { ...fields, body: "Mine now." };
      return {
        id: "a1",
        role: "assistant",
        content: "```change body\nAll new.\n```",
      };
    };
    await ask("Rewrite it.");
    expect(fields["body"]).toBe("Mine now.");
    expect(shown()).toContain("The text changed while your brain was writing.");
    // It says what it would do to what is there now.
    expect(button("Replace the whole text")).toBeTruthy();
  });

  it("leaves to the person what was only proposed, or may hold another brain's words", async () => {
    await open();
    answers("```proposal title\nLanterns out\n```");
    await ask("Any ideas for a title?");
    expect(writes).toBe(0);
    expect(button("Apply to title")).toBeTruthy();
    answers(EDIT, { fromBrains: ["atlas.example"] });
    await ask("Use their time.");
    expect(writes).toBe(0);
    expect(button("Apply to body")).toBeTruthy();
  });

  it("leaves to its own window what was asked there", async () => {
    await open();
    elsewhere = "Make it ten.";
    answers(EDIT);
    await ask("What do you think?");
    expect(writes).toBe(0);
    expect(button("Apply to body")).toBeTruthy();
  });

  it("leaves what was changed before this visit as it is", async () => {
    messages = [{ id: "old", role: "assistant", content: EDIT }];
    await open();
    answers("It is a fine note.");
    await ask("What do you think?");
    expect(writes).toBe(0);
  });

  it("reads what is not saved yet", async () => {
    fields = { ...fields, body: "The lanterns stay lit." };
    await open();
    await ask("Is this right?");
    expect(JSON.parse(asked[0] ?? "")).toMatchObject({
      editing: { unsaved: "# body (Body)\n\nThe lanterns stay lit." },
    });
    fields = { ...fields, body: SAVED };
    await ask("And now?");
    expect(JSON.parse(asked[1] ?? "")["editing"]).toEqual({});
  });

  it("does not say it is open for editing to who only reads it", async () => {
    await open(false);
    await ask("Is this right?");
    expect(JSON.parse(asked[0] ?? "")["editing"]).toBeUndefined();
  });
});

describe("a question about a whole page", () => {
  async function board(
    query: Record<string, string>,
    show?: (target: Record<string, string>) => void,
  ): Promise<void> {
    await act(async () =>
      root.render(
        <AppFetchProvider fetch={fetch}>
          <QueryClientProvider client={queries}>
            <StudioApiProvider api={api}>
              <StudioAskPanel
                chatApiPath="/api/chat"
                draftStore={store}
                subject={{ kind: "page", id: "action-board:board", query }}
                pageVersion={"a".repeat(64)}
                presentation={
                  show
                    ? {
                        tool: "action-board_list",
                        show,
                        query,
                        revision: (): number => 0,
                        offer: (): void => {},
                      }
                    : undefined
                }
                title="Board"
                typeLabel="page"
                draft={readOnlyDraft("")}
                selection={null}
                onClearSelection={() => undefined}
                fields={[]}
                agents={[]}
                onClose={() => undefined}
              />
            </StudioApiProvider>
          </QueryClientProvider>
        </AppFetchProvider>,
      ),
    );
  }

  it("goes back within this private Ask without invoking the agent", async () => {
    const visits: Record<string, string>[] = [];
    const show = (query: Record<string, string>): void => {
      visits.push(query);
    };
    await board({ project: "Harbor" }, show);
    await untilShown(
      () => !document.querySelector("textarea")?.disabled,
      "Ask ready",
    );
    await untilShown(() => queries.isFetching() === 0, "readers settled");
    await board({ project: "Harbor", view: "list" }, show);
    const field = document.querySelector("textarea");
    if (!field) throw new Error("Missing composer");
    await act(async () => {
      Object.getOwnPropertyDescriptor(
        windowInstance.HTMLTextAreaElement.prototype,
        "value",
      )?.set?.call(field, "Go back");
      field.dispatchEvent(new Event("input", { bubbles: true }));
    });
    await act(async () =>
      document
        .querySelector<HTMLButtonElement>('[aria-label="Send message"]')
        ?.click(),
    );
    expect(visits).toEqual([{ project: "Harbor" }]);
    expect(asked).toEqual([]);
  });
  it("goes with the filters as they are by then, in one conversation", async () => {
    await board({});
    await untilShown(
      () => !document.querySelector("textarea")?.disabled,
      "the conversation to open",
    );
    expect(shown()).toContain("Ask about everything on this page");
    await board({ assigned: "me" });
    const field = document.querySelector("textarea");
    if (!field) throw new Error("Nowhere to write");
    await act(async () => {
      Object.getOwnPropertyDescriptor(
        windowInstance.HTMLTextAreaElement.prototype,
        "value",
      )?.set?.call(field, "What is stuck?");
      field.dispatchEvent(new Event("input", { bubbles: true }));
    });
    await act(async () =>
      document
        .querySelector<HTMLButtonElement>('[aria-label="Send message"]')
        ?.click(),
    );
    await untilShown(() => asked.length === 1, "the question to be sent");
    expect(JSON.parse(asked[0] ?? "")).toMatchObject({
      viewing: { query: { assigned: "me" } },
    });
    expect(opened).toEqual([
      {
        version: 1,
        sourceId: "studio-page",
        itemId: "action-board:board",
        titleSeed: "Board",
      },
    ]);
  });

  it("offers no approval that was already given", async () => {
    const approval = {
      kind: "tool-approval",
      id: "approval:one",
      toolCallId: "call-one",
      toolName: "action-board_act",
      input: {},
      summary: "2 items, each as listed?",
    };
    messages = [
      {
        id: "a1",
        role: "assistant",
        content: "Confirmation required.",
        cards: [{ ...approval, state: "approval-requested" }],
      },
    ];
    await board({});
    await untilShown(() => shown().includes("each as listed"), "the request");
    expect(button("Approve")).toBeDefined();
    messages = [
      ...messages,
      {
        id: "a2",
        role: "assistant",
        content: "Completed: 2 items acted on.",
        cards: [{ ...approval, state: "output-available", output: {} }],
      },
    ];
    await act(async () => queries.invalidateQueries());
    await untilShown(() => shown().includes("Completed"), "the receipt");
    expect(
      [...document.querySelectorAll("button")].some(
        ({ textContent }) => textContent === "Approve",
      ),
    ).toBe(false);
  });
});
