/** @jsxImportSource react */
import { AppFetchProvider, type AppFetch } from "@brains/app-ui-react";
import { installDomGlobals, type RestoreGlobals } from "@brains/test-utils";
import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import { act, createElement, useState, type ReactElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { QueryClientProvider } from "@tanstack/react-query";
import { createMemoryHistory, RouterProvider } from "@tanstack/react-router";
import { Window } from "happy-dom";
import type { FetchLike } from "@brains/utils/fetch-like";
import { App } from "./App";
import { StudioApi, type ValidationIssue, type FieldDescriptor } from "./api";
import { StudioSystemFields } from "./studio-system-fields";
import { applyFieldChange } from "./editor-workflow";
import { Field } from "./entity-fields";
import { BodyEditor } from "./body-editor";
import { StudioHomeView } from "./studio-home";
import { askFields } from "./ask-panel-model";
import { StudioAskPanel } from "./studio-ask-panel";
import { StudioChatDraftStore } from "./studio-chat-drafts";
import { NotePostDraft, WritingDialog } from "./note-post-draft";
import { draftKey, keepDraft } from "./draft-store";
import { PICK_LINK_EVENT, type LinkableEntry } from "./body-link-picker";
import { draftAudiences } from "../../src/note-draft-contract";
import { LifecycleActions, TAKE_PRIMARY_STEP_EVENT } from "./lifecycle-actions";
import { NoteDraftContext, StudioNoteDrafts } from "./studio-note-drafts";
import { SaveStateNotice } from "./editor-status";
import { createStudioQueryClient } from "./query-client";
import {
  StudioEditorProperties,
  revealStudioProperties,
} from "./studio-editor-content";
import { StudioApiProvider } from "./studio-api-context";
import { createStudioRouter } from "./studio-router";
import { studioTypeHierarchy } from "../../src/config";
import { readStudioStylesheet } from "../../test/ui-asset-fixture";
import { untilIdle } from "../../test/fixtures/settled";

let restoreGlobals: RestoreGlobals;
let windowInstance: Window;
let root: Root;
let requests: string[];

// Everything the mounted App asks for goes through here, so the requests it
// makes are readable without touching the global fetch.
const recordingFetch: FetchLike = (input) => {
  const url = String(input);
  requests.push(url);
  if (url === "/studio/api/types") {
    return Promise.resolve(
      Response.json({
        types: [
          {
            entityType: "post",
            label: "Posts",
            singularLabel: "Post",
            isSingleton: false,
            hasBody: true,
            count: 0,
            hierarchy: studioTypeHierarchy("post"),
            capabilities: {
              canRead: true,
              canCreate: false,
              canUpdate: false,
              canDelete: false,
              canExtract: false,
              canPublish: false,
              canAssist: false,
            },
          },
        ],
        workspaces: [],
      }),
    );
  }
  return Promise.resolve(Response.json({}, { status: 404 }));
};

async function settle(): Promise<void> {
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 10));
  });
}

async function waitFor(
  predicate: () => boolean,
  attemptsLeft = 20,
): Promise<void> {
  if (predicate()) return;
  if (attemptsLeft === 0) {
    throw new Error(
      `Condition never held; requests seen: ${JSON.stringify(requests)}`,
    );
  }
  await settle();
  return waitFor(predicate, attemptsLeft - 1);
}

beforeEach(() => {
  windowInstance = new Window({ url: "http://brain.test/studio" });
  requests = [];
  restoreGlobals = installDomGlobals(windowInstance, {
    localStorage: windowInstance.localStorage,
    Event: windowInstance.Event,
    CustomEvent: windowInstance.CustomEvent,
    KeyboardEvent: windowInstance.KeyboardEvent,
    NodeFilter: windowInstance.NodeFilter,
    HTMLInputElement: windowInstance.HTMLInputElement,
    HTMLTextAreaElement: windowInstance.HTMLTextAreaElement,
    MutationObserver: windowInstance.MutationObserver,
    ResizeObserver: windowInstance.ResizeObserver,
    requestAnimationFrame:
      windowInstance.requestAnimationFrame.bind(windowInstance),
    cancelAnimationFrame:
      windowInstance.cancelAnimationFrame.bind(windowInstance),
    getComputedStyle: windowInstance.getComputedStyle.bind(windowInstance),
  });
  const container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
});

afterEach(async () => {
  await act(async () => root.unmount());
  await windowInstance.happyDOM.abort();
  windowInstance.close();
  restoreGlobals();
});

const SAMPLE = {
  kind: "entry",
  entityType: "post",
  entityId: "sample",
} as const;

describe("System Properties disclosure", () => {
  it("retires link choices while typing and distinguishes an outage from no matches", async () => {
    const edits: string[] = [];
    const links = {
      open: (): void => {},
      findEntries: async (query: string): Promise<LinkableEntry[]> => {
        if (query === "offline") throw new Error("offline");
        return query === "field"
          ? [
              {
                type: "post",
                id: "one",
                title: "Field notes",
                typeLabel: "Post",
              },
            ]
          : [];
      },
    };
    await act(async () =>
      root.render(
        <BodyEditor
          links={links}
          value="Writing"
          mode="write"
          onChange={(text) => edits.push(text)}
          onModeChange={() => {}}
        />,
      ),
    );
    await act(async () => {
      document
        .querySelector(".cm-content")
        ?.dispatchEvent(new Event(PICK_LINK_EVENT, { bubbles: true }));
    });
    const box = document.querySelector<HTMLInputElement>(
      "[data-link-picker] input",
    );
    if (!box) throw new Error("Missing link picker");
    const fill = async (value: string): Promise<void> =>
      act(async () => {
        Object.getOwnPropertyDescriptor(
          HTMLInputElement.prototype,
          "value",
        )?.set?.call(box, value);
        box.dispatchEvent(new Event("input", { bubbles: true }));
      });
    const picker = (): string =>
      document.querySelector("[data-link-picker]")?.textContent ?? "";
    await fill("field");
    await waitFor(() => picker().includes("Field notes"), 80);
    await fill("other");
    expect(picker()).toContain("Searching");
    expect(
      document.querySelector("[data-link-picker] [role=option]"),
    ).toBeNull();
    await act(async () => {
      box.dispatchEvent(
        new KeyboardEvent("keydown", { key: "Enter", bubbles: true }),
      );
    });
    expect(edits).toEqual([]);
    await waitFor(() => picker().includes("No matching entries"), 80);
    await fill("offline");
    await waitFor(() => picker().includes("Search unavailable"), 80);
    expect(document.activeElement).toBe(box);
  });

  it("names the writing and the Markdown, and keeps both keyboard-focusable", async () => {
    await act(async () =>
      root.render(
        <BodyEditor
          value="Unchanged source"
          mode="markdown"
          onChange={() => {}}
          onModeChange={() => {}}
        />,
      ),
    );
    const source = document.querySelector('.cm-content[role="textbox"]');
    expect(source?.getAttribute("aria-label")).toBe("Markdown source");
    expect(source?.getAttribute("tabindex")).toBe("0");
    const toggle = document.querySelector("[data-markdown-toggle]");
    expect(toggle?.getAttribute("aria-pressed")).toBe("true");
    await act(async () =>
      root.render(
        <BodyEditor
          value="Unchanged source"
          mode="write"
          onChange={() => {}}
          onModeChange={() => {}}
        />,
      ),
    );
    expect(
      document
        .querySelector('.cm-content[role="textbox"]')
        ?.getAttribute("aria-label"),
    ).toBe("Writing");
  });

  function renderProperties(reveal: boolean): void {
    root.render(
      <form>
        <StudioEditorProperties presentation="document" reveal={reveal}>
          <input
            aria-label="Draft title"
            defaultValue="Original title"
            required
          />
        </StudioEditorProperties>
      </form>,
    );
  }

  it("reveals structured errors without remounting controls or closing them on correction", async () => {
    await act(async () => renderProperties(false));
    const input = document.querySelector("input");
    const details = document.querySelector("details");
    if (!input || !details) throw new Error("Missing editor controls");
    expect(details.open).toBe(false);
    input.value = "Unsaved draft title";
    await act(async () => renderProperties(true));
    expect(details.open).toBe(true);
    expect(document.querySelector("input")).toBe(input);
    expect(input.value).toBe("Unsaved draft title");
    await act(async () => renderProperties(false));
    expect(details.open).toBe(true);
    expect(input.value).toBe("Unsaved draft title");
  });

  it("opens Properties synchronously before native validation focuses a field", async () => {
    await act(async () => renderProperties(false));
    const form = document.querySelector("form");
    const input = document.querySelector("input");
    const details = document.querySelector("details");
    if (!form || !input || !details) throw new Error("Missing editor controls");
    input.value = "";
    revealStudioProperties(form);
    expect(details.open).toBe(true);
    input.focus();
    expect(document.activeElement).toBe(input);
    expect(input.value).toBe("");
  });
});

describe("System grouped field editing", () => {
  const fields: FieldDescriptor[] = [
    {
      name: "voice",
      label: "Voice",
      widget: "object",
      required: false,
      fields: [
        {
          name: "tone",
          label: "Tone",
          widget: "select",
          options: ["Warm", "Direct"],
          required: true,
        },
        { name: "summary", label: "Summary", widget: "text", required: false },
      ],
    },
  ];
  function GroupedEditor({
    issues,
  }: {
    issues?: ValidationIssue[];
  }): ReactElement {
    const [draft, setDraft] = useState<Record<string, unknown>>({
      voice: {
        tone: "Warm",
        summary: "Keep this summary",
        futureField: "Preserved",
      },
      untouched: "Keep this too",
    });
    const [preview, setPreview] = useState(false);
    return (
      <form>
        <StudioEditorProperties
          presentation="document"
          reveal={Boolean(issues?.length)}
        >
          <StudioSystemFields
            fields={fields}
            draft={draft}
            title=""
            readOnly={false}
            issues={issues}
            onChange={(descriptor, raw) =>
              setDraft((current) => applyFieldChange(current, descriptor, raw))
            }
          />
        </StudioEditorProperties>
        <button type="button" onClick={() => setPreview((value) => !value)}>
          Toggle body view
        </button>
        <BodyEditor
          value="# Existing guidance"
          mode={preview ? "markdown" : "write"}
          onChange={() => {}}
          onModeChange={() => {}}
        />
        <output>{JSON.stringify(draft)}</output>
      </form>
    );
  }
  it("preserves siblings, unknown fields and body when a nested value changes and the disclosure toggles", async () => {
    await act(async () => root.render(<GroupedEditor />));
    const select = document.querySelector("select");
    const details = document.querySelector("details");
    if (!select || !details) throw new Error("Missing nested fields");
    details.open = true;
    await act(async () => {
      select.value = "Direct";
      select.dispatchEvent(new Event("change", { bubbles: true }));
    });
    expect(document.querySelector("output")?.textContent).toBe(
      JSON.stringify({
        voice: {
          tone: "Direct",
          summary: "Keep this summary",
          futureField: "Preserved",
        },
        untouched: "Keep this too",
      }),
    );
    details.open = false;
    await act(async () => document.querySelector("button")?.click());
    details.open = true;
    expect(document.querySelector("select")).toBe(select);
    expect(select.value).toBe("Direct");
    expect(document.body.textContent).toContain("Existing guidance");
  });
  it("reveals nested validation and focuses its field without remounting it", async () => {
    await act(async () => root.render(<GroupedEditor />));
    const select = document.querySelector("select");
    await act(async () =>
      root.render(
        <GroupedEditor
          issues={[
            { path: ["voice", "tone"], message: "Choose a different tone" },
          ]}
        />,
      ),
    );
    expect(document.querySelector("details")?.open).toBe(true);
    expect(document.querySelector("select")).toBe(select);
    expect(select?.getAttribute("aria-invalid")).toBe("true");
    expect(document.activeElement).toBe(select);
  });
});

describe("Studio App transport", () => {
  it("keeps Ask’s edit receipt separate from the editor’s save status", async () => {
    const client = createStudioQueryClient();
    const draftStore = new StudioChatDraftStore();
    const fetch: AppFetch = async (input) => {
      if (String(input) === "/api/chat/context-sessions")
        return Response.json({ conversationId: "sample" });
      if (String(input).startsWith("/api/chat/messages?id=sample"))
        return Response.json({
          messages: [
            {
              id: "answer",
              role: "assistant",
              content:
                "```proposal body\nNew body\n```\n```proposal selection\nReplacement\n```",
            },
          ],
        });
      throw new Error(`Unexpected Ask request: ${String(input)}`);
    };
    const render = async (unsaved: boolean): Promise<void> =>
      act(async () =>
        root.render(
          <AppFetchProvider fetch={fetch}>
            <QueryClientProvider client={client}>
              <StudioAskPanel
                chatApiPath="/api/chat"
                draftStore={draftStore}
                subject={SAMPLE}
                title="Sample"
                typeLabel="post"
                draft={{
                  read: () => "Old body",
                  saved: () => (unsaved ? "Old body" : "New body"),
                  write: () => {},
                }}
                selection={null}
                fields={askFields([])}
                agents={[]}
                onClose={() => {}}
                onClearSelection={() => {}}
              />
            </QueryClientProvider>
          </AppFetchProvider>,
        ),
      );
    const apply = async (field: string): Promise<void> => {
      const button = document.querySelector<HTMLButtonElement>(
        `[data-studio-chat-proposal="${field}"] button`,
      );
      if (!button) throw new Error(`Missing ${field} proposal`);
      await act(async () => button.click());
    };
    const notice = (): string | null | undefined =>
      document.querySelector('[data-studio-ask-panel] [role="status"]')
        ?.textContent;
    await render(true);
    await waitFor(
      () =>
        document.querySelector('[data-studio-chat-proposal="body"]') !== null,
    );
    await apply("body");
    expect(notice()).toStartWith("Updated the draft’s body.");
    await render(false);
    expect(notice()).toStartWith("Updated the draft’s body.");
    // Nothing was selected when it was asked, so there is nothing to replace.
    await apply("selection");
    expect(notice()).toStartWith("The selected passage has changed.");
  });

  it("requires an audience, sends no note text, and never retries an unconfirmed draft", async () => {
    const allowed = ["public", "shared", "restricted"];
    expect(draftAudiences("restricted", allowed)).toEqual(["restricted"]);
    expect(draftAudiences(undefined, allowed)).toEqual([]);
    expect(draftAudiences("public", undefined)).toEqual([]);
    const api = new StudioApi({
      basePath: "/studio",
      fetch: async (_input, init): Promise<Response> => {
        requests.push(String(init?.body));
        return Response.json({});
      },
    });
    const opened: string[] = [];
    await act(async () =>
      root.render(
        <QueryClientProvider client={createStudioQueryClient()}>
          <StudioApiProvider api={api}>
            <NotePostDraft
              title="Friday"
              note={{
                id: "secret-plan",
                entityType: "note",
                frontmatter: { visibility: "shared" },
                contentHash: "saved",
                body: "Not for history",
                created: "today",
                updated: "today",
              }}
              audiences={draftAudiences("shared", allowed)}
              cancel={() => {}}
              open={(id) => opened.push(id)}
            />
          </StudioApiProvider>
        </QueryClientProvider>,
      ),
    );
    const confirm = Array.from(document.querySelectorAll("button")).find(
      (button) => button.textContent === "Create draft",
    );
    const select = document.querySelector("select");
    if (!confirm || !select) throw new Error("Draft controls missing");
    expect(Array.from(select.options, (option) => option.value)).toEqual([
      "",
      "shared",
      "restricted",
    ]);
    await act(async () => confirm.click());
    expect(requests).toHaveLength(0);
    expect(document.body.textContent).toContain(
      "Choose who can read the draft",
    );
    await act(async () => {
      select.value = "shared";
      select.dispatchEvent(new Event("change", { bubbles: true }));
    });
    await act(async () => confirm.click());
    await waitFor(() =>
      document.body.textContent.includes("Check Posts before trying again"),
    );
    expect(requests.map((body): unknown => JSON.parse(body))).toEqual([
      {
        entityType: "post",
        idPath: ["friday"],
        frontmatter: { title: "Friday", visibility: "shared" },
        fromNote: {
          id: "secret-plan",
          contentHash: "saved",
          visibility: "shared",
        },
      },
    ]);
    expect(opened).toEqual([]);
    expect(document.body.contains(confirm)).toBe(false);
  });
  it.each(["note", "post"] as const)(
    "copies reply Markdown only after choosing the %s audience",
    async (entityType) => {
      const body = "**Time** and [space](https://example.org)";
      const api = new StudioApi({
        basePath: "/studio",
        fetch: async (_input, init): Promise<Response> => {
          requests.push(String(init?.body));
          return Response.json({ entityId: "writing" });
        },
      });
      const opened: string[] = [];
      await act(async () =>
        root.render(
          <QueryClientProvider client={createStudioQueryClient()}>
            <StudioApiProvider api={api}>
              <WritingDialog
                title="Writing"
                reply={{ entityType, body }}
                audiences={["restricted"]}
                cancel={() => {}}
                open={(id) => opened.push(id)}
              />
            </StudioApiProvider>
          </QueryClientProvider>,
        ),
      );
      const button = (name: string): HTMLButtonElement | undefined =>
        Array.from(document.querySelectorAll("button")).find(
          (b) => b.textContent === name,
        );
      const confirm = button(
        entityType === "note" ? "Save note" : "Create draft",
      );
      const select = document.querySelector("select");
      if (!confirm || !select) throw new Error("Missing reply controls");
      await act(async () => confirm.click());
      expect(requests).toHaveLength(0);
      await act(async () => {
        select.value = "restricted";
        select.dispatchEvent(new Event("change", { bubbles: true }));
      });
      await act(async () => confirm.click());
      const label = entityType === "note" ? "Open note" : "Open draft";
      await waitFor(() => Boolean(button(label)));
      expect(opened).toEqual([]);
      await act(async () => button(label)?.click());
      expect(opened).toEqual(["writing"]);
      expect(requests.map((text): unknown => JSON.parse(text))).toEqual([
        {
          entityType,
          idPath: ["writing"],
          frontmatter: {
            title: "Writing",
            visibility: "restricted",
            ...(entityType === "post" && {
              status: "draft",
              author: "",
              excerpt: "",
            }),
          },
          body,
        },
      ]);
    },
  );

  it("Home only names a recoverable entry after an authorised read and leaves its content in storage", async () => {
    const now = new Date().toISOString();
    const host = document.createElement("div");
    host.dataset["studioRoot"] = "";
    host.dataset["studioPrincipalId"] = "alex";
    document.body.append(host);
    for (const [user, id] of [
      ["alex", "denied"],
      ["alex", "ok"],
      ["other", "private"],
    ] as const)
      keepDraft(localStorage, draftKey(user, `post:${id}`), {
        body: "Hidden prose",
        draft: { title: "Hidden title" },
        savedAt: Date.now(),
        secretFields: [],
      });
    const api = new StudioApi({
      basePath: "/studio",
      fetch: async (input): Promise<Response> => {
        const url = String(input);
        if (url.endsWith("/home"))
          return Response.json({
            now,
            needsYou: [],
            needsYouCount: 0,
            drafts: [],
            published: [],
            status: {
              tone: "good",
              text: "Ready",
              history: { label: "History", href: "/studio/history" },
            },
          });
        requests.push(url);
        if (url.includes("denied"))
          return Response.json({ error: "Denied" }, { status: 403 });
        return Response.json({
          entity: {
            id: "ok",
            entityType: "post",
            frontmatter: { title: "Saved title" },
            body: "",
            updated: now,
            created: now,
            contentHash: "hash",
          },
        });
      },
    });
    await act(async () =>
      root.render(
        <QueryClientProvider client={createStudioQueryClient()}>
          <StudioApiProvider api={api}>
            <NoteDraftContext.Provider value={new StudioNoteDrafts()}>
              <StudioHomeView
                role="trusted"
                types={[
                  {
                    entityType: "post",
                    label: "Posts",
                    singularLabel: "Post",
                    classification: "content",
                    isSingleton: false,
                    hasBody: true,
                    count: 1,
                    hierarchy: studioTypeHierarchy("post"),
                    capabilities: {
                      canRead: true,
                      canCreate: true,
                      canUpdate: true,
                      canDelete: false,
                      canExtract: false,
                      canPublish: false,
                      canAssist: false,
                    },
                  },
                ]}
                onNavigate={() => {}}
                onAsk={() => {}}
              />
            </NoteDraftContext.Provider>
          </StudioApiProvider>
        </QueryClientProvider>,
      ),
    );
    await waitFor(() => document.body.textContent.includes("Saved title"));
    expect(
      document
        .querySelector('[aria-labelledby="home-unfinished"] a')
        ?.getAttribute("href"),
    ).toBe("/studio/entities/post/ok");
    expect(document.body.textContent).not.toContain("Hidden");
    expect(requests).toHaveLength(2);
    expect(requests.join()).not.toContain("private");
    expect(localStorage.getItem(draftKey("alex", "post:denied"))).toContain(
      "Hidden prose",
    );
  });

  it("distinguishes temporary Home conversation failures from revoked access and empty results", async () => {
    const now = "2026-07-11T10:00:00Z";
    const api = new StudioApi({
      basePath: "/studio",
      fetch: async (): Promise<Response> =>
        Response.json({
          now,
          needsYou: [],
          needsYouCount: 0,
          drafts: [],
          published: [],
          status: {
            tone: "good",
            text: "Ready",
            history: { label: "History", href: "/studio/history" },
          },
        }),
    });
    const client = createStudioQueryClient();
    let status = 200;
    const fetch: AppFetch = async () =>
      Response.json(
        {
          sessions:
            status === 200
              ? [{ id: "sample", title: "Saved discussion", lastActiveAt: now }]
              : [],
        },
        { status },
      );
    await act(async () => {
      root.render(
        <QueryClientProvider client={client}>
          <AppFetchProvider fetch={fetch}>
            <StudioApiProvider api={api}>
              <NoteDraftContext.Provider value={new StudioNoteDrafts()}>
                <StudioHomeView
                  role="trusted"
                  chatApiPath="/api/chat"
                  onAsk={() => {}}
                  onNavigate={() => {}}
                />
              </NoteDraftContext.Provider>
            </StudioApiProvider>
          </AppFetchProvider>
        </QueryClientProvider>,
      );
    });
    const shown = (): string => document.body.textContent;
    const refresh = async (code: number): Promise<void> => {
      status = code;
      await act(async () => {
        await client.invalidateQueries({
          queryKey: ["studio", "home", "conversations"],
        });
      });
    };
    await waitFor(() => shown().includes("Saved discussion"));
    await refresh(503);
    await waitFor(() => shown().includes("Showing earlier conversations"));
    expect(shown()).toContain("Saved discussion");
    await refresh(403);
    await waitFor(() => shown().includes("Conversations unavailable"));
    expect(shown()).not.toContain("Saved discussion");
    await refresh(201);
    await waitFor(() => !shown().includes("Conversations unavailable"));
    expect(document.getElementById("home-continue")).toBeNull();
  });

  it("keeps a pending save, the next thought and the receipt across Home remounts", async () => {
    const pending = Promise.withResolvers<Response>();
    const home = {
      role: "trusted",
      onAsk: (): void => {},
      onNavigate: (): void => {},
    } as const;
    const api = new StudioApi({
      basePath: "/studio",
      fetch: async (input, init): Promise<Response> => {
        if (init?.method === "POST") {
          requests.push(String(input));
          return pending.promise;
        }
        return Response.json({
          now: "2026-07-11T10:00:00Z",
          needsYou: [],
          needsYouCount: 0,
          drafts: [],
          published: [],
          status: {
            tone: "good",
            text: "Ready",
            history: { label: "History", href: "/studio/history" },
          },
        });
      },
    });
    const client = createStudioQueryClient();
    const drafts = new StudioNoteDrafts();
    const showHome = async (visible: boolean): Promise<void> =>
      act(async () => {
        root.render(
          <QueryClientProvider client={client}>
            <StudioApiProvider api={api}>
              <NoteDraftContext.Provider value={drafts}>
                {visible && <StudioHomeView {...home} />}
              </NoteDraftContext.Provider>
            </StudioApiProvider>
          </QueryClientProvider>,
        );
      });
    await showHome(true);
    await waitFor(
      () => document.querySelector("[data-home-composer] textarea") !== null,
    );
    const field = document.querySelector<HTMLTextAreaElement>(
      "[data-home-composer] textarea",
    );
    if (!field) throw new Error("Home composer missing");
    expect(field.placeholder).not.toContain("ask");
    const type = async (text: string): Promise<void> => {
      await act(async () => {
        Object.getOwnPropertyDescriptor(
          HTMLTextAreaElement.prototype,
          "value",
        )?.set?.call(field, text);
        field.dispatchEvent(new Event("input", { bubbles: true }));
      });
    };
    await type("Saturday cover");
    const newline = new KeyboardEvent("keydown", {
      key: "Enter",
      shiftKey: true,
      bubbles: true,
      cancelable: true,
    });
    await act(async () => {
      field.dispatchEvent(newline);
    });
    expect(newline.defaultPrevented).toBe(false);
    expect(requests).toHaveLength(0);
    const save = document.querySelector<HTMLButtonElement>(
      "[data-home-composer] button",
    );
    if (!save) throw new Error("Home save button missing");
    expect(save.textContent).toBe("Save public note");
    await act(async () => save.click());
    await waitFor(() => save.textContent === "Saving…");
    await type("Ask about opening times");
    await showHome(false);
    await showHome(true);
    const returned = document.querySelector<HTMLButtonElement>(
      "[data-home-composer] button",
    );
    if (!returned) throw new Error("Home save button missing after navigation");
    expect(returned.textContent).toBe("Saving…");
    expect(returned.disabled).toBe(true);
    await act(async () => returned.click());
    expect(requests).toHaveLength(1);
    await showHome(false);
    pending.resolve(
      Response.json({ entityId: "saturday-cover", jobId: "saved" }),
    );
    await waitFor(() => drafts.readHomeSave()?.kind === "saved");
    await showHome(true);
    await waitFor(
      () =>
        document.querySelector("[data-home-composer] a")?.textContent ===
        "Open Saturday cover",
    );
    expect(
      document.querySelector<HTMLTextAreaElement>(
        "[data-home-composer] textarea",
      )?.value,
    ).toBe("Ask about opening times");
  });

  it("retires a failed publish token until the author reviews a fresh confirmation", async () => {
    const requests: string[] = [];
    let reads = 0;
    const show = async (unsaved = false): Promise<void> =>
      act(async () =>
        root.render(
          <LifecycleActions
            entityType="post"
            entityId="quiet"
            title="Quiet Fridays"
            state="draft"
            unsaved={unsaved}
            onReview={async () => {
              if (++reads === 1) throw new Error("Offline");
            }}
            lifecycle={{
              field: "status",
              initial: "draft",
              states: [{ id: "draft", label: "Draft" }],
              steps: [
                {
                  action: "publish",
                  label: "Publish now",
                  from: ["draft"],
                  to: "published",
                  primary: true,
                  confirms: true,
                },
              ],
            }}
            onStep={async (request) => {
              requests.push(request.confirmationToken ?? "prepare");
              if (request.confirmed) throw new Error("The entry changed.");
              return {
                needsConfirmation: true,
                summary: `Review ${requests.length}`,
                token: `token-${requests.length}`,
              };
            }}
          />,
        ),
      );
    const click = async (label: string): Promise<void> => {
      const button = [...document.querySelectorAll("button")].find(
        (node) => node.textContent === label,
      );
      if (!button) throw new Error(`Missing action: ${label}`);
      await act(async () => button.click());
    };
    await show();
    await click("Publish now");
    await click("Review again");
    expect(reads).toBe(0);
    requests.length = 0;
    await click("Publish now");
    await click("Confirm");
    const dialog = document.querySelector('[role="alertdialog"]');
    if (!dialog) throw new Error("Publication failure lost the dialog");
    expect(dialog.querySelector('[role="alert"]')?.textContent).toContain(
      "The entry changed.",
    );
    expect(
      [...dialog.querySelectorAll("button")].map(
        (button) => button.textContent,
      ),
    ).toEqual(["Close", "Review again"]);
    await act(async () => {
      window.dispatchEvent(new Event(TAKE_PRIMARY_STEP_EVENT));
    });
    expect(requests).toEqual(["prepare", "token-1"]);
    await click("Review again");
    expect(reads).toBe(1);
    expect(dialog.textContent).toContain("Offline");
    expect(dialog.textContent).not.toContain("Confirm");
    await show(true);
    expect(dialog.textContent).not.toContain("Review again");
    await show();
    await click("Review again");
    expect(reads).toBe(2);
    expect(document.querySelector('[role="alertdialog"]')).toBeNull();
    expect(requests).toEqual(["prepare", "token-1"]);
    await click("Publish now");
    expect(
      document.querySelector('[role="alertdialog"]')?.textContent,
    ).toContain("Review 3");
    expect(requests).toEqual(["prepare", "token-1", "prepare"]);
  });

  it("does not inherit a historical folder from a note creation URL", async () => {
    const destinations: unknown[] = [];
    const api = new StudioApi({
      basePath: "/studio",
      fetch: async (input, init): Promise<Response> => {
        const url = new URL(String(input), "http://brain.test");
        requests.push(String(input));
        if (url.pathname.endsWith("/types"))
          return Response.json({
            types: [
              {
                entityType: "note",
                label: "Notes",
                singularLabel: "Note",
                isSingleton: false,
                hasBody: false,
                count: 1,
                hierarchy: studioTypeHierarchy("note"),
                capabilities: {
                  canRead: true,
                  canCreate: true,
                  canUpdate: true,
                  canDelete: false,
                  canAssist: false,
                  canPublish: false,
                  canExtract: false,
                },
              },
            ],
            workspaces: [],
          });
        if (url.pathname.endsWith("/schema"))
          return Response.json({
            entityType: "note",
            format: "frontmatter",
            isSingleton: false,
            hasBody: false,
            fields: [],
          });
        if (url.pathname.endsWith("/hierarchy"))
          return Response.json({
            prefix: ["book"],
            folders: [],
            entities: [],
            total: 0,
          });
        if (url.pathname.endsWith("/destination")) {
          if (typeof init?.body === "string")
            destinations.push(JSON.parse(init.body));
          return Response.json({
            idPath: ["intro"],
            entityId: "intro",
            entityLeaf: { start: 0, end: 5 },
            filePath: "intro.md",
            fileLeaf: { start: 0, end: 5 },
          });
        }
        return Response.json({}, { status: 404 });
      },
    });
    const history = createMemoryHistory({
      initialEntries: [
        "/studio/entities/note?mode=create&prefix=%5B%22book%22%5D",
      ],
    });
    const router = createStudioRouter("/studio", App, history);
    await act(async () =>
      root.render(
        <QueryClientProvider client={createStudioQueryClient()}>
          <StudioApiProvider api={api}>
            <RouterProvider router={router} />
          </StudioApiProvider>
        </QueryClientProvider>,
      ),
    );
    await waitFor(
      () => document.querySelector('input[name="segment"]') !== null,
    );
    const segment = document.querySelector<HTMLInputElement>(
      'input[name="segment"]',
    );
    if (!segment) throw new Error("Missing Segment");
    await act(async () => {
      Object.getOwnPropertyDescriptor(
        windowInstance.HTMLInputElement.prototype,
        "value",
      )?.set?.call(segment, "intro");
      segment.dispatchEvent(new Event("input", { bubbles: true }));
      segment.dispatchEvent(new Event("change", { bubbles: true }));
    });
    await waitFor(() => destinations.length > 0);
    expect(destinations.at(-1)).toMatchObject({ idPath: ["intro"] });
  });
  it("navigates folders through history and sends only segments when creating there", async () => {
    const writes: unknown[] = [];
    let conflict = true;
    const api = new StudioApi({
      basePath: "/studio",
      fetch: async (input, init): Promise<Response> => {
        const url = new URL(String(input), "http://brain.test");
        requests.push(String(input));
        if (url.pathname.endsWith("/types"))
          return Response.json({
            types: [
              {
                entityType: "section",
                label: "Book sections",
                singularLabel: "Book section",
                isSingleton: false,
                hasBody: false,
                count: conflict ? 2 : 3,
                hierarchy: studioTypeHierarchy("section"),
                capabilities: {
                  canRead: true,
                  canCreate: true,
                  canUpdate: true,
                  canDelete: false,
                  canAssist: false,
                  canPublish: false,
                  canExtract: false,
                },
              },
            ],
            workspaces: [],
          });
        if (url.pathname.endsWith("/schema"))
          return Response.json({
            entityType: "section",
            format: "frontmatter",
            isSingleton: false,
            hasBody: true,
            fields: [],
          });
        if (url.pathname.endsWith("/hierarchy"))
          return Response.json({
            prefix: url.searchParams.has("prefix") ? ["book-1"] : null,
            folders: url.searchParams.has("prefix")
              ? []
              : [{ path: ["book-1"], name: "book-1", descendantCount: 2 }],
            entities: [],
            total: 0,
          });
        if (url.pathname.endsWith("/destination"))
          return Response.json({
            idPath: ["book-1", "intro"],
            entityId: "book-1:intro",
            filePath: "section/book-1/intro.md",
            entityLeaf: { start: 7, end: 12 },
            fileLeaf: { start: 15, end: 20 },
          });
        if (url.pathname.endsWith("/entities") && init?.method === "POST") {
          writes.push(JSON.parse(String(init.body)));
          if (!conflict)
            return Response.json(
              { entityId: "book-1:intro", jobId: "created" },
              { status: 201 },
            );
          return Response.json(
            {
              error: "Destination exists",
              issues: [
                { path: ["segment"], message: "Choose a different segment." },
              ],
            },
            { status: 409 },
          );
        }
        // Count refresh must not reset the draft while another invalidation is pending.
        if (!conflict && url.pathname.endsWith("/sync-status"))
          await new Promise((resolve) => setTimeout(resolve, 40));
        if (url.pathname.endsWith("/entities"))
          return Response.json({
            entity: {
              id: "book-1:intro",
              entityType: "section",
              frontmatter: {},
              body: "",
              contentHash: "hash",
              created: "2026-09-13T00:00:00Z",
              updated: "2026-09-13T00:00:00Z",
            },
          });
        return Response.json({ directorySync: false, git: null });
      },
    });
    const history = createMemoryHistory({
      initialEntries: ["/studio/entities/section"],
    });
    const router = createStudioRouter("/studio", App, history);
    await act(async () =>
      root.render(
        <QueryClientProvider client={createStudioQueryClient()}>
          <StudioApiProvider api={api}>
            <RouterProvider router={router} />
          </StudioApiProvider>
        </QueryClientProvider>,
      ),
    );
    await waitFor(
      () => document.querySelector("[data-studio-folder]") !== null,
    );
    await act(async () =>
      document
        .querySelector<HTMLAnchorElement>("[data-studio-folder]")
        ?.click(),
    );
    await waitFor(
      () => document.querySelector('[aria-label="Folder trail"]') !== null,
    );
    expect(document.querySelector("h1")?.textContent).toBe("Book sections");
    // The browser tab names the page, so tabs and history entries differ.
    expect(document.title).toBe("Book sections — Brain");
    expect(history.location.search).toContain("prefix=%5B%22book-1%22%5D");
    await act(async () => history.back());
    await waitFor(
      () => document.querySelector("[data-studio-folder]") !== null,
    );
    expect(document.querySelector('[aria-label="Folder trail"]')).toBeNull();
    await act(async () => history.forward());
    await waitFor(
      () => document.querySelector('[aria-label="Folder trail"]') !== null,
    );
    const create = [...document.querySelectorAll("button")].find(
      (button) => button.textContent === "New book section",
    );
    if (!create) throw new Error("Missing New action");
    await act(async () => create.click());
    await waitFor(
      () => document.querySelector('input[name="segment"]') !== null,
    );
    expect(document.querySelector("[data-studio-folder-action]")).toBeNull();
    expect(document.querySelector('[aria-label="Folder trail"] a')).toBeNull();
    const segment = document.querySelector<HTMLInputElement>(
      'input[name="segment"]',
    );
    if (!segment) throw new Error("Missing Segment");
    expect(segment.closest("[data-studio-creation-layout]")).not.toBeNull();
    // A new entry starts where it is written, says it does not exist yet, and
    // says why it cannot be created before it has a file name.
    expect(
      document
        .querySelector("[data-body-mode]")
        ?.getAttribute("data-body-mode"),
    ).toBe("write");
    expect(document.body.textContent).toContain("Not created yet");
    expect(document.body.textContent).not.toContain("Unsaved changes");
    expect(document.body.textContent).toContain(
      "Name the file to create this entry.",
    );
    expect(document.title).toBe("New book section — Book sections — Brain");
    // Where the save stands and why it cannot happen read as two phrases,
    // not one run-together line.
    const saveState = document.querySelector("[data-studio-save-state]");
    expect(saveState?.querySelector('[role="status"]')?.textContent).toBe(
      "Not created yet",
    );
    expect(saveState?.querySelector("#studio-save-reason")?.textContent).toBe(
      "Name the file to create this entry.",
    );
    const sheet = document.createElement("style");
    sheet.textContent = await readStudioStylesheet();
    document.head.append(sheet);
    if (!saveState) throw new Error("Missing save state");
    expect(getComputedStyle(saveState).display).toBe("flex");
    expect(getComputedStyle(saveState).columnGap).toBe("10px");
    // An open entry has the room: the navigation folds to its rail.
    const shell = document.querySelector("[data-studio-body]");
    if (!shell) throw new Error("Missing Studio body");
    expect(
      document
        .querySelector(".studio-navigation")
        ?.getAttribute("data-collapsed"),
    ).toBe("true");
    expect(getComputedStyle(shell).gridTemplateColumns).toBe(
      "68px minmax(0,1fr)",
    );
    // Properties are an inspector beside the document, on its right.
    const editorForm = document.querySelector<HTMLFormElement>(
      "form[data-studio-editor]",
    );
    const inspector = document.querySelector("aside[data-studio-properties]");
    if (!editorForm || !inspector) throw new Error("Missing editor parts");
    expect(getComputedStyle(inspector).gridColumn).toBe("2");
    // ⌘\ hides it for this type and gives the document the width, wherever
    // focus is on the page.
    const toggleInspector = async (): Promise<void> => {
      await act(async () => {
        document.body.dispatchEvent(
          new KeyboardEvent("keydown", {
            key: "\\",
            metaKey: true,
            bubbles: true,
          }),
        );
      });
    };
    await toggleInspector();
    expect(editorForm.getAttribute("data-inspector")).toBe("hidden");
    expect(getComputedStyle(inspector).display).toBe("none");
    expect(getComputedStyle(editorForm).gridTemplateColumns).toBe(
      "minmax(0,1fr)",
    );
    expect(localStorage.getItem("studio.inspector.section")).toBe("hidden");
    await toggleInspector();
    expect(editorForm.getAttribute("data-inspector")).toBe("shown");
    expect(
      [...document.querySelectorAll("button")].some(
        (button) => button.textContent === "Create",
      ),
    ).toBe(true);
    await act(async () => {
      Object.getOwnPropertyDescriptor(
        windowInstance.HTMLInputElement.prototype,
        "value",
      )?.set?.call(segment, "intro");
      segment.dispatchEvent(new Event("input", { bubbles: true }));
      segment.dispatchEvent(new Event("change", { bubbles: true }));
    });
    await waitFor(() =>
      document.body.textContent.includes("section/book-1/intro.md"),
    );
    await act(async () =>
      document
        .querySelector<HTMLFormElement>("[data-studio-editor]")
        ?.dispatchEvent(
          new Event("submit", { bubbles: true, cancelable: true }),
        ),
    );
    await waitFor(() => writes.length === 1);
    expect(writes[0]).toEqual({
      entityType: "section",
      idPath: ["book-1", "intro"],
      frontmatter: {},
      body: "",
    });
    await waitFor(() =>
      document.body.textContent.includes("Choose a different segment."),
    );
    expect(segment.getAttribute("aria-invalid")).toBe("true");
    conflict = false;
    await act(async () =>
      document
        .querySelector<HTMLFormElement>("[data-studio-editor]")
        ?.dispatchEvent(
          new Event("submit", { bubbles: true, cancelable: true }),
        ),
    );
    await waitFor(
      () =>
        history.location.pathname.endsWith("book-1%3Aintro") &&
        document.querySelector('input[name="segment"]') === null,
    );
    await act(async () =>
      document
        .querySelector<HTMLButtonElement>(
          '[data-studio-page-head] [aria-label^="Back to"]',
        )
        ?.click(),
    );
    await waitFor(
      () => document.querySelector("[data-studio-library]") !== null,
    );
    expect(document.querySelector('input[name="segment"]')).toBeNull();
    expect(history.location.search).toBe("?prefix=%5B%22book-1%22%5D");
  });

  it("opens the brain's images at their own address", async () => {
    const api = new StudioApi({
      basePath: "/studio",
      fetch: async (input): Promise<Response> => {
        const url = new URL(String(input), "http://brain.test");
        if (url.pathname.endsWith("/types"))
          return Response.json({
            types: [
              {
                entityType: "post",
                label: "Posts",
                singularLabel: "Post",
                isSingleton: false,
                hasBody: true,
                count: 0,
                hierarchy: studioTypeHierarchy("post"),
                capabilities: {
                  canRead: true,
                  canCreate: false,
                  canUpdate: false,
                  canDelete: false,
                  canAssist: false,
                  canPublish: false,
                  canExtract: false,
                },
              },
            ],
            workspaces: [],
          });
        if (url.pathname.endsWith("/image-library"))
          return Response.json({ total: 0, images: [] });
        return Response.json({ directorySync: false, git: null });
      },
    });
    const router = createStudioRouter(
      "/studio",
      App,
      createMemoryHistory({ initialEntries: ["/studio/images"] }),
    );
    await act(async () =>
      root.render(
        <QueryClientProvider client={createStudioQueryClient()}>
          <StudioApiProvider api={api}>
            <RouterProvider router={router} />
          </StudioApiProvider>
        </QueryClientProvider>,
      ),
    );
    await waitFor(
      () => document.querySelector("[data-studio-images]") !== null,
    );
    expect(document.querySelector("[data-studio-images] h1")?.textContent).toBe(
      "Images",
    );
  });

  it("opens the brain's documents at their own address, on the one named", async () => {
    const requests: string[] = [];
    const api = new StudioApi({
      basePath: "/studio",
      fetch: async (input): Promise<Response> => {
        const url = new URL(String(input), "http://brain.test");
        requests.push(`${url.pathname}${url.search}`);
        if (url.pathname.endsWith("/types"))
          return Response.json({ types: [], workspaces: [] });
        if (url.pathname.endsWith("/document-library"))
          return Response.json({
            total: 1,
            documents: [
              {
                id: "field-report",
                title: "Field report",
                format: "PDF",
                updated: "2026-07-01T00:00:00.000Z",
              },
            ],
          });
        if (url.pathname.endsWith("/document-details"))
          return Response.json({
            id: "field-report",
            title: "Field report",
            format: "PDF",
            filename: "field-report.pdf",
            updated: "2026-07-01T00:00:00.000Z",
            contentHash: "hash",
            usedIn: [],
          });
        return Response.json({ directorySync: false, git: null });
      },
    });
    const history = createMemoryHistory({
      // A link to the entry, as search, the palette and other pages make.
      initialEntries: ["/studio/entities/document/field-report"],
    });
    const router = createStudioRouter("/studio", App, history);
    await act(async () =>
      root.render(
        <QueryClientProvider client={createStudioQueryClient()}>
          <StudioApiProvider api={api}>
            <RouterProvider router={router} />
          </StudioApiProvider>
        </QueryClientProvider>,
      ),
    );
    // The panel and the list load apart; wait for both.
    await waitFor(
      () =>
        document.querySelector("[data-studio-document-details]") !== null &&
        document.querySelector('[data-studio-document="field-report"]') !==
          null,
    );
    expect(history.location.pathname).toBe("/studio/documents");
    expect(history.location.search).toBe("?id=field-report");
    expect(
      document.querySelector("[data-studio-documents] h1")?.textContent,
    ).toBe("Documents");
    expect(
      document
        .querySelector('[data-studio-document="field-report"]')
        ?.getAttribute("aria-pressed"),
    ).toBe("true");
    // The document is never read as an editor entry.
    expect(requests.some((entry) => entry.includes("/entities?"))).toBe(false);
  });

  it("opens an entry on the writing, its Markdown one quiet step away", async () => {
    const entity = {
      id: "field-notes",
      entityType: "post",
      frontmatter: { title: "Field notes" },
      body: "# Field notes\n\nWritten here.",
      contentHash: "hash",
      created: "2026-09-13T00:00:00Z",
      updated: "2026-09-13T00:00:00Z",
    };
    const api = new StudioApi({
      basePath: "/studio",
      fetch: async (input): Promise<Response> => {
        const url = new URL(String(input), "http://brain.test");
        if (url.pathname.endsWith("/types"))
          return Response.json({
            types: [
              {
                entityType: "post",
                label: "Posts",
                singularLabel: "Post",
                isSingleton: false,
                hasBody: true,
                count: 1,
                hierarchy: studioTypeHierarchy("post"),
                capabilities: {
                  canRead: true,
                  canCreate: true,
                  canUpdate: true,
                  canDelete: false,
                  canAssist: false,
                  canPublish: false,
                  canExtract: false,
                },
              },
            ],
            workspaces: [],
          });
        if (url.pathname.endsWith("/schema"))
          return Response.json({
            entityType: "post",
            format: "frontmatter",
            isSingleton: false,
            hasBody: true,
            fields: [{ name: "title", label: "Title", widget: "string" }],
          });
        if (url.pathname.endsWith("/entities"))
          return Response.json({ entity });
        return Response.json({ directorySync: false, git: null });
      },
    });
    const router = createStudioRouter(
      "/studio",
      App,
      createMemoryHistory({
        initialEntries: ["/studio/entities/post/field-notes"],
      }),
    );
    await act(async () =>
      root.render(
        <QueryClientProvider client={createStudioQueryClient()}>
          <StudioApiProvider api={api}>
            <RouterProvider router={router} />
          </StudioApiProvider>
        </QueryClientProvider>,
      ),
    );
    await waitFor(() => document.querySelector("[data-body-mode]") !== null);
    expect(
      document
        .querySelector("[data-body-mode]")
        ?.getAttribute("data-body-mode"),
    ).toBe("write");
    expect(
      document
        .querySelector("[data-markdown-toggle]")
        ?.getAttribute("aria-pressed"),
    ).toBe("false");
    // ? lists the editor's keyboard shortcuts; typed into a field, it is text.
    const press = async (target: EventTarget): Promise<void> => {
      await act(async () => {
        target.dispatchEvent(
          new KeyboardEvent("keydown", { key: "?", bubbles: true }),
        );
      });
    };
    const title = document.querySelector('[name="title"]');
    if (!title) throw new Error("Missing title");
    await press(title);
    expect(document.querySelector('[role="dialog"]')).toBeNull();
    await press(document.body);
    await waitFor(() => document.querySelector('[role="dialog"]') !== null);
    const shortcuts = document.querySelector('[role="dialog"]')?.textContent;
    expect(shortcuts).toContain("Keyboard shortcuts");
    expect(shortcuts).toContain("Save changes");
    expect(shortcuts).toContain("Show or hide Details");
    expect(shortcuts).toContain("Search or do anything");
  });

  it("opens an existing singleton regardless of its stored ID depth", async () => {
    const entity = {
      id: "profile:singleton",
      entityType: "profile",
      frontmatter: {},
      body: "",
      contentHash: "hash",
      created: "2026-09-13T00:00:00Z",
      updated: "2026-09-13T00:00:00Z",
    };
    const api = new StudioApi({
      basePath: "/studio",
      fetch: async (input): Promise<Response> => {
        const url = new URL(String(input), "http://brain.test");
        requests.push(String(input));
        if (url.pathname.endsWith("/types"))
          return Response.json({
            types: [
              {
                entityType: "profile",
                label: "Profile",
                singularLabel: "Profile",
                isSingleton: true,
                hasBody: false,
                count: 1,
                hierarchy: studioTypeHierarchy("profile"),
                capabilities: {
                  canRead: true,
                  canCreate: true,
                  canUpdate: true,
                  canDelete: false,
                  canAssist: false,
                  canPublish: false,
                  canExtract: false,
                },
              },
            ],
            workspaces: [],
          });
        if (url.pathname.endsWith("/schema"))
          return Response.json({
            entityType: "profile",
            format: "frontmatter",
            isSingleton: true,
            hasBody: false,
            fields: [],
          });
        if (url.pathname.endsWith("/hierarchy"))
          return Response.json({
            entities:
              url.searchParams.get("scope") === "collection" ? [entity] : [],
            total: 1,
          });
        if (url.pathname.endsWith("/entities"))
          return Response.json({ entity });
        return Response.json({ directorySync: false, git: null });
      },
    });
    const router = createStudioRouter(
      "/studio",
      App,
      createMemoryHistory({ initialEntries: ["/studio/entities/profile"] }),
    );
    await act(async () =>
      root.render(
        <QueryClientProvider client={createStudioQueryClient()}>
          <StudioApiProvider api={api}>
            <RouterProvider router={router} />
          </StudioApiProvider>
        </QueryClientProvider>,
      ),
    );
    await waitFor(() =>
      requests.some((url) => url.includes("id=profile%3Asingleton")),
    );
    expect(document.querySelector('input[name="segment"]')).toBeNull();
  });

  it.each([
    [401, "no longer authenticated"],
    [403, "permission"],
    [404, "unavailable"],
    [503, "could not load"],
  ] as const)(
    "distinguishes a failed navigation read (%s) from an empty collection",
    async (status, message) => {
      let recovered = false;
      const methods: string[] = [];
      const api = new StudioApi({
        basePath: "/studio",
        fetch: async (input, init): Promise<Response> => {
          methods.push(init?.method ?? "GET");
          if (String(input).endsWith("/types"))
            return recovered
              ? Response.json({ types: [], workspaces: [] })
              : Response.json({ error: "Read failed" }, { status });
          return Response.json({ directorySync: false, git: null });
        },
      });
      const client = createStudioQueryClient();
      const router = createStudioRouter(
        "/studio",
        App,
        createMemoryHistory({ initialEntries: ["/studio"] }),
      );
      await act(async () =>
        root.render(
          <QueryClientProvider client={client}>
            <StudioApiProvider api={api}>
              <RouterProvider router={router} />
            </StudioApiProvider>
          </QueryClientProvider>,
        ),
      );
      await waitFor(() => document.body.textContent.includes(message));
      expect(document.body.textContent).not.toContain(
        "No readable collections",
      );
      recovered = true;
      await act(async () => {
        [...document.querySelectorAll("button")]
          .find((button) => button.textContent === "Retry")
          ?.click();
      });
      await waitFor(() =>
        document.body.textContent.includes("No readable collections"),
      );
      expect(methods.every((method) => method === "GET")).toBe(true);
      client.clear();
    },
  );

  it("keeps an unavailable destination distinct from an empty account and offers a return", async () => {
    const api = new StudioApi({
      basePath: "/studio",
      fetch: async (input): Promise<Response> =>
        Response.json(
          String(input).endsWith("/types")
            ? { types: [], workspaces: [] }
            : { directorySync: false, git: null },
        ),
    });
    const history = createMemoryHistory({
      initialEntries: ["/studio/entities/missing"],
    });
    const router = createStudioRouter("/studio", App, history);
    const client = createStudioQueryClient();
    await act(async () =>
      root.render(
        <QueryClientProvider client={client}>
          <StudioApiProvider api={api}>
            <RouterProvider router={router} />
          </StudioApiProvider>
        </QueryClientProvider>,
      ),
    );
    await waitFor(() => document.body.textContent.includes("not open to you"));
    expect(document.body.textContent).not.toContain("No readable collections");
    await act(async () => {
      [...document.querySelectorAll("button")]
        .find((button) => button.textContent === "Open Studio")
        ?.click();
    });
    await waitFor(() =>
      document.body.textContent.includes("No readable collections"),
    );
    expect(history.location.pathname).toBe("/studio");
    client.clear();
  });
  it("associates server errors with fields and focuses only the first rejected field", async () => {
    const issues: ValidationIssue[] = [
      { path: ["title"], message: "Use a shorter title" },
      { path: [], message: "Check the record settings" },
    ];
    const render = (title: string): void =>
      root.render(
        <form>
          <Field
            descriptor={{
              name: "title",
              label: "Title",
              widget: "string",
              required: true,
            }}
            value={title}
            issues={issues}
            onChange={() => {}}
          />
          <Field
            descriptor={{
              name: "slug",
              label: "Slug",
              widget: "string",
              required: true,
            }}
            value="slug"
            issues={issues}
            onChange={() => {}}
          />
          <SaveStateNotice
            state={{ kind: "error", message: "Invalid frontmatter", issues }}
          />
        </form>,
      );
    await act(async () => render("My draft"));
    const title = document.querySelector<HTMLInputElement>(
      '[aria-invalid="true"]',
    );
    expect(document.activeElement).toBe(title);
    expect(
      document.getElementById(title?.getAttribute("aria-describedby") ?? "")
        ?.textContent,
    ).toContain("Use a shorter title");
    expect(title?.value).toBe("My draft");
    expect(document.body.textContent).toContain("Check the record settings");
    const slug = document.querySelectorAll("input")[1];
    if (!slug) throw new Error("Missing slug input");
    slug.focus();
    await act(async () => render("Corrected draft"));
    expect(document.activeElement).toBe(slug);
  });

  it("reveals a hidden property before returning focus to a rejected field", async () => {
    const issues = [{ path: ["slug"], message: "Choose a shorter slug" }];
    await act(async () =>
      root.render(
        <form>
          <section data-studio-properties="" hidden>
            <Field
              descriptor={{ name: "slug", label: "Slug", widget: "string" }}
              value="my-very-long-slug"
              issues={issues}
              onChange={() => {}}
            />
          </section>
          <SaveStateNotice
            state={{ kind: "error", message: "Invalid record", issues }}
            onRevealField={(field) =>
              field
                .closest("[data-studio-properties]")
                ?.removeAttribute("hidden")
            }
          />
        </form>,
      ),
    );
    const review = document.querySelector<HTMLButtonElement>("button");
    expect(review?.textContent).toBe("Review field");
    expect(document.querySelector("details")).toBeNull();
    review?.focus();
    await act(async () => review?.click());
    await waitFor(() => document.activeElement?.tagName === "INPUT");
    expect(
      document.querySelector("[data-studio-properties][hidden]"),
    ).toBeNull();
    expect(document.activeElement?.getAttribute("aria-invalid")).toBe("true");
    expect(
      document.body.textContent.match(/Choose a shorter slug/g),
    ).toHaveLength(1);
  });

  it("reveals and focuses validation errors that have no editable field", async () => {
    await act(async () =>
      root.render(
        <form>
          <SaveStateNotice
            state={{
              kind: "error",
              message: "Invalid record",
              issues: [
                {
                  path: [],
                  message: "Choose a supported record configuration",
                },
              ],
            }}
          />
        </form>,
      ),
    );
    expect(document.activeElement?.getAttribute("aria-label")).toBe(
      "Save failed",
    );
    expect(document.querySelector("details")?.open).toBe(true);
    expect(document.body.textContent).toContain(
      "Choose a supported record configuration",
    );
  });

  it.each([200, 422])(
    "does not apply a late save response (%s) to another record",
    async (status) => {
      const pending = { resolve: (_response: Response): void => {} };
      let saves = 0;
      const makeEntity = (id: string): Record<string, unknown> => ({
        id,
        entityType: "post",
        frontmatter: { title: id },
        body: "",
        contentHash: id,
        created: "2026-09-11T00:00:00Z",
        updated: "2026-09-11T00:00:00Z",
      });
      const api = new StudioApi({
        basePath: "/studio",
        fetch: async (input, init): Promise<Response> => {
          const url = new URL(String(input), "http://brain.test");
          if (init?.method === "PUT") {
            saves += 1;
            return new Promise<Response>((resolve) => {
              pending.resolve = resolve;
            });
          }
          if (url.pathname.endsWith("/types"))
            return Response.json({
              types: [
                {
                  entityType: "post",
                  label: "Posts",
                  singularLabel: "Post",
                  count: 2,
                  hierarchy: studioTypeHierarchy("post"),
                  isSingleton: false,
                  hasBody: false,
                  capabilities: {
                    canRead: true,
                    canUpdate: true,
                    canCreate: false,
                    canDelete: false,
                    canAssist: false,
                    canPublish: false,
                    canExtract: false,
                  },
                },
              ],
              workspaces: [],
            });
          if (url.pathname.endsWith("/schema"))
            return Response.json({
              entityType: "post",
              format: "frontmatter",
              isSingleton: false,
              hasBody: false,
              fields: [
                {
                  name: "title",
                  label: "Title",
                  widget: "string",
                  required: true,
                },
              ],
            });
          if (
            url.pathname.endsWith("/entities") ||
            url.pathname.endsWith("/hierarchy")
          )
            return Response.json(
              url.searchParams.has("id")
                ? { entity: makeEntity(url.searchParams.get("id") ?? "first") }
                : {
                    entities: [makeEntity("first"), makeEntity("second")],
                    total: 2,
                  },
            );
          return Response.json({ directorySync: false, git: null });
        },
      });
      const history = createMemoryHistory({
        initialEntries: ["/studio/entities/post/first"],
      });
      const router = createStudioRouter("/studio", App, history);
      const client = createStudioQueryClient();
      await act(async () =>
        root.render(
          <QueryClientProvider client={client}>
            <StudioApiProvider api={api}>
              <RouterProvider router={router} />
            </StudioApiProvider>
          </QueryClientProvider>,
        ),
      );
      await waitFor(() => document.querySelector("input")?.value === "first");
      await act(async () => {
        document
          .querySelector("form[data-studio-editor]")
          ?.dispatchEvent(
            new Event("submit", { bubbles: true, cancelable: true }),
          );
      });
      await waitFor(() => saves === 1);
      await act(async () => history.push("/studio/entities/post/second"));
      await waitFor(() => document.querySelector("input")?.value === "second");
      await act(async () =>
        pending.resolve(
          Response.json(
            status === 200
              ? { entityId: "first", jobId: "saved-first" }
              : {
                  error: "Invalid first record",
                  issues: [
                    { path: ["title"], message: "First title rejected" },
                  ],
                },
            { status },
          ),
        ),
      );
      await untilIdle(() => client.isMutating() + client.isFetching() > 0);
      expect(history.location.pathname).toBe("/studio/entities/post/second");
      expect(document.querySelector("input")?.value).toBe("second");
      expect(document.querySelector('[data-studio-status="error"]')).toBeNull();
      client.clear();
    },
  );

  it("retains a failed image for explicit retry without replacing the previous reference", async () => {
    let uploads = 0;
    const changes: unknown[] = [];
    const api = new StudioApi({
      basePath: "/studio",
      fetch: async (_url, init): Promise<Response> => {
        // The field also reads the current image's details; only uploads count.
        if (init?.method !== "POST")
          return Response.json({
            id: "old-image",
            title: "Old",
            alt: "Old",
            altSource: "owner",
            contentHash: "v1",
          });
        uploads += 1;
        return uploads === 1
          ? Response.json({ error: "Connection interrupted" }, { status: 503 })
          : Response.json({ entityId: "new-image" });
      },
    });
    const client = createStudioQueryClient();
    await act(async () =>
      root.render(
        <QueryClientProvider client={client}>
          <StudioApiProvider api={api}>
            <Field
              descriptor={{ name: "cover", label: "Cover", widget: "image" }}
              value="old-image"
              onChange={(value) => changes.push(value)}
            />
          </StudioApiProvider>
        </QueryClientProvider>,
      ),
    );
    const input =
      document.querySelector<HTMLInputElement>('input[type="file"]');
    if (!input) throw new Error("Missing upload input");
    Object.defineProperty(input, "files", {
      value: [new File(["image"], "cover.png", { type: "image/png" })],
    });
    await act(async () => {
      input.dispatchEvent(new Event("change", { bubbles: true }));
    });
    await waitFor(() =>
      document.body.textContent.includes("Connection interrupted"),
    );
    expect(changes).toEqual([]);
    // The previous image is still the one chosen: its details, and Remove.
    expect(document.body.textContent).toContain("Old");
    expect(document.body.textContent).toContain("Remove");
    expect(document.body.textContent).toContain("cover.png");
    const retry = [...document.querySelectorAll("button")].find(
      (button) => button.textContent === "Retry upload",
    );
    await act(async () => {
      retry?.click();
      retry?.click();
    });
    await waitFor(() => changes.length === 1);
    expect(changes).toEqual(["new-image"]);
    expect(uploads).toBe(2);
    expect(document.body.textContent).toContain(
      "It stays once the entry is saved",
    );
    client.clear();
  });

  it("does not apply a late image upload after switching records", async () => {
    const pending = { resolve: (_response: Response): void => {} };
    const changes: unknown[] = [];
    const api = new StudioApi({
      basePath: "/studio",
      // Only the upload waits; a record's own image is a request too.
      fetch: async (input): Promise<Response> =>
        String(input).endsWith("/upload")
          ? new Promise<Response>((resolve) => {
              pending.resolve = resolve;
            })
          : Response.json({}, { status: 404 }),
    });
    const client = createStudioQueryClient();
    const render = (record: string): void =>
      root.render(
        <QueryClientProvider client={client}>
          <StudioApiProvider api={api}>
            <Field
              key={record}
              descriptor={{ name: "cover", label: "Cover", widget: "image" }}
              value={record}
              onChange={(value) => changes.push(value)}
            />
          </StudioApiProvider>
        </QueryClientProvider>,
      );
    await act(async () => render("first"));
    const input =
      document.querySelector<HTMLInputElement>('input[type="file"]');
    if (!input) throw new Error("Missing upload input");
    Object.defineProperty(input, "files", {
      value: [new File(["image"], "cover.png", { type: "image/png" })],
    });
    await act(async () => {
      input.dispatchEvent(new Event("change", { bubbles: true }));
    });
    await waitFor(() =>
      document.body.textContent.includes("Uploading cover.png"),
    );
    await act(async () => render("second"));
    await act(async () =>
      pending.resolve(Response.json({ entityId: "late-image" })),
    );
    await untilIdle(() => client.isFetching() > 0);
    expect(changes).toEqual([]);
    // The second record keeps its own image: the late upload is not shown
    // as its own.
    expect(document.body.textContent).not.toContain("Uploaded cover.png");
    expect(document.body.textContent).toContain("Remove");
    client.clear();
  });
  it("restores collection position across page navigation, editor return, and Back", async () => {
    const entity = {
      id: "post-26",
      entityType: "post",
      frontmatter: { title: "Page record" },
      body: "",
      contentHash: "hash",
      created: "2026-09-11T00:00:00Z",
      updated: "2026-09-11T00:00:00Z",
    };
    const api = new StudioApi({
      basePath: "/studio",
      fetch: async (input): Promise<Response> => {
        const url = new URL(String(input), "http://brain.test");
        requests.push(String(input));
        if (url.pathname.endsWith("/types"))
          return Response.json({
            types: [
              {
                entityType: "post",
                label: "Posts",
                singularLabel: "Post",
                isSingleton: false,
                hasBody: false,
                count: 76,
                hierarchy: studioTypeHierarchy("post"),
                capabilities: {
                  canRead: true,
                  canCreate: false,
                  canUpdate: true,
                  canDelete: false,
                  canAssist: false,
                  canPublish: false,
                  canExtract: false,
                },
              },
            ],
            workspaces: [],
          });
        if (url.pathname.endsWith("/schema"))
          return Response.json({
            entityType: "post",
            format: "frontmatter",
            isSingleton: false,
            hasBody: false,
            fields: [],
          });
        if (
          url.pathname.endsWith("/entities") ||
          url.pathname.endsWith("/hierarchy")
        )
          return Response.json(
            url.searchParams.has("id")
              ? { entity }
              : { entities: [entity], total: 76 },
          );
        return Response.json({ directorySync: false, git: null });
      },
    });
    const filters = "q=Page&visibility=public&sort=created-asc";
    const history = createMemoryHistory({
      initialEntries: [`/studio/entities/post?offset=25&${filters}`],
    });
    const router = createStudioRouter("/studio", App, history);
    const queryClient = createStudioQueryClient();
    await act(async () =>
      root.render(
        createElement(
          QueryClientProvider,
          { client: queryClient },
          createElement(
            StudioApiProvider,
            { api },
            createElement(RouterProvider, { router }),
          ),
        ),
      ),
    );
    await waitFor(
      () => document.querySelector("[data-studio-record]") !== null,
    );
    expect(requests).toContain(
      `/studio/api/hierarchy?type=post&offset=25&limit=25&${filters}`,
    );
    expect(document.body.textContent).toContain("26–26 of 76");
    // A row is a link to its entry, so it opens in a new tab or copies like
    // any other; a plain click still opens it in place.
    const row = document.querySelector<HTMLAnchorElement>(
      "a[data-studio-record]",
    );
    expect(row?.getAttribute("href")).toMatch(/^\/studio\/entities\/post\/./);
    await act(async () => row?.click());
    await waitFor(
      () =>
        document.querySelector(
          '[data-studio-page-head] [aria-label^="Back to"]',
        ) !== null,
    );
    expect(history.location.search).toBe(`?offset=25&${filters}`);
    const form = document.querySelector<HTMLFormElement>(
      "[data-studio-editor]",
    );
    if (!form) throw new Error("Editor did not open");
    await act(async () =>
      document
        .querySelector<HTMLButtonElement>(".studio-skip-content")
        ?.click(),
    );
    const main = form.closest("main");
    expect(form.getAttribute("aria-label")).toBe("Document editor");
    expect(main).not.toBeNull();
    expect(document.activeElement).toBe(main);
    expect(form.hasAttribute("role")).toBe(false);
    let submissions = 0;
    form.requestSubmit = (): void => {
      submissions += 1;
    };
    await act(async () =>
      form.dispatchEvent(
        new window.KeyboardEvent("keydown", {
          key: "s",
          ctrlKey: true,
          bubbles: true,
          cancelable: true,
        }),
      ),
    );
    expect(submissions).toBe(1);
    await act(async () =>
      form.dispatchEvent(
        new window.KeyboardEvent("keydown", {
          key: "s",
          metaKey: true,
          bubbles: true,
          cancelable: true,
        }),
      ),
    );
    expect(submissions).toBe(2);
    await act(async () =>
      form.dispatchEvent(
        new window.KeyboardEvent("keydown", { key: "s", bubbles: true }),
      ),
    );
    expect(submissions).toBe(2);
    await act(async () =>
      document
        .querySelector<HTMLButtonElement>(
          '[data-studio-page-head] [aria-label^="Back to"]',
        )
        ?.click(),
    );
    await waitFor(
      () => document.querySelector("[data-studio-record]") !== null,
    );
    expect(history.location.search).toBe(`?offset=25&${filters}`);
    const next = [...document.querySelectorAll("button")].find(
      (button) => button.textContent === "Next",
    );
    await act(async () => next?.click());
    await waitFor(() => history.location.search === `?offset=50&${filters}`);
    await act(async () => history.back());
    await waitFor(() => document.body.textContent.includes("26–26 of 76"));
    expect(history.location.search).toBe(`?offset=25&${filters}`);
    const visibility = document.querySelector<HTMLSelectElement>(
      ".studio-collection-controls select",
    );
    if (!visibility) throw new Error("Missing visibility control");
    await act(async () => {
      visibility.value = "restricted";
      visibility.dispatchEvent(new Event("change", { bubbles: true }));
    });
    await waitFor(
      () =>
        history.location.search ===
        "?q=Page&visibility=restricted&sort=created-asc",
    );
    expect(requests).toContain(
      "/studio/api/hierarchy?type=post&offset=0&limit=25&q=Page&visibility=restricted&sort=created-asc",
    );
    await act(async () => history.back());
    await waitFor(() => document.body.textContent.includes("26–26 of 76"));
    expect(history.location.search).toBe(`?offset=25&${filters}`);
    queryClient.clear();
  });

  it("requests navigation through the provided Studio client", async () => {
    const api = new StudioApi({ basePath: "/studio", fetch: recordingFetch });
    const router = createStudioRouter(
      "/studio",
      App,
      createMemoryHistory({ initialEntries: ["/studio"] }),
    );
    const queryClient = createStudioQueryClient();

    await act(async () => {
      root.render(
        createElement(
          QueryClientProvider,
          { client: queryClient },
          createElement(
            StudioApiProvider,
            { api },
            createElement(RouterProvider, { router }),
          ),
        ),
      );
    });
    // App asks for the "post" collection only because the types the provided
    // client answered with named it, so this follow-up shows the round trip.
    await waitFor(() =>
      requests.includes("/studio/api/hierarchy?type=post&offset=0&limit=25"),
    );

    expect(requests[0]).toBe("/studio/api/types");
  });
});
