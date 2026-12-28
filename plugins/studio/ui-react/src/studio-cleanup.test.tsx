/* @jsxImportSource react */
import { installDomGlobals, type RestoreGlobals } from "@brains/test-utils";
import { afterEach, beforeEach, expect, it } from "bun:test";
import { Window } from "happy-dom";
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import type { CleanupCopy } from "../../src/cleanup-contract";
import { StudioApi } from "./api";
import { StudioApiProvider } from "./studio-api-context";
import StudioCleanup from "./studio-cleanup";

let browser: Window;
let restore: RestoreGlobals;
let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  browser = new Window({ url: "http://brain.test/studio" });
  restore = installDomGlobals(browser, {
    Event: browser.Event,
    CustomEvent: browser.CustomEvent,
    KeyboardEvent: browser.KeyboardEvent,
    NodeFilter: browser.NodeFilter,
    MutationObserver: browser.MutationObserver,
    ResizeObserver: browser.ResizeObserver,
    requestAnimationFrame: browser.requestAnimationFrame.bind(browser),
    cancelAnimationFrame: browser.cancelAnimationFrame.bind(browser),
    getComputedStyle: browser.getComputedStyle.bind(browser),
  });
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
});

afterEach(async () => {
  await act(async () => root.unmount());
  await browser.happyDOM.abort();
  browser.close();
  restore();
});

async function render(fetch: StudioApi["fetch"]): Promise<void> {
  const api = new StudioApi({ basePath: "/studio", fetch });
  await act(async () =>
    root.render(
      createElement(
        StudioApiProvider,
        { api },
        createElement(StudioCleanup, { basePath: "/studio" }),
      ),
    ),
  );
}

function button(text: string): HTMLButtonElement {
  const found = [...document.querySelectorAll("button")].find((b) =>
    b.textContent.includes(text),
  );
  if (!found) throw new Error(`Missing ${text}: ${document.body.textContent}`);
  return found;
}
const click = async (el: HTMLElement): Promise<void> =>
  act(async () => el.click());

async function expectFocusAfterClose(
  trigger: HTMLButtonElement,
): Promise<void> {
  // Radix finishes unmounting its focus scope on the following task.
  await act(async () => {
    await Bun.sleep(10);
  });
  expect(document.querySelector('[role="alertdialog"]')).toBeNull();
  expect(document.activeElement === trigger).toBe(true);
}

it("starts unselected, compares, cancels and confirms only the reviewed selection", async () => {
  const sent: unknown[] = [];
  const ticket = crypto.randomUUID();
  const older = {
    id: "old",
    title: "Annual report",
    format: "PDF",
    created: "2026-01-10T10:00:00Z",
  };
  const newer = { ...older, id: "updated", created: "2026-02-10T10:00:00Z" };
  await render(async (input, init) => {
    expect(String(input)).toContain("/studio/api/cleanup");
    if (init?.method === "POST") {
      sent.push(JSON.parse(String(init.body)));
      return Response.json([{ ticket, status: "kept" }]);
    }
    return Response.json({
      more: false,
      copies: sent.length ? [] : [{ ticket, older, newer }],
      attempts: [],
      protected: sent.length
        ? [
            {
              file: older,
              uses: [{ entityType: "note", id: "plan", title: "Initial plan" }],
            },
          ]
        : [],
    });
  });
  expect(button("Review removal").disabled).toBe(true);
  await click(button("Compare"));
  expect(
    [...container.querySelectorAll("a")].map((a) => a.getAttribute("href")),
  ).toEqual(["/studio/documents?id=old", "/studio/documents?id=updated"]);
  const pick = container.querySelector<HTMLInputElement>(
    'input[aria-label^="Select Annual"]',
  );
  if (!pick) throw new Error("Missing checkbox");
  await click(pick);
  const trigger = button("Review removal");
  await click(trigger);
  expect(document.querySelector('[role="alertdialog"]')?.textContent).toContain(
    "Annual report",
  );
  await click(button("Cancel"));
  await expectFocusAfterClose(trigger);
  expect(sent).toEqual([]);
  expect(pick.checked).toBe(true);
  await click(button("Review removal"));
  await click(button("Remove 1 file"));
  expect(sent).toEqual([
    { action: "remove", tickets: [ticket], confirmed: true },
  ]);
  expect(container.textContent).toContain("Kept");
  expect(document.activeElement?.getAttribute("role")).toBe("status");
  expect(container.textContent).not.toContain("Review removal");
  await click(button("See where used"));
  expect(container.textContent).toContain("Initial plan");
});

it("distinguishes rapid renders through comparison, review and mixed results", async () => {
  const file = (id: string, seconds: string): CleanupCopy["older"] => ({
    id,
    title: "Annual report",
    format: "PDF",
    created: `2026-01-10T10:00:${seconds}Z`,
  });
  const newer = file("latest", "30");
  const copies = [
    file("early", "10"),
    file("middle", "20.100"),
    file("late", "20.900"),
  ].map((older) => ({ ticket: crypto.randomUUID(), older, newer }));
  const outcomes = ["removed", "kept", "unknown"];
  await render(async (_, init) =>
    init?.method === "POST"
      ? Response.json(
          copies
            .map(({ ticket }, i) => ({ ticket, status: outcomes[i] }))
            .reverse(),
        )
      : Response.json({ copies, more: false, attempts: [], protected: [] }),
  );
  const labels = [...container.querySelectorAll("input[aria-label]")].map(
    (input) => (input.getAttribute("aria-label") ?? "").replace(/^Select /, ""),
  );
  expect(new Set(labels).size).toBe(3);
  expect(labels[0]).toContain(
    new Date(file("early", "10").created).toLocaleString(undefined, {
      dateStyle: "medium",
      timeStyle: "medium",
    }),
  );
  expect(labels[1]).toContain("middle");
  expect(labels[2]).toContain("late");
  await click(button("Compare"));
  const links = [...container.querySelectorAll("a")].map((a) =>
    a.getAttribute("aria-label"),
  );
  expect(links[0]).toContain("older copy");
  expect(links[1]).toContain("newer copy kept");
  expect(links[1]).not.toContain("latest");
  const all = container.querySelector<HTMLInputElement>("input");
  if (!all) throw new Error("Missing select all");
  await click(all);
  await click(button("Review removal"));
  expect(
    [...document.querySelectorAll('[role="alertdialog"] li')].map(
      (li) => li.textContent,
    ),
  ).toEqual(labels);
  await click(button("Remove 3 files"));
  expect(
    [...container.querySelectorAll('[role="status"] li')].map(
      (li) => li.textContent,
    ),
  ).toEqual([
    `Removed: ${labels[0]}`,
    `Kept — the file or its eligibility changed: ${labels[1]}`,
    `Couldn’t verify removal: ${labels[2]}`,
  ]);
});

it("appends uses for one file without losing selections, focus, or an earlier draft review", async () => {
  const first = crypto.randomUUID();
  const second = crypto.randomUUID();
  const draft = crypto.randomUUID();
  const file = {
    id: "old",
    title: "Report",
    format: "PDF",
    created: "2026-01-01T10:00:00.010Z",
  };
  const newer = { ...file, id: "new", created: "2026-01-01T10:00:00.100Z" };
  const note = (
    id: string,
  ): { id: string; title: string; entityType: string } => ({
    id,
    title: id,
    entityType: "note",
  });
  const requests: unknown[] = [];
  await render(async (_, init) => {
    if (init?.method !== "POST")
      return Response.json({
        copies: [
          {
            ticket: crypto.randomUUID(),
            older: { ...file, id: "unused", title: "Unused" },
            newer: { ...newer, id: "kept", title: "Kept" },
          },
        ],
        attempts: [],
        more: false,
        protected: [
          {
            file,
            uses: ["a", "b", "c", "d", "e"].map(note),
            moreTicket: first,
          },
          {
            file: { ...file, id: "other", title: "Minutes" },
            uses: [note("other")],
          },
        ],
      });
    requests.push(JSON.parse(String(init.body)));
    return Response.json(
      requests.length === 1
        ? {
            file,
            newer,
            uses: [
              {
                entityType: "social-post",
                id: "launch",
                title: "Launch",
                replaceTicket: draft,
              },
            ],
            moreTicket: second,
          }
        : { file, uses: [note("z")] },
    );
  });
  const select = container.querySelector<HTMLInputElement>("input");
  if (!select) throw new Error("Missing selection");
  await click(select);
  await click(button("See where used"));
  const load = button("Show more uses");
  expect(load.getAttribute("aria-label")).toContain("Report");
  load.focus();
  await click(load);
  expect(document.activeElement?.textContent).toContain("Launch");
  await click(button("Show more uses"));
  await click(button("Hide uses"));
  await click(button("See where used"));
  expect(select.checked).toBe(true);
  expect(container.textContent).not.toContain("Show more uses");
  expect(
    [...container.querySelectorAll("li a")].map((a) => a.textContent),
  ).toEqual(
    ["a", "b", "c", "d", "e", "Launch", "z", "other"].map(
      (title) => `${title} ↗`,
    ),
  );
  await click(button("Use newer copy"));
  const dialog = document.querySelector('[role="alertdialog"]');
  expect(dialog?.textContent).toContain("Report (old)");
  expect(dialog?.textContent).toContain("Report (new)");
  await click(button("Cancel"));
  expect(requests).toEqual([
    { action: "more-uses", ticket: first },
    { action: "more-uses", ticket: second },
  ]);
});

it("ignores a cancelled page, retries a failed read and offers refresh for an expired review", async () => {
  const ticket = crypto.randomUUID();
  const file = {
    id: "v1",
    title: "Report",
    format: "PDF",
    created: "2026-01-01T10:00:00Z",
  };
  const pending = Promise.withResolvers<Response>();
  let reads = 0;
  let loads = 0;
  await render(async (_, init) => {
    if (init?.method !== "POST") {
      reads++;
      return Response.json({
        copies: [],
        attempts: [],
        more: false,
        protected:
          reads === 1
            ? [
                {
                  file,
                  uses: [{ entityType: "note", id: "one", title: "First use" }],
                  moreTicket: ticket,
                },
              ]
            : [],
      });
    }
    loads++;
    if (loads === 1) return pending.promise;
    return Response.json(
      { error: "Private detail" },
      { status: loads === 2 ? 503 : 409 },
    );
  });
  await click(button("See where used"));
  await click(button("Show more uses"));
  await click(button("Loading uses"));
  expect(loads).toBe(1);
  await click(button("Hide uses"));
  await act(async () =>
    pending.resolve(
      Response.json({
        file,
        uses: [{ entityType: "note", id: "late", title: "Stale use" }],
      }),
    ),
  );
  await click(button("See where used"));
  expect(container.textContent).not.toContain("Stale use");
  await click(button("Show more uses"));
  expect(container.textContent).toContain("Couldn’t check more uses");
  expect(container.textContent).toContain("First use");
  expect(container.textContent).not.toContain("Private detail");
  await click(button("Show more uses"));
  expect(container.textContent).toContain("out of date");
  await click(button("Refresh cleanup"));
  expect(reads).toBe(2);
  expect(container.textContent).toContain("Nothing to clean up");
});

it("compares both attachments and updates only the selected draft after confirmation", async () => {
  const ticket = crypto.randomUUID();
  const file = {
    id: "v1",
    title: "Report",
    format: "PDF",
    created: "2026-01-01T10:00:00Z",
  };
  const newer = { ...file, id: "v2", created: "2026-01-01T10:00:01Z" };
  const sent: unknown[] = [];
  await render(async (_, init) => {
    if (init?.method === "POST") {
      sent.push(JSON.parse(String(init.body)));
      return Response.json({ status: "updated" });
    }
    return Response.json({
      copies: [],
      attempts: [],
      more: false,
      protected: [
        {
          file,
          newer,
          uses: [
            { entityType: "social-post", id: "live", title: "Published" },
            {
              entityType: "social-post",
              id: "launch",
              title: "Launch",
              replaceTicket: ticket,
            },
          ],
        },
      ],
    });
  });
  await click(button("See where used"));
  expect(
    container.querySelectorAll('[aria-label^="Use newer copy"]').length,
  ).toBe(1);
  const trigger = button("Use newer copy");
  await click(trigger);
  const dialog = document.querySelector('[role="alertdialog"]');
  expect(dialog?.textContent).toContain("Launch (launch)");
  expect(dialog?.textContent).toContain("Both files stay");
  expect(
    [...document.querySelectorAll('[role="alertdialog"] a')].map((a) =>
      a.getAttribute("href"),
    ),
  ).toEqual(["/studio/documents?id=v1", "/studio/documents?id=v2"]);
  await click(button("Cancel"));
  await expectFocusAfterClose(trigger);
  expect(sent).toEqual([]);
  await click(trigger);
  await click(button("Update draft"));
  expect(sent).toEqual([
    { action: "replace-attachment", ticket, confirmed: true },
  ]);
  expect(container.textContent).toContain("Updated Launch (launch)");
});

it("keeps retry and removal exclusive and ignores a cancelled preview that arrives late", async () => {
  const ticket = crypto.randomUUID();
  const pending = Promise.withResolvers<Response>();
  const sent: unknown[] = [];
  await render(async (_, init) => {
    if (init?.method !== "POST")
      return Response.json({
        copies: [],
        protected: [],
        more: false,
        attempts: [
          {
            ticket,
            title: "Draft",
            type: "Refined note",
            failedAt: Date.now(),
            retryable: true,
          },
        ],
      });
    sent.push(JSON.parse(String(init.body)));
    if (sent.length === 1) return pending.promise;
    if (sent.length === 2)
      return Response.json({
        summary: "Refine again?",
        preview: "Current notes",
      });
    return Response.json({ status: "queued" });
  });
  await click(button("Review attempts"));
  const retry = button("Retry");
  const remove = button("Remove entry");
  await click(retry);
  await click(remove);
  expect(document.querySelectorAll('[role="alertdialog"]')).toHaveLength(1);
  expect(document.body.textContent).toContain("Checking the original request");
  expect(document.body.textContent).not.toContain("Queue retry");
  await act(async () =>
    document.activeElement?.dispatchEvent(
      new KeyboardEvent("keydown", { key: "Escape", bubbles: true }),
    ),
  );
  await expectFocusAfterClose(retry);
  await click(remove);
  await act(async () =>
    pending.resolve(
      Response.json({ summary: "Stale preview", preview: "Previous notes" }),
    ),
  );
  expect(document.querySelectorAll('[role="alertdialog"]')).toHaveLength(1);
  expect(document.body.textContent).toContain("Remove this empty entry?");
  expect(document.body.textContent).not.toContain("Stale preview");
  await click(button("Cancel"));
  await expectFocusAfterClose(remove);
  expect(sent).toEqual([{ action: "review-retry", ticket }]);
  await click(retry);
  expect(document.body.textContent).toContain("Current notes");
  expect(document.body.textContent).toContain("AI charges");
  await click(button("Queue retry"));
  expect(sent).toEqual([
    { action: "review-retry", ticket },
    { action: "review-retry", ticket },
    { action: "retry", ticket, confirmed: true },
  ]);
  expect(container.textContent).toContain("Retry queued");
});
