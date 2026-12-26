/* @jsxImportSource react */
import { installDomGlobals } from "@brains/test-utils";
import { expect, it } from "bun:test";
import { Window } from "happy-dom";
import { act, createElement } from "react";
import { createRoot } from "react-dom/client";
import { StudioApi } from "./api";
import { StudioApiProvider } from "./studio-api-context";
import StudioCleanup from "./studio-cleanup";

it("starts unselected, compares, cancels and confirms only the reviewed selection", async () => {
  const browser = new Window({ url: "http://brain.test/studio" });
  const restore = installDomGlobals(browser, {
    Event: browser.Event,
    CustomEvent: browser.CustomEvent,
    MutationObserver: browser.MutationObserver,
    ResizeObserver: browser.ResizeObserver,
    requestAnimationFrame: browser.requestAnimationFrame.bind(browser),
    cancelAnimationFrame: browser.cancelAnimationFrame.bind(browser),
    getComputedStyle: browser.getComputedStyle.bind(browser),
  });
  const container = document.createElement("div");
  document.body.append(container);
  const root = createRoot(container);
  const sent: unknown[] = [];
  const ticket = crypto.randomUUID();
  const older = {
    id: "old",
    title: "Annual report",
    format: "PDF",
    created: "2026-01-10T10:00:00Z",
  };
  const newer = { ...older, id: "updated", created: "2026-02-10T10:00:00Z" };
  const api = new StudioApi({
    basePath: "/studio",
    fetch: async (input, init): Promise<Response> => {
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
                uses: [
                  { entityType: "note", id: "plan", title: "Initial plan" },
                ],
              },
            ]
          : [],
      });
    },
  });
  const button = (text: string): HTMLButtonElement => {
    const found = [...document.querySelectorAll("button")].find((b) =>
      b.textContent.includes(text),
    );
    if (!found)
      throw new Error(`Missing ${text}: ${document.body.textContent}`);
    return found;
  };
  const click = async (el: HTMLElement): Promise<void> =>
    act(async () => el.click());
  try {
    await act(async () =>
      root.render(
        createElement(
          StudioApiProvider,
          { api },
          createElement(StudioCleanup, { basePath: "/studio" }),
        ),
      ),
    );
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
    await click(button("Review removal"));
    expect(
      document.querySelector('[role="alertdialog"]')?.textContent,
    ).toContain("Annual report");
    await click(button("Cancel"));
    expect(sent).toEqual([]);
    expect(pick.checked).toBe(true);
    await click(button("Review removal"));
    await click(button("Remove 1 file"));
    expect(sent).toEqual([
      { action: "remove", tickets: [ticket], confirmed: true },
    ]);
    expect(container.textContent).toContain("Kept");
    expect(container.textContent).not.toContain("Review removal");
    await click(button("See where used"));
    expect(container.textContent).toContain("Initial plan");
  } finally {
    await act(async () => root.unmount());
    await browser.happyDOM.abort();
    browser.close();
    restore();
  }
});
