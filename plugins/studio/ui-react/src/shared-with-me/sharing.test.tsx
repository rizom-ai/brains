/** @jsxImportSource react */
import { installDomGlobals, type RestoreGlobals } from "@brains/test-utils";
import { afterEach, beforeEach, expect, it } from "bun:test";
import { Window } from "happy-dom";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { StudioApi } from "../api";
import { StudioApiProvider } from "../studio-api-context";
import { OtherBrains } from "../other-brains";
import { RecordSharing } from "../record-sharing";
import { SharedRecords } from "./shared-records";
import { PublishedShelf } from "./published-shelf";
import { RecordReader } from "./record-reader";
import { StudioImageDetails } from "../studio-image-details";
import { WorkspaceRecordShare } from "../workspace-record-share";
import { QueryClientProvider } from "@tanstack/react-query";
import { createStudioQueryClient } from "../query-client";
import { untilShown } from "../../../test/fixtures/settled";

let windowInstance: Window;
let root: Root;
let restoreGlobals: RestoreGlobals;
beforeEach(() => {
  windowInstance = new Window({ url: "http://brain.test/studio" });
  restoreGlobals = installDomGlobals(windowInstance, {
    NodeFilter: windowInstance.NodeFilter,
    HTMLInputElement: windowInstance.HTMLInputElement,
    HTMLTextAreaElement: windowInstance.HTMLTextAreaElement,
    HTMLFormElement: windowInstance.HTMLFormElement,
    FormData: windowInstance.FormData,
    Event: windowInstance.Event,
    CustomEvent: windowInstance.CustomEvent,
    KeyboardEvent: windowInstance.KeyboardEvent,
    MutationObserver: windowInstance.MutationObserver,
    ResizeObserver: windowInstance.ResizeObserver,
    getComputedStyle: windowInstance.getComputedStyle.bind(windowInstance),
    requestAnimationFrame:
      windowInstance.requestAnimationFrame.bind(windowInstance),
    cancelAnimationFrame:
      windowInstance.cancelAnimationFrame.bind(windowInstance),
  });
  const host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
});
afterEach(async () => {
  await act(async () => root.unmount());
  // Radix dispatches its focus-restoration event on the next task.
  await Bun.sleep(1);
  windowInstance.close();
  restoreGlobals();
});
/** Types into an input the way a person does, so React sees the change. */
async function type(
  input: HTMLInputElement | HTMLTextAreaElement,
  value: string,
): Promise<void> {
  await act(async () => {
    Object.getOwnPropertyDescriptor(
      input instanceof HTMLTextAreaElement
        ? windowInstance.HTMLTextAreaElement.prototype
        : windowInstance.HTMLInputElement.prototype,
      "value",
    )?.set?.call(input, value);
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
}
function buttonNamed(label: string): HTMLButtonElement {
  const button = [
    ...document.querySelectorAll<HTMLButtonElement>("button"),
  ].find((node) => node.textContent === label);
  if (!button) throw Error(`Missing ${label} button`);
  return button;
}

it("says whose content an entry came from, and asks before letting it out", async () => {
  const sent: unknown[] = [];
  let cleared = 0;
  const api = new StudioApi({
    basePath: "/tools/studio",
    fetch: async (input, init): Promise<Response> => {
      sent.push([String(input), JSON.parse(String(init?.body))]);
      return Response.json({ cleared: true });
    },
  });
  const show = (canClear: boolean, dirty = false): Promise<void> =>
    act(async () =>
      root.render(
        <StudioApiProvider api={api}>
          <OtherBrains
            entity={{
              id: "id",
              entityType: "note",
              contentHash: "hash",
              fromBrains: ["atlas.example"],
              ...(canClear && { canClearFromBrains: true }),
            }}
            dirty={dirty}
            onCleared={() => (cleared += 1)}
          />
        </StudioApiProvider>,
      ),
    );

  await show(false);
  expect(document.body.textContent).toContain("atlas.example");
  expect(document.querySelector("button")).toBeNull();
  await show(true, true);
  expect(buttonNamed("Allow sharing").disabled).toBe(true);

  await show(true);
  await act(async () => buttonNamed("Allow sharing").click());
  expect(sent).toEqual([]);
  const confirm = document.querySelector<HTMLButtonElement>(
    '[role="dialog"] button:last-of-type, [role="alertdialog"] button:last-of-type',
  );
  await act(async () => confirm?.click());
  expect(sent).toEqual([
    [
      "/tools/studio/api/clear-from-brains",
      {
        entityType: "note",
        id: "id",
        contentHash: "hash",
        fromBrains: ["atlas.example"],
      },
    ],
  ]);
  expect(cleared).toBe(1);
});

it("confirms a named reader and reuses the operation ID after a lost reply", async () => {
  const attempts: string[] = [];
  const api = new StudioApi({
    basePath: "/tools/studio",
    fetch: async (_input, init): Promise<Response> => {
      attempts.push(String(init?.body));
      const confirmation = "k".repeat(64);
      if (attempts.length === 1)
        return Response.json({
          confirmation,
          label: "Note",
          file: false,
          title: "Title confirmed by the server",
          visibility: "restricted",
          readers: [],
          candidates: [{ personId: "aid", name: "Alice", role: "public" }],
          groups: [],
          groupReaders: [],
        });
      if (attempts.length === 2) throw new Error("Connection lost");
      return Response.json({
        confirmation,
        label: "Note",
        file: false,
        additional: true,
        candidates: [],
        changedGrantId: "new",
        readers: [{ grantId: "new", name: "Alice", role: "public" }],
        groups: [],
        groupReaders: [],
      });
    },
  });
  const entity = {
    id: "id",
    entityType: "note",
    body: "Draft",
    contentHash: "hash",
    created: "",
    updated: "",
    frontmatter: { visibility: "restricted" },
  };
  await act(async () =>
    root.render(
      <StudioApiProvider api={api}>
        <RecordSharing
          entity={entity}
          dirty={false}
          onChange={() => undefined}
          onWritten={() => undefined}
        />
      </StudioApiProvider>,
    ),
  );
  await act(async () => buttonNamed("Share").click());
  expect(document.body.textContent).toContain(
    "Share “Title confirmed by the server”",
  );
  const picker = document.querySelector<HTMLSelectElement>(
    'select[aria-label="Reader"]',
  );
  if (!picker) throw new Error("Missing account picker");
  await act(async () => {
    picker.value = "person:aid";
    picker.dispatchEvent(new Event("change", { bubbles: true }));
  });
  await act(async () => buttonNamed("Share · Can read").click());
  await act(async () => buttonNamed("Try again").click());
  expect(attempts).toHaveLength(3);
  expect(attempts[1]).toContain('"personId":"aid"');
  expect(attempts[1]).toContain('"entityType":"note"');
  expect(attempts[1]).toContain('"operationId"');
  expect(attempts[2]).toBe(attempts[1]);
  expect(document.body.textContent).toContain(
    "Already shared. No new notice was sent.",
  );
  expect(
    document.querySelector('[role="status"] a')?.getAttribute("href"),
  ).toBe("/tools/studio/workspaces/studio%3Ashared");
  expect(
    document.querySelector('[aria-label="Remove access for Alice"]'),
  ).not.toBeNull();
});

it("shares with a group, naming who is in it now and who joins later", async () => {
  const sent: string[] = [];
  const base = {
    confirmation: "k".repeat(64),
    label: "Note",
    file: false,
    title: "Budget",
    visibility: "restricted",
    candidates: [],
    readers: [],
  };
  const board = { name: "Board", members: ["Anna", "Ben"] };
  const entity = {
    id: "id",
    entityType: "note",
    body: "Draft",
    contentHash: "hash",
    created: "",
    updated: "",
    frontmatter: { visibility: "restricted" },
  };
  const api = new StudioApi({
    basePath: "/tools/studio",
    fetch: async (_input, init): Promise<Response> => {
      sent.push(String(init?.body));
      if (sent.length === 1)
        return Response.json({
          ...base,
          contentHash: "hash",
          additional: false,
          groups: [{ groupId: "gid", ...board }],
          groupReaders: [],
        });
      if (sent.length === 2)
        return Response.json({
          ...base,
          // The record names its groups: sharing with one is a new version.
          contentHash: "hash-2",
          additional: true,
          changedGrantId: "gg",
          notified: true,
          groups: [],
          groupReaders: [{ grantId: "gg", ...board }],
        });
      return Response.json({
        ...base,
        contentHash: "hash-3",
        additional: false,
        groups: [{ groupId: "gid", ...board }],
        groupReaders: [],
      });
    },
  });
  let written = 0;
  await act(async () =>
    root.render(
      <StudioApiProvider api={api}>
        <RecordSharing
          entity={entity}
          dirty={false}
          onChange={() => undefined}
          onWritten={() => {
            written += 1;
          }}
        />
      </StudioApiProvider>,
    ),
  );
  await act(async () => buttonNamed("Share").click());
  const picker = document.querySelector<HTMLSelectElement>(
    'select[aria-label="Reader"]',
  );
  if (!picker) throw new Error("Missing reader picker");
  expect(picker.textContent).toContain("Board · 2 members");
  await act(async () => {
    picker.value = "group:gid";
    picker.dispatchEvent(new Event("change", { bubbles: true }));
  });
  expect(document.body.textContent).toContain(
    "In Board now: Anna, Ben. Anyone added to Board later can read this too.",
  );
  await act(async () => buttonNamed("Share · Can read").click());
  expect(sent[1]).toContain('"action":"grant-group"');
  expect(sent[1]).toContain('"groupId":"gid"');
  expect(document.body.textContent).toContain(
    "Shared with Board. Members with a verified channel were sent a private notice.",
  );
  expect(document.body.textContent).toContain("Group · Can read · Anna, Ben");
  const remove = document.querySelector<HTMLButtonElement>(
    '[aria-label="Remove access for Board"]',
  );
  if (!remove) throw new Error("Missing group removal");
  await act(async () => remove.click());
  expect(sent[2]).toContain('"grantId":"gg"');
  expect(sent[2]).toContain('"contentHash":"hash-2"');
  expect(document.body.textContent).toContain(
    "Board no longer reads this. Individual access and access by role are unchanged.",
  );
  // What opened the panel reads the new version once the panel is closed.
  expect(written).toBe(0);
  await act(async () => {
    document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
  });
  expect(document.querySelector('[role="dialog"]')).toBeNull();
  expect(written).toBe(1);
});

it("reads just the requested shared note formatted but inert, and drops it when the session changes", async () => {
  document.body.setAttribute("data-studio-root", "");
  document.body.setAttribute("data-studio-principal-id", "alice");
  const summary = {
    grantId: "erg_1",
    entityType: "note",
    label: "Note",
    format: "text",
    title: "Forecast",
    updated: "2026-01-01T00:00:00Z",
  };
  let userId = "alice";
  const paths: string[] = [];
  const api = new StudioApi({
    basePath: "/tools/studio",
    fetch: async (input): Promise<Response> => {
      const path = String(input);
      paths.push(path);
      return Response.json(
        path.includes("?grant=")
          ? {
              userId,
              record: {
                ...summary,
                body: "## Totals\n\nRain **up** <img src='/secret'> [[Private]] ![Chart](/x.png)",
              },
            }
          : { userId, records: [summary] },
      );
    },
  });
  await act(async () =>
    root.render(
      <StudioApiProvider api={api}>
        <SharedRecords />
      </StudioApiProvider>,
    ),
  );
  expect(document.querySelector("#shared-with-me")?.textContent).toContain(
    "Forecast",
  );
  await act(async () => buttonNamed("Read").click());
  expect(paths).toEqual([
    "/tools/studio/api/shared-records",
    "/tools/studio/api/shared-records?grant=erg_1",
  ]);
  expect(
    document.querySelector("#shared-with-me article h2")?.textContent,
  ).toBe("Totals");
  expect(
    document.querySelector("#shared-with-me article")?.textContent,
  ).toContain("Chart");
  expect(
    document.querySelector("#shared-with-me article :is(img,a,input,textarea)"),
  ).toBeNull();
  userId = "bob";
  await act(async () => {
    document.dispatchEvent(new Event("visibilitychange"));
  });
  expect(document.querySelector("#shared-with-me")?.textContent).not.toContain(
    "Totals",
  );
  expect(document.querySelector("#shared-with-me article")).toBeNull();
});

it("submits a private search explicitly and revalidates hits without replaying the query", async () => {
  document.body.setAttribute("data-studio-root", "");
  document.body.setAttribute("data-studio-principal-id", "alice");
  const summary = {
    grantId: "forecast",
    entityType: "note",
    label: "Note",
    format: "text",
    title: "Planning",
    updated: "2026-01-01T00:00:00Z",
  };
  let revoked = false;
  let expired = false;
  const searches: string[] = [];
  const api = new StudioApi({
    basePath: "/mount",
    fetch: async (input, init): Promise<Response> => {
      expect(String(input)).not.toContain("outlook");
      if (expired) return Response.json({ error: "Sign in" }, { status: 401 });
      if (String(input) === "/mount/api/shared-search") {
        expect(init?.method).toBe("POST");
        expect(init?.cache).toBe("no-store");
        searches.push(String(init?.body));
        return Response.json({
          userId: "alice",
          records: [
            { ...summary, snippet: "Quarterly forecast <img src='/secret'>" },
          ],
        });
      }
      return Response.json({
        userId: "alice",
        records: revoked ? [] : [summary],
      });
    },
  });
  await act(async () =>
    root.render(
      <StudioApiProvider api={api}>
        <SharedRecords />
      </StudioApiProvider>,
    ),
  );
  const input = document.querySelector<HTMLInputElement>(
    'input[aria-label="Search shared items"]',
  );
  const mode = document.querySelector<HTMLSelectElement>(
    'select[aria-label="Search by"]',
  );
  if (!input || !mode) throw Error("Missing search controls");
  await type(input, "outlook");
  await act(async () => {
    mode.value = "semantic";
    mode.dispatchEvent(new Event("change", { bubbles: true }));
  });
  expect(searches).toHaveLength(0);
  await act(async () => buttonNamed("Search").click());
  expect(searches).toEqual([
    JSON.stringify({ query: "outlook", mode: "semantic" }),
  ]);
  expect(document.body.textContent).toContain("Quarterly forecast");
  expect(document.querySelector("#shared-with-me img")).toBeNull();
  expect(window.location.search).toBe("");
  expect(window.localStorage.length).toBe(0);
  revoked = true;
  await act(async () => {
    document.dispatchEvent(new Event("visibilitychange"));
  });
  expect(document.body.textContent).not.toContain("Quarterly forecast");
  expect(document.body.textContent).toContain("No matching shared items");
  expect(searches).toHaveLength(1);
  await act(async () => buttonNamed("Clear search").click());
  expect(document.body.textContent).toContain("Nothing has been shared");
  expect(input.value).toBe("");
  await type(input, "private search");
  expired = true;
  await act(async () => buttonNamed("Search").click());
  expect(document.body.textContent).toContain("Your session has changed");
  expect(document.body.textContent).not.toContain("private search");
  expect(input.value).toBe("");
});

it("keeps private chat out of the general client, asks only on submit and clears revoked history", async () => {
  document.body.setAttribute("data-studio-root", "");
  document.body.setAttribute("data-studio-principal-id", "alice");
  const record = {
    grantId: "forecast",
    entityType: "note",
    label: "Note",
    format: "text",
    title: "Planning",
    updated: "2026-01-01T00:00:00Z",
  };
  const turns = [
    {
      id: "one",
      question: "What changed?",
      text: "Restricted reply <img src='/bad'>",
      format: "summary",
      titles: ["Planning"],
    },
  ];
  const bodies: string[] = [];
  let revoked = false;
  let owner = "alice";
  const api = new StudioApi({
    basePath: "/mounted",
    fetch: async (input, init): Promise<Response> => {
      if (String(input) === "/mounted/api/shared-records")
        return Response.json({
          userId: owner,
          canChat: true,
          records: [record],
        });
      expect(String(input)).toBe("/mounted/api/shared-chat");
      expect(init?.method).toBe("POST");
      expect(init?.cache).toBe("no-store");
      bodies.push(String(init?.body));
      return Response.json({
        userId: owner,
        revision:
          bodies.length === 1 ? "start" : revoked ? "revoked" : "answered",
        records: revoked ? [] : [record],
        turns: bodies.length === 1 || revoked ? [] : turns,
      });
    },
  });
  await act(async () =>
    root.render(
      <StudioApiProvider api={api}>
        <SharedRecords />
      </StudioApiProvider>,
    ),
  );
  expect(bodies).toHaveLength(0);
  await act(async () => buttonNamed("Private chat").click());
  const draft = document.querySelector<HTMLTextAreaElement>(
    'textarea[aria-label="Private question"]',
  );
  const checkbox = document.querySelector<HTMLInputElement>(
    '#shared-with-me input[type="checkbox"]',
  );
  const format = document.querySelector<HTMLSelectElement>(
    'select[aria-label="Reply as"]',
  );
  if (!draft || !checkbox || !format) throw Error("Missing private controls");
  await type(draft, "What changed?");
  expect(buttonNamed("Ask privately").disabled).toBe(true);
  await act(async () => {
    checkbox.click();
    format.value = "summary";
    format.dispatchEvent(new Event("change", { bubbles: true }));
  });
  expect(bodies).toEqual([JSON.stringify({ action: "history" })]);
  await act(async () => buttonNamed("Ask privately").click());
  expect(JSON.parse(bodies[1] ?? "null")).toEqual({
    action: "ask",
    revision: "start",
    question: "What changed?",
    sources: ["forecast"],
    format: "summary",
  });
  expect(checkbox.checked).toBe(false);
  expect(draft.value).toBe("");
  expect(document.body.textContent).toContain("Restricted reply");
  expect(document.querySelector("#shared-with-me img")).toBeNull();
  expect(document.body.textContent).toContain("Download summary");
  await type(draft, "Again");
  expect(buttonNamed("Ask privately").disabled).toBe(false);
  revoked = true;
  await act(async () => {
    document.dispatchEvent(new Event("visibilitychange"));
  });
  expect(document.body.textContent).not.toMatch(
    /Planning|Restricted reply|What changed|Download summary/,
  );
  expect(bodies.at(-1)).toBe(JSON.stringify({ action: "history" }));
  expect(window.localStorage.length).toBe(0);
  expect(window.location.search).toBe("");
  revoked = false;
  owner = "bob";
  await act(async () => {
    document.dispatchEvent(new Event("visibilitychange"));
  });
  expect(document.body.textContent).not.toContain("Restricted reply");
  expect(document.body.textContent).toContain("Your session has changed");
});

it("keeps the conversation and the question through a failed answer or poll, and clears it when access ends", async () => {
  document.body.setAttribute("data-studio-root", "");
  document.body.setAttribute("data-studio-principal-id", "alice");
  const record = {
    grantId: "forecast",
    entityType: "note",
    label: "Note",
    format: "text",
    title: "Planning",
    updated: "2026-01-01T00:00:00Z",
  };
  const answered = {
    userId: "alice",
    revision: "answered",
    records: [record],
    turns: [
      {
        id: "one",
        question: "What changed?",
        text: "The forecast moved",
        format: "answer",
        titles: ["Planning"],
      },
    ],
  };
  let next: () => Promise<Response> = async () =>
    Response.json({
      userId: "alice",
      revision: "start",
      records: [record],
      turns: [],
    });
  const api = new StudioApi({
    basePath: "/mounted",
    fetch: async (input): Promise<Response> => {
      if (String(input) === "/mounted/api/shared-records")
        return Response.json({
          userId: "alice",
          canChat: true,
          records: [record],
        });
      return next();
    },
  });
  await act(async () =>
    root.render(
      <StudioApiProvider api={api}>
        <SharedRecords />
      </StudioApiProvider>,
    ),
  );
  await act(async () => buttonNamed("Private chat").click());
  const draft = document.querySelector<HTMLTextAreaElement>(
    'textarea[aria-label="Private question"]',
  );
  const checkbox = document.querySelector<HTMLInputElement>(
    '#shared-with-me input[type="checkbox"]',
  );
  if (!draft || !checkbox) throw Error("Missing private controls");
  await type(draft, "What changed?");
  await act(async () => checkbox.click());
  next = async (): Promise<Response> =>
    Response.json(
      { error: "Private chat is unavailable. Try again." },
      { status: 503 },
    );
  await act(async () => buttonNamed("Ask privately").click());
  expect(document.body.textContent).toContain(
    "Private chat is unavailable. Try again.",
  );
  expect(draft.value).toBe("What changed?");
  expect(checkbox.checked).toBe(true);
  next = async (): Promise<Response> => {
    throw new TypeError("Failed to fetch");
  };
  await act(async () => {
    document.dispatchEvent(new Event("visibilitychange"));
  });
  expect(document.body.textContent).toContain("Planning");
  expect(draft.value).toBe("What changed?");
  // A poll that fails while an answer is pending must not cancel it.
  let finish: (response: Response) => void = () => {};
  next = (): Promise<Response> =>
    new Promise<Response>((resolve) => {
      finish = resolve;
    });
  await act(async () => buttonNamed("Ask privately").click());
  const pending = finish;
  next = async (): Promise<Response> => {
    throw new TypeError("Failed to fetch");
  };
  await act(async () => {
    document.dispatchEvent(new Event("visibilitychange"));
  });
  await act(async () => pending(Response.json(answered)));
  expect(document.body.textContent).toContain("The forecast moved");
  expect(document.body.textContent).not.toContain("unavailable");
  next = async (): Promise<Response> =>
    Response.json({ error: "Forbidden" }, { status: 403 });
  await act(async () => {
    document.dispatchEvent(new Event("visibilitychange"));
  });
  expect(document.body.textContent).not.toMatch(/Planning|forecast moved/);
  expect(document.body.textContent).toContain(
    "Private chat or your access changed. Reopen the chat to continue.",
  );
});

it("reads shared EPUB sections as text and removes the open section after revocation", async () => {
  document.body.setAttribute("data-studio-root", "");
  document.body.setAttribute("data-studio-principal-id", "alice");
  const summary = {
    grantId: "book",
    entityType: "document",
    label: "Document",
    format: "epub",
    title: "Harbor",
    updated: "2026-01-01T00:00:00Z",
  };
  let revoked = false;
  const paths: string[] = [];
  const api = new StudioApi({
    basePath: "/tools/studio",
    fetch: async (input): Promise<Response> => {
      const path = String(input);
      paths.push(path);
      if (revoked)
        return Response.json({ error: "Record not found" }, { status: 404 });
      const section = Number(
        new URL(path, "http://brain.test").searchParams.get("section"),
      );
      const book = {
        contents: [{ title: "First crossing", depth: 0 }],
        sectionCount: 2,
        ...(section && {
          section,
          text: `Chapter ${section} <img src='/secret'>`,
        }),
      };
      return Response.json({
        userId: "alice",
        ...(path.includes("?grant=")
          ? { record: { ...summary, book } }
          : { records: [summary] }),
      });
    },
  });
  await act(async () =>
    root.render(
      <StudioApiProvider api={api}>
        <SharedRecords />
      </StudioApiProvider>,
    ),
  );
  await act(async () => buttonNamed("Read").click());
  expect(document.body.textContent).toContain("First crossing");
  expect(document.querySelector("article a")?.getAttribute("href")).toBe(
    "/tools/studio/api/shared-file?grant=book&download=1",
  );
  await act(async () => buttonNamed("Read first section").click());
  expect(buttonNamed("Previous").disabled).toBe(true);
  await act(async () => buttonNamed("Next").click());
  expect(paths.at(-1)).toBe(
    "/tools/studio/api/shared-records?grant=book&section=2",
  );
  expect(document.body.textContent).toContain("Chapter 2");
  expect(document.querySelector("article img")).toBeNull();
  expect(buttonNamed("Next").disabled).toBe(true);
  revoked = true;
  await act(async () => {
    document.dispatchEvent(new Event("visibilitychange"));
  });
  expect(document.body.textContent).toContain("no longer available");
  expect(document.querySelector("article")).toBeNull();
});

it("lists a published shelf and reads a record or its file through the published routes", async () => {
  const essay = {
    entityType: "note",
    id: "essay",
    label: "Note",
    format: "text",
    title: "Essay",
    updated: "2026-01-02T00:00:00Z",
  };
  const report = {
    ...essay,
    entityType: "document",
    id: "report",
    label: "Document",
    format: "pdf",
    title: "Report",
  };
  const paths: string[] = [];
  const api = new StudioApi({
    basePath: "/tools/studio",
    fetch: async (input): Promise<Response> => {
      const path = String(input);
      paths.push(path);
      if (path.includes("type=note&id=essay"))
        return Response.json({
          record: {
            ...essay,
            facts: [{ label: "Status", value: "Doing" }],
            body: "## Part one\n\nWords.",
          },
        });
      if (path.includes("type=document&id=report"))
        return Response.json({ record: report });
      return Response.json({
        records: path.includes("type=note") ? [essay] : [report],
        ...(path.includes("type=note") && { total: 240 }),
      });
    },
  });
  await act(async () =>
    root.render(
      <StudioApiProvider api={api}>
        <PublishedShelf entityType="note" label="Notes" />
      </StudioApiProvider>,
    ),
  );
  expect(document.querySelector("h2")?.textContent).toBe("Notes");
  expect(document.body.textContent).toContain("Essay");
  expect(document.body.textContent).toContain("Published");
  expect(document.body.textContent).toContain("newest 1 of 240");
  await act(async () => buttonNamed("Read").click());
  expect(document.querySelector("article h3")?.textContent).toBe("Essay");
  expect(document.querySelector("article h2")?.textContent).toBe("Part one");
  expect(document.querySelector("article dl dt")?.textContent).toBe("Status");
  expect(document.querySelector("article dl dd")?.textContent).toBe("Doing");
  await act(async () => buttonNamed("← All notes").click());
  expect(document.querySelector("article")).toBeNull();
  await act(async () =>
    root.render(
      <StudioApiProvider api={api}>
        <PublishedShelf entityType="document" label="Documents" />
      </StudioApiProvider>,
    ),
  );
  await act(async () => buttonNamed("Read").click());
  expect(document.querySelector("iframe")?.getAttribute("src")).toBe(
    "/tools/studio/api/published-file?type=document&id=report",
  );
  expect(document.querySelector("a[download]")?.getAttribute("href")).toBe(
    "/tools/studio/api/published-file?type=document&id=report&download=1",
  );
  expect(paths).toEqual([
    "/tools/studio/api/published-records?type=note",
    "/tools/studio/api/published-records?type=note&id=essay",
    "/tools/studio/api/published-records?type=note",
    "/tools/studio/api/published-records?type=document",
    "/tools/studio/api/published-records?type=document&id=report",
  ]);
});
it("shows an image as itself, named by its title, with a download beside it", async () => {
  await act(async () =>
    root.render(
      <RecordReader
        record={{
          entityType: "image",
          label: "Image",
          format: "image",
          title: "Cover",
          updated: "2026-12-01T00:00:00.000Z",
        }}
        access="Shared with you"
        filePath={(download) => `/file${download ? "?download=1" : ""}`}
        open={() => undefined}
      />,
    ),
  );
  const image = document.querySelector("article img");
  expect(image?.getAttribute("src")).toBe("/file");
  expect(image?.getAttribute("alt")).toBe("Cover");
  expect(
    document.querySelector('article a[href="/file?download=1"]')?.textContent,
  ).toBe("Download image");
});
it("offers Share on an image and asks before a save reaches its readers", async () => {
  const saves: string[] = [];
  const acknowledgement = "a".repeat(64);
  const api = new StudioApi({
    basePath: "/tools/studio",
    fetch: async (input, init): Promise<Response> => {
      if (init?.method === "PUT") {
        saves.push(String(init.body));
        return saves.length === 1
          ? Response.json(
              {
                error: "Additional readers can now see the title. Save anyway?",
                code: "sharing-audience",
                acknowledgement,
              },
              { status: 412 },
            )
          : Response.json({ entityId: "cover", skipped: false });
      }
      if (String(input).includes("image-details"))
        return Response.json({
          id: "cover",
          title: "Cover",
          alt: "A harbor",
          altSource: "owner",
          contentHash: "hash",
          visibility: "restricted",
          canShare: true,
          audience: acknowledgement,
          usedIn: [],
        });
      return new Response(null, { status: 404 });
    },
  });
  await act(async () =>
    root.render(
      <StudioApiProvider api={api}>
        <StudioImageDetails imageId="cover" />
      </StudioApiProvider>,
    ),
  );
  expect(buttonNamed("Share")).not.toBeNull();
  expect(document.body.textContent).toContain("Shared with additional readers");
  await act(async () => buttonNamed("Save image details").click());
  expect(saves[0]).toContain(`"audience":"${acknowledgement}"`);
  expect(document.body.textContent).toContain("Review access before saving");
  await act(async () => buttonNamed("Save anyway").click());
  expect(saves).toHaveLength(2);
  expect(saves[1]).toContain(`"audience":"${acknowledgement}"`);
  expect(document.body.textContent).toContain("Image details saved.");
});
it("saves an image's details over the version that was opened, though who may read it changed since", async () => {
  const bases: unknown[] = [];
  let cleared = false;
  const api = new StudioApi({
    basePath: "/tools/studio",
    fetch: async (input, init): Promise<Response> => {
      if (!String(input).includes("image-details")) {
        cleared ||= init?.method !== undefined && init.method !== "GET";
        return Response.json({});
      }
      if (init?.method === "PUT") {
        bases.push(JSON.parse(String(init.body)).baseVersion);
        return Response.json({ error: "Changed" }, { status: 409 });
      }
      // Somebody else gave it another title meanwhile.
      return Response.json({
        id: "cover",
        title: cleared ? "Theirs" : "Cover",
        alt: "A harbor",
        altSource: "owner",
        contentHash: "hash",
        version: cleared ? "theirs" : "opened",
        visibility: "restricted",
        usedIn: [],
        ...(cleared
          ? {}
          : { fromBrains: ["atlas.example"], canClearFromBrains: true }),
      });
    },
  });
  await act(async () =>
    root.render(
      <StudioApiProvider api={api}>
        <StudioImageDetails imageId="cover" />
      </StudioApiProvider>,
    ),
  );
  await act(async () => buttonNamed("Allow sharing").click());
  const confirm = [...document.querySelectorAll("button")]
    .filter(({ textContent }) => textContent === "Allow sharing")
    .at(-1);
  await act(async () => confirm?.click());
  await untilShown(
    () => !document.body.textContent.includes("atlas.example"),
    "the image as it is now",
  );
  await act(async () => buttonNamed("Save image details").click());

  expect(bases).toEqual(["opened"]);
});
it("offers Share on a workspace's open record and says when its readers see changes", async () => {
  const requested: string[] = [];
  const api = new StudioApi({
    basePath: "/tools/studio",
    fetch: async (input): Promise<Response> => {
      requested.push(String(input));
      return Response.json({
        entity: {
          id: "renew",
          entityType: "action-item",
          displayTitle: "Renew the contract",
          frontmatter: { visibility: "restricted" },
          body: "Compare the offers.",
          contentHash: "hash",
          created: "",
          updated: "",
          canShare: true,
          audience: "a".repeat(64),
        },
      });
    },
  });
  await act(async () =>
    root.render(
      <QueryClientProvider client={createStudioQueryClient()}>
        <StudioApiProvider api={api}>
          <WorkspaceRecordShare
            workspaceId="action-board:board"
            record={{ entityType: "action-item", id: "renew" }}
          />
        </StudioApiProvider>
      </QueryClientProvider>,
    ),
  );
  await untilShown(
    () => document.body.textContent.includes("Its readers see your changes."),
    "the record's sharing",
  );
  expect(requested[0]).toContain("entities?type=action-item&id=renew");
  expect(buttonNamed("Share")).not.toBeNull();
});
