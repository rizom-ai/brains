/** @jsxImportSource react */
import { installDomGlobals, type RestoreGlobals } from "@brains/test-utils";
import { afterEach, beforeEach, expect, it } from "bun:test";
import { Window } from "happy-dom";
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import type { AuthAccountSnapshot } from "@brains/contracts";
import { AccountApp } from "./account-view";
import { AccountClient } from "./account-api";
import { StudioApi } from "../api";
import { StudioApiProvider } from "../studio-api-context";
import { RecordSharing } from "../record-sharing";
import { SharedRecords } from "./shared-records";
import { listenForStudioInstall } from "../studio-install";

let windowInstance: Window;
let root: Root;
let requests: number;
let restoreGlobals: RestoreGlobals;
const snapshot: AuthAccountSnapshot = {
  displayName: "Mira",
  role: "trusted",
  passkeys: [],
  appPasswords: [],
  sessions: [],
  connectedChannels: [],
  pluginSettings: [
    {
      id: "mailbox",
      title: "Personal mailbox",
      configured: false,
      revision: null,
      fields: [
        {
          name: "password",
          label: "Password",
          control: "text",
          secret: true,
          required: true,
        },
      ],
    },
  ],
};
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
  requests = 0;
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
          title: "Title confirmed by the server",
          visibility: "restricted",
          readers: [],
          candidates: [{ personId: "aid", name: "Alice", role: "public" }],
        });
      if (attempts.length === 2) throw new Error("Connection lost");
      return Response.json({
        confirmation,
        additional: true,
        candidates: [],
        changedGrantId: "new",
        readers: [{ grantId: "new", name: "Alice", role: "public" }],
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
    picker.value = "aid";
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
  ).toBe("/tools/studio/workspaces/studio%3Aaccount?section=shared");
  expect(
    document.querySelector('[aria-label="Remove access for Alice"]'),
  ).not.toBeNull();
});

it("opens just the requested shared note as inert text and drops it when the session changes", async () => {
  document.body.setAttribute("data-studio-root", "");
  document.body.setAttribute("data-studio-principal-id", "alice");
  const summary = {
    grantId: "erg_1",
    kind: "note",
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
                body: "Totals <img src='/secret'> [[Private]]",
              },
            }
          : { userId, records: [summary] },
      );
    },
  });
  await act(async () =>
    root.render(
      <StudioApiProvider api={api}>
        <AccountApp
          bootstrap={{
            displayName: "Alice",
            role: "public",
            routePath: "/tools/studio/workspaces/studio%3Aaccount",
            studioPath: "/tools/studio",
            initialSection: "shared",
          }}
          initialAccount={{ ...snapshot, role: "public" }}
        />
      </StudioApiProvider>,
    ),
  );
  expect(document.querySelector("#account-shared")?.textContent).toContain(
    "Forecast",
  );
  await act(async () => buttonNamed("Read").click());
  expect(paths).toEqual([
    "/tools/studio/api/shared-records",
    "/tools/studio/api/shared-records?grant=erg_1",
  ]);
  expect(
    document.querySelector("#account-shared article")?.textContent,
  ).toContain("Totals");
  expect(
    document.querySelector("#account-shared article :is(img,a,input,textarea)"),
  ).toBeNull();
  userId = "bob";
  await act(async () => {
    document.dispatchEvent(new Event("visibilitychange"));
  });
  expect(document.querySelector("#account-shared")?.textContent).not.toContain(
    "Totals",
  );
  expect(document.querySelector("#account-shared article")).toBeNull();
});

it("submits a private search explicitly and revalidates hits without replaying the query", async () => {
  document.body.setAttribute("data-studio-root", "");
  document.body.setAttribute("data-studio-principal-id", "alice");
  const summary = {
    grantId: "forecast",
    kind: "note",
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
  expect(document.querySelector("#account-shared img")).toBeNull();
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
    kind: "note",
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
    '#account-shared input[type="checkbox"]',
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
  expect(document.querySelector("#account-shared img")).toBeNull();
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
    kind: "note",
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
    '#account-shared input[type="checkbox"]',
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
    kind: "epub",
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

it("starts Add passkey on its injected client without losing the method receiver", async () => {
  const client = new AccountClient({
    fetch: async (input, init): Promise<Response> => {
      requests += 1;
      expect(String(input)).toBe("/auth/account/passkeys/options");
      expect(init?.method).toBe("POST");
      expect(init?.credentials).toBe("same-origin");
      // Stop before the browser ceremony; never create a credential in this test.
      return Response.json(
        { error: "Registration unavailable in test" },
        { status: 503 },
      );
    },
  });
  await act(async () =>
    root.render(
      createElement(AccountApp, {
        bootstrap: {
          displayName: "Mira",
          role: "trusted",
          routePath: "/studio/workspaces/studio%3Aaccount",
          studioPath: "/studio",
        },
        initialAccount: snapshot,
        client,
      }),
    ),
  );
  const button = buttonNamed("Add a passkey");
  await act(async () => {
    button.click();
  });
  expect(requests).toBe(1);
  expect(document.querySelector('[role="status"]')?.textContent).toBe(
    "Registration unavailable in test",
  );
  expect(document.body.textContent).not.toContain("fetchFn");
  expect(button.disabled).toBe(false);
});

it("fills Save name once the name differs from the saved one", async () => {
  await mountAccount(snapshot, []);
  const input = document.querySelector<HTMLInputElement>("#display-name");
  if (!input) throw Error("Missing name input");
  expect(buttonNamed("Save name").getAttribute("data-variant")).toBe("outline");

  await type(input, "Mira Reyes");
  expect(buttonNamed("Save name").getAttribute("data-variant")).toBe("primary");

  await type(input, "Mira");
  expect(buttonNamed("Save name").getAttribute("data-variant")).toBe("outline");
});

it("fills Save once a setting changes, and empties it when changed back", async () => {
  await mountAccount(
    {
      ...snapshot,
      pluginSettings: [
        {
          id: "mailbox",
          title: "Mailbox",
          configured: true,
          revision: 1,
          fields: [
            {
              name: "host",
              label: "Mail server (IMAP)",
              control: "text",
              secret: false,
              required: true,
              value: "imap.example.com",
            },
          ],
        },
      ],
    },
    [],
  );
  const host = document.querySelector<HTMLInputElement>(
    "#setting-mailbox-host",
  );
  if (!host) throw Error("Missing host input");
  expect(buttonNamed("Save mailbox").getAttribute("data-variant")).toBe(
    "outline",
  );

  await type(host, "imap.elsewhere.test");
  expect(buttonNamed("Save mailbox").getAttribute("data-variant")).toBe(
    "primary",
  );

  await type(host, "imap.example.com");
  expect(buttonNamed("Save mailbox").getAttribute("data-variant")).toBe(
    "outline",
  );
  expect(requests).toBe(0);
});

it("disconnects a mailbox only once it is confirmed", async () => {
  const sent: Array<{ path: string; body: unknown }> = [];
  await mountAccount(
    {
      ...snapshot,
      pluginSettings: [
        {
          id: "mailbox",
          title: "Mailbox",
          configured: true,
          revision: 1,
          fields: [],
        },
      ],
    },
    sent,
  );

  await press("Disconnect mailbox");
  expect(sent).toEqual([]);
  const dialog = document.querySelector(
    '[role="alertdialog"], [role="dialog"]',
  );
  expect(dialog?.textContent).toContain("Disconnect your mailbox?");
  expect(dialog?.textContent).toContain(
    "The brain stops reading it. Nothing outside the brain is touched.",
  );

  await press("Disconnect");
  expect(sent).toEqual([
    {
      path: "/auth/account/plugin-settings",
      body: { action: "delete", definitionId: "mailbox" },
    },
  ]);
});

it("switches panels from the index without losing or submitting draft edits", async () => {
  const scrolled: string[] = [];
  const original = windowInstance.HTMLElement.prototype.scrollIntoView;
  windowInstance.HTMLElement.prototype.scrollIntoView = function (
    this: HTMLElement,
  ): void {
    scrolled.push(
      this.id === "" ? (this.className.split(" ")[0] ?? "") : this.id,
    );
  };
  try {
    const sent: Array<{ path: string; body: unknown }> = [];
    await mountAccount(snapshot, sent);
    const name = document.querySelector<HTMLInputElement>("#display-name");
    if (!name) throw Error("Missing profile name");
    await type(name, "Unsubmitted name");
    const link = document.querySelector<HTMLAnchorElement>(
      '[data-account-index] a[href="?section=identities"]',
    );
    if (!link) throw Error("Missing index link");
    await act(async () => {
      link.click();
    });
    expect(scrolled).toEqual(["account-identities"]);
    expect(
      document.getElementById("account-profile")?.parentElement?.hidden,
    ).toBe(true);
    expect(
      document.getElementById("account-identities")?.parentElement?.hidden,
    ).toBe(false);

    // The first section opens the page from its top, head and all.
    const profile = document.querySelector<HTMLAnchorElement>(
      '[data-account-index] a[href="?section=profile"]',
    );
    await act(async () => {
      profile?.click();
    });
    expect(scrolled).toEqual(["account-identities", "account-page"]);
    expect(
      document.querySelector<HTMLInputElement>("#display-name")?.value,
    ).toBe("Unsubmitted name");
    expect(sent).toEqual([]);
  } finally {
    windowInstance.HTMLElement.prototype.scrollIntoView = original;
  }
});

it("opens at the section a link asked for", async () => {
  const scrolled: string[] = [];
  const original = windowInstance.HTMLElement.prototype.scrollIntoView;
  windowInstance.HTMLElement.prototype.scrollIntoView = function (
    this: HTMLElement,
  ): void {
    scrolled.push(
      this.id === "" ? (this.className.split(" ")[0] ?? "") : this.id,
    );
  };
  try {
    await mountAccount(snapshot, [], { initialSection: "security" });
    expect(scrolled).toEqual(["account-sign-in"]);
  } finally {
    windowInstance.HTMLElement.prototype.scrollIntoView = original;
  }
});

async function mountAccount(
  account: AuthAccountSnapshot,
  sent: Array<{ path: string; body: unknown }>,
  bootstrap: { initialSection?: string } = {},
): Promise<void> {
  const client = new AccountClient({
    fetch: async (input, init): Promise<Response> => {
      requests += 1;
      sent.push({
        path: String(input),
        body:
          typeof init?.body === "string" ? JSON.parse(init.body) : undefined,
      });
      return Response.json({ account });
    },
  });
  await act(async () =>
    root.render(
      createElement(AccountApp, {
        bootstrap: {
          displayName: "Mira",
          role: "trusted",
          routePath: "/studio/workspaces/studio%3Aaccount",
          studioPath: "/studio",
          ...bootstrap,
        },
        initialAccount: account,
        client,
      }),
    ),
  );
}
async function press(label: string): Promise<void> {
  const button = [...document.querySelectorAll<HTMLButtonElement>("button")]
    .reverse()
    .find((node) => node.textContent === label);
  if (!button) throw Error(`Missing ${label} button`);
  await act(async () => {
    button.click();
  });
}

it("keeps the browser's install offer until Account opens and consumes it once", async () => {
  listenForStudioInstall();
  let prompts = 0;
  const offer = (): void => {
    window.dispatchEvent(
      Object.assign(new Event("beforeinstallprompt", { cancelable: true }), {
        prompt: async () => {
          prompts++;
        },
      }),
    );
  };
  offer();
  await mountAccount(snapshot, []);
  await press("Install");
  expect(prompts).toBe(1);
  expect(document.body.textContent).not.toContain("Install Studio");
  await act(async () => offer());
  expect(document.body.textContent).toContain("Install Studio");
  await act(async () => {
    window.dispatchEvent(new Event("appinstalled"));
  });
  expect(document.body.textContent).not.toContain("Install Studio");
});

it.each([false, true])(
  "offers iOS guidance without a button unless standalone (%s)",
  async (standalone) => {
    Object.defineProperty(window.navigator, "standalone", {
      value: standalone,
    });
    await mountAccount(snapshot, []);
    expect(document.body.textContent.includes("Add to Home Screen")).toBe(
      !standalone,
    );
    expect(document.body.textContent).not.toContain("Install Studio");
  },
);

it("shows no install row without a browser offer", async () => {
  await mountAccount(snapshot, []);
  expect(document.body.textContent).not.toMatch(
    /Install Studio|Add to Home Screen/,
  );
});

it("ends another browser session only once it is confirmed", async () => {
  const sent: Array<{ path: string; body: unknown }> = [];
  await mountAccount(
    {
      ...snapshot,
      sessions: [
        { id: "here", current: true, createdAt: 1, expiresAt: 2 },
        { id: "there", current: false, createdAt: 1, expiresAt: 2 },
      ],
    },
    sent,
  );

  await press("End");
  expect(document.body.textContent).toContain("End this browser session?");
  expect(sent).toEqual([]);

  await press("End session");
  expect(sent).toEqual([
    {
      path: "/auth/account/mutations",
      body: {
        action: "revokeSession",
        confirmation: "revokeSession",
        sessionId: "there",
      },
    },
  ]);
});

it("saves personal settings with checkbox and number values as their types", async () => {
  const sent: Array<{ path: string; body: unknown }> = [];
  await mountAccount(
    {
      ...snapshot,
      pluginSettings: [
        {
          id: "mailbox",
          title: "Personal mailbox",
          configured: false,
          revision: null,
          fields: [
            {
              name: "host",
              label: "Host",
              control: "text",
              secret: false,
              required: true,
            },
            {
              name: "port",
              label: "Port",
              control: "number",
              secret: false,
              required: false,
            },
            {
              name: "tls",
              label: "TLS",
              control: "checkbox",
              secret: false,
              required: false,
            },
          ],
        },
      ],
    },
    sent,
  );
  const host = document.querySelector<HTMLInputElement>(
    "#setting-mailbox-host",
  );
  const port = document.querySelector<HTMLInputElement>(
    "#setting-mailbox-port",
  );
  if (!host || !port) throw Error("Missing settings inputs");
  host.value = "imap.test.invalid";
  port.value = "993";

  await act(async () => {
    host
      .closest("form")
      ?.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
  });

  expect(sent).toEqual([
    {
      path: "/auth/account/plugin-settings",
      body: {
        action: "save",
        definitionId: "mailbox",
        values: { host: "imap.test.invalid", port: 993, tls: false },
      },
    },
  ]);
});

const driveAccount: AuthAccountSnapshot = {
  ...snapshot,
  pluginSettings: [],
  appPasswords: [
    {
      id: "k3x9",
      username: "dav-k3x9",
      label: "Laptop",
      access: "read",
      createdAt: 1_735_689_600,
      expiresAt: 1_767_225_600,
    },
  ],
};

async function mountDrive(
  account: AuthAccountSnapshot,
  respond: (body: unknown) => unknown,
  sent: Array<{ path: string; body: unknown }>,
): Promise<void> {
  const client = new AccountClient({
    fetch: async (input, init): Promise<Response> => {
      const body: unknown =
        typeof init?.body === "string" ? JSON.parse(init.body) : undefined;
      sent.push({ path: String(input), body });
      return Response.json(respond(body));
    },
  });
  await act(async () =>
    root.render(
      createElement(AccountApp, {
        bootstrap: {
          displayName: "Mira",
          role: "trusted",
          routePath: "/studio/workspaces/studio%3Aaccount",
          studioPath: "/studio",
          davUrl: "https://brain.test/dav/",
        },
        initialAccount: account,
        client,
      }),
    ),
  );
}

it("creates a read-only app password and shows its password once", async () => {
  const sent: Array<{ path: string; body: unknown }> = [];
  await mountDrive(
    { ...driveAccount, appPasswords: [] },
    () => ({
      account: driveAccount,
      appPassword: { username: "dav-k3x9", password: "s3cret-shown-once" },
    }),
    sent,
  );

  const input = document.querySelector<HTMLInputElement>(
    'input[name="app-password-label"]',
  );
  if (!input) throw Error("Missing app password label input");
  input.value = "Laptop";
  await act(async () => {
    input.form?.dispatchEvent(
      new Event("submit", { bubbles: true, cancelable: true }),
    );
  });

  expect(sent).toEqual([
    {
      path: "/auth/account/mutations",
      body: {
        action: "createAppPassword",
        confirmation: "createAppPassword",
        label: "Laptop",
      },
    },
  ]);
  expect(document.querySelector('[role="status"]')?.textContent).toBe(
    "App password created.",
  );
  const reveal = document.querySelector("[data-app-password-reveal]");
  expect(reveal?.textContent).toContain("dav-k3x9");
  expect(reveal?.textContent).toContain("s3cret-shown-once");
  expect(reveal?.textContent).toContain("shown only once");

  await press("Done");
  expect(document.querySelector("[data-app-password-reveal]")).toBeNull();
  expect(document.body.textContent).not.toContain("s3cret-shown-once");
  // The password is listed from now on, without its secret.
  expect(document.body.textContent).toContain("dav-k3x9");
});

it("revokes an app password only once it is confirmed", async () => {
  const sent: Array<{ path: string; body: unknown }> = [];
  await mountDrive(
    driveAccount,
    () => ({ account: { ...driveAccount, appPasswords: [] } }),
    sent,
  );

  await press("Revoke");
  expect(sent).toEqual([]);
  expect(document.body.textContent).toContain("Revoke this app password?");

  await press("Revoke app password");
  expect(sent).toEqual([
    {
      path: "/auth/account/mutations",
      body: {
        action: "revokeAppPassword",
        confirmation: "revokeAppPassword",
        appPasswordId: "k3x9",
      },
    },
  ]);
  expect(document.querySelector('[role="status"]')?.textContent).toBe(
    "App password revoked.",
  );
  expect(document.body.textContent).toContain("No app passwords yet.");
});

it("creates a read-and-write app password when saving is allowed", async () => {
  const sent: Array<{ path: string; body: unknown }> = [];
  await mountDrive(
    { ...driveAccount, appPasswords: [] },
    () => ({
      account: {
        ...driveAccount,
        appPasswords: driveAccount.appPasswords.map((appPassword) => ({
          ...appPassword,
          access: "write",
        })),
      },
      appPassword: { username: "dav-k3x9", password: "s3cret-shown-once" },
    }),
    sent,
  );

  const input = document.querySelector<HTMLInputElement>(
    'input[name="app-password-label"]',
  );
  const allowSaving = document.querySelector<HTMLElement>(
    '[role="switch"][aria-label="Allow saving changes"]',
  );
  if (!input || !allowSaving) throw Error("Missing app password form");
  expect(allowSaving.getAttribute("aria-checked")).toBe("false");
  input.value = "Desktop";
  await act(async () => {
    allowSaving.click();
  });
  await act(async () => {
    input.form?.dispatchEvent(
      new Event("submit", { bubbles: true, cancelable: true }),
    );
  });

  expect(sent.map((request) => request.body)).toEqual([
    {
      action: "createAppPassword",
      confirmation: "createAppPassword",
      label: "Desktop",
      access: "write",
    },
  ]);
  expect(document.body.textContent).toContain("Read and write");
  // The next password starts read-only again.
  expect(
    document
      .querySelector('[role="switch"][aria-label="Allow saving changes"]')
      ?.getAttribute("aria-checked"),
  ).toBe("false");
});

const macbook: AuthAccountSnapshot = {
  ...snapshot,
  pluginSettings: [],
  passkeys: [
    {
      id: "macbook",
      name: "MacBook passkey",
      credentialBackedUp: true,
      createdAt: 1,
      updatedAt: 1,
    },
  ],
};

function renameInput(): HTMLInputElement | null {
  return document.querySelector<HTMLInputElement>(
    "#account-sign-in input[data-account-passkey-name]",
  );
}

async function keyDown(target: HTMLElement, key: string): Promise<void> {
  await act(async () => {
    target.dispatchEvent(
      new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true }),
    );
  });
}

function renameButton(name: string): HTMLButtonElement {
  const button = document.querySelector<HTMLButtonElement>(
    `button[aria-label="Rename ${name}"]`,
  );
  if (!button) throw Error(`Missing Rename ${name} button`);
  return button;
}

it("renames a passkey inline, saving on Enter and returning focus to Rename", async () => {
  const sent: Array<{ path: string; body: unknown }> = [];
  await mountAccount(macbook, sent);

  await act(async () => renameButton("MacBook passkey").click());
  const input = renameInput();
  if (!input) throw Error("Missing passkey name input");
  expect(document.activeElement).toBe(input);
  expect(input.value).toBe("MacBook passkey");
  expect(input.getAttribute("aria-label")).toBe("Name for MacBook passkey");
  expect(input.maxLength).toBe(60);

  await type(input, "  Work laptop  ");
  await act(async () => {
    input.form?.requestSubmit();
  });

  expect(sent).toEqual([
    {
      path: "/auth/account/mutations",
      body: {
        action: "renamePasskey",
        confirmation: "renamePasskey",
        credentialId: "macbook",
        name: "Work laptop",
      },
    },
  ]);
  expect(renameInput()).toBeNull();
  expect(document.querySelector('[role="status"]')?.textContent).toBe(
    "Passkey renamed.",
  );
  expect(document.activeElement).toBe(renameButton("MacBook passkey"));
});

it("cancels a rename on Escape without asking the server", async () => {
  const sent: Array<{ path: string; body: unknown }> = [];
  await mountAccount(macbook, sent);

  await act(async () => renameButton("MacBook passkey").click());
  const input = renameInput();
  if (!input) throw Error("Missing passkey name input");
  await type(input, "Phone");
  await keyDown(input, "Escape");

  expect(renameInput()).toBeNull();
  expect(sent).toEqual([]);
  expect(document.activeElement).toBe(renameButton("MacBook passkey"));
  expect(
    document.querySelector("#account-sign-in [data-account-row-name]")
      ?.textContent,
  ).toBe("MacBook passkey");
});

it("cancels a rename with Cancel, and cannot save an empty name", async () => {
  const sent: Array<{ path: string; body: unknown }> = [];
  await mountAccount(macbook, sent);

  await act(async () => renameButton("MacBook passkey").click());
  const input = renameInput();
  if (!input) throw Error("Missing passkey name input");
  await type(input, "   ");
  expect(buttonNamed("Save").disabled).toBe(true);

  await press("Cancel");
  expect(renameInput()).toBeNull();
  expect(sent).toEqual([]);
  expect(document.activeElement).toBe(renameButton("MacBook passkey"));
});

it("keeps the name editor open when the server refuses the rename", async () => {
  const client = new AccountClient({
    fetch: async (): Promise<Response> =>
      Response.json({ error: "Passkey not found" }, { status: 400 }),
  });
  await act(async () =>
    root.render(
      createElement(AccountApp, {
        bootstrap: {
          displayName: "Mira",
          role: "trusted",
          routePath: "/studio/workspaces/studio%3Aaccount",
          studioPath: "/studio",
        },
        initialAccount: macbook,
        client,
      }),
    ),
  );

  await act(async () => renameButton("MacBook passkey").click());
  const input = renameInput();
  if (!input) throw Error("Missing passkey name input");
  await type(input, "Work laptop");
  await act(async () => {
    input.form?.requestSubmit();
  });

  expect(document.querySelector('[role="status"]')?.textContent).toBe(
    "Passkey not found",
  );
  expect(renameInput()?.value).toBe("Work laptop");
});
