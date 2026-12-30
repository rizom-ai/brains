/** @jsxImportSource react */
import { installDomGlobals, type RestoreGlobals } from "@brains/test-utils";
import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import { Window } from "happy-dom";
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { renderToStaticMarkup } from "react-dom/server";
import type { LifecycleStepRequest, LifecycleStepResult } from "./api";
import type { EntryLifecycle } from "./lifecycle-actions";
import {
  LifecycleActions,
  StepConfirmationDialog,
  stepRequest,
} from "./lifecycle-actions";

const lifecycle: EntryLifecycle = {
  field: "status",
  initial: "draft",
  states: [
    { id: "draft", label: "Draft" },
    { id: "queued", label: "Queued", tone: "warn" },
    { id: "published", label: "Published", tone: "good" },
    { id: "failed", label: "Failed", tone: "error", aside: true },
  ],
  steps: [
    { action: "queue", label: "Add to queue", from: ["draft"], to: "queued" },
    {
      action: "remove",
      label: "Remove from queue",
      from: ["queued"],
      to: "draft",
    },
    { action: "retry", label: "Retry", from: ["failed"], to: "queued" },
    {
      action: "publish",
      label: "Publish now",
      from: ["draft", "queued", "failed"],
      to: "published",
      primary: true,
      confirms: true,
    },
  ],
};

const render = (
  state: string,
  extra: {
    unsaved?: boolean;
    missing?: string[];
    needsPublicAccess?: boolean;
  } = {},
): string =>
  renderToStaticMarkup(
    createElement(LifecycleActions, {
      entityType: "post",
      entityId: "field-notes",
      title: "Field notes",
      lifecycle,
      state,
      unsaved: extra.unsaved ?? false,
      missing: extra.missing,
      needsPublicAccess: extra.needsPublicAccess ?? false,
      onStep: async () => ({ success: true as const }),
    }),
  );

const text = (html: string): string => html.replace(/<[^>]+>/g, " ");

describe("an entry's lifecycle", () => {
  it("sends a confirmed step back with what the operator confirmed", () => {
    const drop = { action: "drop", label: "Drop", asks: "Drop this card?" };
    expect(stepRequest("action-item", "c1", drop)).toEqual({
      entityType: "action-item",
      entityId: "c1",
      step: drop,
    });
    // A fixed question has no token: the confirmation is the answer itself.
    expect(stepRequest("action-item", "c1", drop, { token: "" })).toEqual({
      entityType: "action-item",
      entityId: "c1",
      step: drop,
      confirmed: true,
    });
    expect(
      stepRequest(
        "post",
        "p1",
        { action: "publish", label: "Publish now", confirms: true },
        { token: "token-1" },
      ),
    ).toMatchObject({ confirmed: true, confirmationToken: "token-1" });
  });

  it("draws its path, with the entry's state marked", () => {
    const html = render("queued");
    expect(html).toContain('aria-label="Draft, Queued, Published"');
    expect(html).toMatch(
      /<li[^>]*aria-current="step"[^>]*>(?:(?!<\/li>).)*Queued/,
    );
    expect(text(html)).not.toContain("Failed");
  });

  it("shows a state off the path only while the entry is in it", () => {
    expect(text(render("failed"))).toContain("Failed");
  });

  it("offers the steps open from the entry's state, in declared order", () => {
    const buttons = (html: string): string[] =>
      [...html.matchAll(/<button[^>]*>([^<]*)<\/button>/g)].map(
        (match) => match[1] ?? "",
      );
    expect(buttons(render("draft"))).toEqual(["Add to queue", "Publish now"]);
    expect(buttons(render("queued"))).toEqual([
      "Remove from queue",
      "Publish now",
    ]);
    expect(buttons(render("failed"))).toEqual(["Retry", "Publish now"]);
    expect(buttons(render("published"))).toEqual([]);
  });

  it("names what the entry still needs before it can move on", () => {
    const html = render("draft", { missing: ["excerpt", "author"] });
    expect(html).toContain("Add excerpt and author before publishing.");
    expect(html.match(/<button[^>]*disabled/g)).toHaveLength(2);
  });

  it("blocks publication and retry without blocking a return to drafts", () => {
    for (const state of ["draft", "failed"]) {
      const html = render(state, { needsPublicAccess: true });
      expect(html).toContain("Only public entries can be published.");
      expect(html.match(/<button[^>]*disabled/g)).toHaveLength(2);
    }
    const queued = render("queued", { needsPublicAccess: true });
    expect(queued).toMatch(/<button(?![^>]*disabled)[^>]*>Remove from queue/);
    expect(queued).toMatch(/<button[^>]*disabled[^>]*>Publish now/);
  });

  it("waits for unsaved changes to be saved", () => {
    const html = render("draft", { unsaved: true });
    expect(html).toContain("Save changes before moving it on.");
    expect(html.match(/<button[^>]*disabled/g)).toHaveLength(2);
  });

  it("replaces a spent confirmation with the failure and a way back to review", () => {
    const html = renderToStaticMarkup(
      <StepConfirmationDialog
        stepLabel="Publish now"
        title="Field notes"
        summary="Publish this?"
        confirming={false}
        error="The entry changed."
        onCancel={() => {}}
        onConfirm={() => {}}
      />,
    );
    expect(html).toContain('role="alertdialog"');
    expect(html).toContain('role="alert"');
    expect(text(html)).toContain("The entry changed.");
    expect(html).toContain(">Review again<");
    expect(html).not.toContain(">Confirm<");
  });

  it("asks before a step that needs a confirmation, with what it will do", () => {
    const html = renderToStaticMarkup(
      createElement(StepConfirmationDialog, {
        stepLabel: "Publish now",
        title: "Field notes",
        summary: "This will publish post:field-notes publicly.",
        confirming: false,
        onCancel: () => {},
        onConfirm: () => {},
      }),
    );
    expect(html).toContain('role="alertdialog"');
    expect(html).toContain("Publish now: Field notes?");
    expect(html).toContain("publicly");
    expect(html).toContain(">Confirm<");
  });
});

describe("taking a step", () => {
  let restoreGlobals: RestoreGlobals;
  let windowInstance: Window;
  let root: Root;
  let requests: LifecycleStepRequest[];
  let answer: ReturnType<typeof Promise.withResolvers<LifecycleStepResult>>;
  let reading: ReturnType<typeof Promise.withResolvers<void>>;

  beforeEach(async () => {
    windowInstance = new Window({ url: "http://brain.test/studio" });
    restoreGlobals = installDomGlobals(windowInstance, {
      Event: windowInstance.Event,
      CustomEvent: windowInstance.CustomEvent,
      NodeFilter: windowInstance.NodeFilter,
      HTMLInputElement: windowInstance.HTMLInputElement,
      MutationObserver: windowInstance.MutationObserver,
      getComputedStyle: windowInstance.getComputedStyle.bind(windowInstance),
    });
    requests = [];
    const page = document.createElement("div");
    document.body.append(page);
    root = createRoot(page);
    await act(async () =>
      root.render(
        <LifecycleActions
          entityType="post"
          entityId="field-notes"
          title="Field notes"
          lifecycle={lifecycle}
          state="draft"
          unsaved={false}
          onStep={(request) => {
            requests.push(request);
            answer = Promise.withResolvers<LifecycleStepResult>();
            return answer.promise;
          }}
          onReview={() => {
            reading = Promise.withResolvers<void>();
            return reading.promise;
          }}
        />,
      ),
    );
  });
  afterEach(async () => {
    await act(async () => root.unmount());
    // A dialog gives the focus back a moment later.
    await act(async () => void (await Bun.sleep(1)));
    await windowInstance.happyDOM.abort();
    windowInstance.close();
    restoreGlobals();
  });
  const labels = (): string[] =>
    [...document.querySelectorAll("button")].map(
      ({ textContent, disabled }) =>
        `${textContent}${disabled ? " (off)" : ""}`,
    );
  const press = (label: string): Promise<void> =>
    act(async () => {
      const found = [...document.querySelectorAll("button")].find(
        (one) => one.textContent === label,
      );
      if (!found) throw new Error(`No ${label} in ${labels().join(", ")}`);
      found.click();
    });
  const alert = (): string | undefined =>
    document.querySelector('[role="alert"]')?.textContent;

  it("says which one is taken, why it failed, and lets it be taken again", async () => {
    await press("Add to queue");
    expect(labels()).toEqual(["Working… (off)", "Publish now (off)"]);
    await act(async () =>
      answer.resolve({ success: false, error: "The queue is closed." }),
    );
    expect(alert()).toContain("The queue is closed.");
    expect(document.querySelector('[role="alertdialog"]')).toBeNull();
    await press("Add to queue");
    expect(alert()).toBeUndefined();
    await act(async () => answer.resolve({ success: true }));
    expect(labels()).toEqual(["Add to queue", "Publish now"]);
    expect(alert()).toBeUndefined();
  });

  it("never gives a failed confirmation twice, and only reads to review it", async () => {
    await press("Publish now");
    await act(async () =>
      answer.resolve({
        needsConfirmation: true,
        summary: "This publishes it.",
        token: "token-1",
      }),
    );
    await press("Confirm");
    expect(labels()).toContain("Working… (off)");
    await act(async () => answer.reject(new Error("The entry changed.")));
    expect(alert()).toContain("The entry changed.");
    await press("Review again");
    // Until it is read, the failure stays and nothing can be pressed.
    expect(alert()).toContain("The entry changed.");
    expect(labels().filter((label) => !label.endsWith("(off)"))).toEqual([]);
    expect(labels()).toContain("Loading… (off)");
    await act(async () => reading.reject(new Error("Offline")));
    expect(alert()).toContain("Could not load the latest version. Offline");
    await press("Review again");
    await act(async () => reading.resolve());
    expect(document.querySelector('[role="alertdialog"]')).toBeNull();
    expect(requests.map(({ confirmationToken }) => confirmationToken)).toEqual([
      undefined,
      "token-1",
    ]);
  });
});
