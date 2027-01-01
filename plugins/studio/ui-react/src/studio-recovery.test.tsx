/** @jsxImportSource react */
import { afterEach, beforeEach, expect, it } from "bun:test";
import { Window } from "happy-dom";
import {
  installDomGlobals,
  installGlobals,
  type RestoreGlobals,
} from "@brains/test-utils";
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { StudioApi, type EntityDetail } from "./api";
import { StudioApiProvider } from "./studio-api-context";
import { watchRequests } from "../../test/fixtures/settled";
const bootstrapWindow = new Window();
const restoreBootstrap = installGlobals({
  window: bootstrapWindow,
  document: bootstrapWindow.document,
});
const { StudioConflictRecovery, rescueVersion } =
  await import("./studio-conflict-recovery");
const { editorSaveLabel, SaveStateNotice } = await import("./editor-status");
await bootstrapWindow.happyDOM.close();
// The window is closed now; leaving it installed would hand the next test
// file in this process a document that no longer works.
restoreBootstrap();

const { watch, settle } = watchRequests();
let restoreGlobals: RestoreGlobals;
let windowInstance: Window;
let root: Root;
beforeEach(() => {
  windowInstance = new Window({ url: "http://brain.test/studio" });
  restoreGlobals = installDomGlobals(windowInstance, {
    HTMLInputElement: windowInstance.HTMLInputElement,
    NodeFilter: windowInstance.NodeFilter,
    Event: windowInstance.Event,
    CustomEvent: windowInstance.CustomEvent,
    MutationObserver: windowInstance.MutationObserver,
    ResizeObserver: windowInstance.ResizeObserver,
    getComputedStyle: windowInstance.getComputedStyle.bind(windowInstance),
    requestAnimationFrame:
      windowInstance.requestAnimationFrame.bind(windowInstance),
    cancelAnimationFrame:
      windowInstance.cancelAnimationFrame.bind(windowInstance),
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
// The last match: an open dialog's button over the card's of the same name.
async function click(text: string): Promise<void> {
  const button = [...document.querySelectorAll("button")]
    .filter((candidate) => candidate.textContent === text)
    .at(-1);
  if (!button) throw new Error(`Missing button: ${text}`);
  await act(async () => button.click());
  await settle();
}

it("describes save state without confusing dirty edits with a previous successful save", () => {
  expect(editorSaveLabel({ kind: "saved" }, true)).toBe("Unsaved changes");
  expect(editorSaveLabel({ kind: "idle" }, false)).toBe("Saved");
  expect(editorSaveLabel({ kind: "idle" }, false, "create")).toBe(
    "Not created yet",
  );
  expect(editorSaveLabel({ kind: "idle" }, true, "create")).toBe(
    "Not created yet",
  );
  // A singleton is one settings document: it is saved, not created.
  expect(editorSaveLabel({ kind: "idle" }, false, "first-save")).toBe(
    "Not saved yet",
  );
  expect(editorSaveLabel({ kind: "saving" }, true)).toBe("Saving…");
  expect(editorSaveLabel({ kind: "error", message: "Failed" }, true)).toContain(
    "Save failed",
  );
  expect(
    editorSaveLabel({ kind: "conflict", message: "Changed" }, true),
  ).toContain("Conflict");
});

it("keeps a lossless rescue copy of both properties and body", () => {
  const frontmatter = { title: "Local draft", visibility: "restricted" };
  const body = "# Text\n\nUnicode: café\n";
  expect(JSON.parse(rescueVersion(frontmatter, body))).toEqual({
    frontmatter,
    body,
  });
});

// The parent waits on a fresh bun process with a DOM and StyleX preload, which
// alone can outlast the default five seconds on a busy CI runner.
it("preserves the draft after a failed comparison and replaces it only after explicit confirmation", async () => {
  // Radix captures DOM availability at import time. Other Studio tests import
  // it for SSR before creating a window, so run this portal interaction in a
  // fresh process whose DOM bootstrap precedes those imports.
  if (process.env["STUDIO_RECOVERY_TEST_CHILD"] !== "1") {
    const child = Bun.spawn(
      [
        "bun",
        "test",
        "--preload",
        "@brains/build-tools/stylex-test-preload",
        import.meta.path,
      ],
      {
        env: { ...process.env, STUDIO_RECOVERY_TEST_CHILD: "1" },
        stdout: "pipe",
        stderr: "pipe",
      },
    );
    const [code, stdout, stderr] = await Promise.all([
      child.exited,
      new Response(child.stdout).text(),
      new Response(child.stderr).text(),
    ]);
    if (code !== 0)
      throw new Error(`Recovery interaction failed:\n${stdout}\n${stderr}`);
    expect(code).toBe(0);
    return;
  }
  const original: EntityDetail = {
    id: "note-1",
    entityType: "note",
    frontmatter: { visibility: "public" },
    body: "Original",
    contentHash: "old",
    created: "2026-09-11T00:00:00Z",
    updated: "2026-09-11T00:00:00Z",
  };
  const latest = { ...original, body: "Remote changes", contentHash: "new" };
  let reads = 0;
  const replacements: EntityDetail[] = [];
  const api = new StudioApi({
    basePath: "/studio",
    fetch: watch(async () => {
      reads += 1;
      return reads === 1
        ? new Response("Unavailable", { status: 503 })
        : Response.json({ entity: latest });
    }),
  });
  await act(async () =>
    root.render(
      createElement(
        StudioApiProvider,
        { api },
        createElement(StudioConflictRecovery, {
          entity: original,
          draft: { visibility: "restricted" },
          body: "My unsaved changes",
          onUseLatest: (entity) => replacements.push(entity),
        }),
      ),
    ),
  );
  Object.defineProperty(navigator, "clipboard", {
    configurable: true,
    value: undefined,
  });
  await click("Copy my version");
  expect(document.body.textContent).toContain("Copy unavailable");
  expect(document.querySelector("textarea")?.value).toContain(
    "My unsaved changes",
  );
  expect(reads).toBe(0);
  await act(async () =>
    document.querySelector<HTMLButtonElement>('[aria-label="Close"]')?.click(),
  );
  await click("Compare changes");
  expect(document.querySelector("[role=alert]")).not.toBeNull();
  expect(document.querySelector("textarea")?.value).toContain(
    "My unsaved changes",
  );
  expect(replacements).toHaveLength(0);
  await click("Retry latest");
  expect([...document.querySelectorAll("textarea")][1]?.value).toContain(
    "Remote changes",
  );
  await click("Replace my draft with latest…");
  expect(replacements).toHaveLength(0);
  await click("Keep my draft");
  expect(replacements).toHaveLength(0);
  await click("Replace my draft with latest…");
  latest.body = "A third update";
  latest.contentHash = "newer";
  await click("Replace with latest");
  expect(replacements).toHaveLength(0);
  expect(document.body.textContent).toContain("Review them again");
  expect(document.querySelector("textarea")?.value).toContain(
    "My unsaved changes",
  );
  expect([...document.querySelectorAll("textarea")][1]?.value).toContain(
    latest.body,
  );
  await click("Replace my draft with latest…");
  await click("Replace with latest");
  expect(replacements).toEqual([latest]);
  expect(reads).toBe(4);
}, 30_000);

it("resolves the conflict that holds a refused save, from the comparison", async () => {
  // Runs with the interaction above, in its child process.
  if (process.env["STUDIO_RECOVERY_TEST_CHILD"] !== "1") return;
  const original: EntityDetail = {
    id: "note-1",
    entityType: "note",
    frontmatter: { visibility: "public" },
    body: "Original",
    contentHash: "old",
    created: "2026-09-11T00:00:00Z",
    updated: "2026-09-11T00:00:00Z",
  };
  const stored = { current: { ...original, body: "Remote changes" } };
  let leaves = false;
  const resolved: unknown[] = [];
  const replacements: EntityDetail[] = [];
  const api = new StudioApi({
    basePath: "/studio",
    fetch: watch(async (input, init) => {
      if (String(input).endsWith("/api/conflicts")) {
        const request: unknown = JSON.parse(String(init?.body));
        resolved.push(request);
        if (leaves && !String(init?.body).includes("keepHere"))
          return Response.json(
            {
              error: "The site leaves it out. Save anyway?",
              code: "kept-here",
              acknowledgement: "kept-here",
            },
            { status: 412 },
          );
        // Applying makes the kept version the current one.
        if (JSON.stringify(request).includes('"apply"')) {
          stored.current = { ...original, body: "My unsaved changes" };
        } else {
          stored.current = { ...original, body: "Saved during dismissal" };
        }
        return Response.json({ resolved: true });
      }
      return Response.json({ entity: stored.current });
    }),
  });
  const render = async (): Promise<void> =>
    act(async () =>
      root.render(
        createElement(
          StudioApiProvider,
          { api },
          createElement(StudioConflictRecovery, {
            entity: original,
            draft: { visibility: "public" },
            body: "My unsaved changes",
            conflictId: "note:note-1:20261118T102030Z",
            onUseLatest: (entity) => replacements.push(entity),
          }),
        ),
      ),
    );

  await render();
  await click("Compare changes");
  expect(document.body.textContent).toContain(
    "Admins can also review this conflict in their Inbox.",
  );
  await click("Save my version");
  expect(resolved).toHaveLength(0);
  await click("Save over latest");
  expect(resolved).toEqual([
    { conflictId: "note:note-1:20261118T102030Z", action: "apply" },
  ]);
  // The editor reopens on what is stored now: the version that was kept.
  expect(replacements.map((entity) => entity.body)).toEqual([
    "My unsaved changes",
  ]);

  // Taking the latest instead dismisses the kept version.
  stored.current = { ...original, body: "Remote changes" };
  await render();
  await click("Compare changes");
  await click("Replace my draft with latest…");
  expect(document.body.textContent).toContain(
    "This also dismisses the conflict",
  );
  expect(document.body.textContent).not.toContain(
    "Nothing is written to the server",
  );
  await click("Replace with latest");
  expect(resolved[1]).toEqual({
    conflictId: "note:note-1:20261118T102030Z",
    action: "keep-current",
  });
  expect(replacements[1]?.body).toBe("Saved during dismissal");

  // The card offers both ways out itself, each confirmed first.
  stored.current = { ...original, body: "Remote changes" };
  await render();
  await click("Keep mine");
  expect(resolved).toHaveLength(2);
  await click("Save over latest");
  expect(resolved[2]).toEqual({
    conflictId: "note:note-1:20261118T102030Z",
    action: "apply",
  });

  // A version that takes a public entry off the site says so first.
  leaves = true;
  stored.current = { ...original, body: "Remote changes" };
  await render();
  await click("Keep mine");
  await click("Save over latest");
  expect(document.body.textContent).toContain("The site leaves it out.");
  expect(replacements).toHaveLength(3);
  await click("Save anyway");
  expect(resolved[4]).toEqual({
    conflictId: "note:note-1:20261118T102030Z",
    action: "apply",
    keepHere: true,
  });
  expect(replacements).toHaveLength(4);
}, 30_000);

it("settles a conflict once, and says when the server refuses to", async () => {
  // Runs with the interaction above, in its child process.
  if (process.env["STUDIO_RECOVERY_TEST_CHILD"] !== "1") return;
  const original: EntityDetail = {
    id: "note-1",
    entityType: "note",
    frontmatter: { visibility: "public" },
    body: "Original",
    contentHash: "old",
    created: "2026-09-11T00:00:00Z",
    updated: "2026-09-11T00:00:00Z",
  };
  let refuses = false;
  let settles = 0;
  let answer: (() => void) | undefined;
  const replacements: EntityDetail[] = [];
  const api = new StudioApi({
    basePath: "/studio",
    fetch: async (input): Promise<Response> => {
      if (!String(input).endsWith("/api/conflicts"))
        return Response.json({ entity: original });
      settles += 1;
      if (refuses)
        return Response.json(
          { error: "The entry was deleted" },
          { status: 409 },
        );
      await new Promise<void>((resolve) => {
        answer = resolve;
      });
      return Response.json({ resolved: true });
    },
  });
  await act(async () =>
    root.render(
      createElement(
        StudioApiProvider,
        { api },
        createElement(StudioConflictRecovery, {
          entity: original,
          draft: { visibility: "public" },
          body: "Mine",
          conflictId: "note:note-1:20261118T102030Z",
          onUseLatest: (entity) => replacements.push(entity),
        }),
      ),
    ),
  );
  const press = async (text: string): Promise<void> => {
    await click(text);
    await act(async () => Bun.sleep(5));
  };

  // The button waits for the answer: a second press sends nothing.
  await press("Keep mine");
  await press("Save over latest");
  await press("Save over latest");
  expect(settles).toBe(1);
  answer?.();
  await act(async () => Bun.sleep(5));
  expect(replacements).toHaveLength(1);

  refuses = true;
  await press("Keep mine");
  await press("Save over latest");
  expect(document.body.textContent).toContain("The entry was deleted");
  expect(replacements).toHaveLength(1);
}, 30_000);

it("asks nothing later when the latest version could not be loaded", async () => {
  // Runs with the interaction above, in its child process.
  if (process.env["STUDIO_RECOVERY_TEST_CHILD"] !== "1") return;
  const entity: EntityDetail = {
    id: "note-1",
    entityType: "note",
    frontmatter: {},
    body: "Original",
    contentHash: "old",
    created: "2026-09-11T00:00:00Z",
    updated: "2026-09-11T00:00:00Z",
  };
  let reads = 0;
  const api = new StudioApi({
    basePath: "/studio",
    fetch: watch(async () => {
      reads += 1;
      return reads === 1
        ? new Response("Unavailable", { status: 503 })
        : Response.json({ entity });
    }),
  });
  await act(async () =>
    root.render(
      createElement(
        StudioApiProvider,
        { api },
        createElement(StudioConflictRecovery, {
          entity,
          draft: {},
          body: "Mine",
          conflictId: "note:note-1:20261118T102030Z",
          onUseLatest: () => undefined,
        }),
      ),
    ),
  );
  await click("Keep mine");
  const shown = document.querySelector("[role=alert]");
  await click("Compare changes");
  expect(reads).toBe(2);
  expect(document.body.textContent).not.toContain(
    "Save your version over the latest?",
  );
  // The failure was said, where it can be tried again.
  expect(shown).not.toBeNull();
}, 30_000);

it("folds a conflict card to its title, and opens it again", async () => {
  await act(async () =>
    root.render(
      createElement(SaveStateNotice, {
        state: {
          kind: "conflict",
          message: "Changed elsewhere since you opened it.",
        },
        conflictActions: createElement(
          "button",
          {},
          "Replace my draft with latest…",
        ),
      }),
    ),
  );
  const card = (): string =>
    document.querySelector("[data-studio-conflict]")?.textContent ?? "";
  expect(card()).toContain("Changed elsewhere since you opened it.");
  await click("Hide");
  expect(card()).toContain("This entry changed elsewhere");
  expect(card()).not.toContain("Replace my draft with latest…");
  await click("Show");
  expect(card()).toContain("Replace my draft with latest…");
});
