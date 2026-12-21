import type { VisualCase } from "./capture";
import {
  blurLabel,
  clickSelector,
  clickText,
  evaluatePage,
  evaluatePageWith,
  fillLabel,
  pressKey,
  waitForPage,
  waitForSelector,
  waitForText,
} from "./page";
import { pullUpPhoneDetails } from "./studio-editor-flows";

/**
 * A draft saves as it is typed: with saving on, a changed title saves by
 * itself, the fixture answers 409, and the reconcile card rises above the
 * save bar; comparing must keep the draft.
 */
export async function exerciseStudioConflict(page: Bun.WebView): Promise<void> {
  await evaluatePage(page, () => {
    document
      .querySelector("[data-studio-root]")
      ?.removeAttribute("data-studio-autosave");
  });
  if (await evaluatePage(page, () => innerWidth <= 640))
    await clickSelector(page, ".studio-chrome-page button");
  await fillLabel(page, "Title", "Notes from the rhizome, revised");
  await waitForSelector(page, "[data-studio-conflict]");
  await waitForText(page, "Not saved");
  await clickText(page, "button", "Compare changes");
  await waitForSelector(page, '[role="dialog"]');
  await waitForPage("latest conflict version loaded", () =>
    evaluatePage(page, () => {
      const fields = document.querySelectorAll<HTMLTextAreaElement>(
        '[role="dialog"] textarea',
      );
      return (
        fields.length === 2 &&
        fields[1]?.value.includes("Notes from the rhizome") === true
      );
    }),
  );
  await clickText(page, '[role="dialog"] button', "Use latest version");
  await waitForText(page, "Replace your local draft?");
  await clickText(page, "button", "Keep my draft");
  await clickSelector(page, '[role="dialog"] [aria-label="Close"]');
  await waitForPage("comparison closed without replacing draft", () =>
    evaluatePage(
      page,
      () =>
        !document.querySelector('[role="dialog"]') &&
        !!document.querySelector("[data-studio-conflict]"),
    ),
  );
  await evaluatePage(page, () => {
    const active = document.activeElement;
    if (
      !(active instanceof HTMLElement) ||
      active.textContent !== "Compare changes"
    )
      throw new Error("Comparison did not restore trigger focus");
    active.blur();
  });
}

/** Ctrl+S: a draft saves as it is typed, and this saves it now. */
async function saveNow(page: Bun.WebView): Promise<void> {
  await pressKey(page, {
    key: "s",
    code: "KeyS",
    windowsVirtualKeyCode: 83,
    modifiers: 2,
  });
}

/**
 * Two validation aspects in one frame: a server-rejected save (the fixture
 * 400s on "!!") pins the pipeline error line, then an emptied required title
 * pins the :user-invalid outline.
 */
export async function exerciseStudioInvalid({
  page,
  viewport,
}: VisualCase): Promise<void> {
  if (viewport.width <= 640) {
    await clickSelector(page, ".studio-chrome-page button");
    await waitForPage("phone title opens for editing", () =>
      evaluatePage(
        page,
        () =>
          document.activeElement?.matches('textarea[name="title"]') === true,
      ),
    );
  }
  await fillLabel(page, "Title", "Notes from the rhizome!!");
  if (viewport.width <= 640) await showPhoneWriting(page);
  await saveNow(page);
  await waitForSelector(page, '[aria-invalid="true"]');
  await evaluatePage(page, () => {
    const input = document.querySelector<HTMLInputElement>(
      '[aria-invalid="true"]',
    );
    if (
      !input ||
      document.activeElement !== input ||
      !input.value.endsWith("!!")
    )
      throw new Error(
        "Server validation must focus the rejected field without changing its draft",
      );
    const rect = input.getBoundingClientRect();
    if (
      document.elementFromPoint(
        rect.x + rect.width / 2,
        rect.y + rect.height / 2,
      ) !== input
    )
      throw new Error(
        "The rejected title must be tappable without closing Details",
      );
    if (
      !document
        .getElementById(input.getAttribute("aria-describedby") ?? "")
        ?.textContent.includes("Title may not contain")
    )
      throw new Error("Field error has no accessible description");
  });
  await fillLabel(page, "Title", "");
  if (viewport.width <= 640) {
    await showPhoneWriting(page);
    await saveNow(page);
    // The title is the heading, in view on every pane: validation focuses it
    // where it is instead of switching to Properties.
    await waitForPage("native validation focuses the heading title", () =>
      evaluatePage(
        page,
        () =>
          document.activeElement instanceof HTMLTextAreaElement &&
          document.activeElement.name === "title" &&
          !document.activeElement.validity.valid &&
          document.querySelector('[data-mobile-pane="write"]') !== null,
      ),
    );
  }
  await blurLabel(page, "Title");
  await waitForPage("invalid title field", () =>
    page.evaluate<boolean>(
      'document.querySelector(":is([data-studio-field] input, [name=title]):user-invalid") !== null',
    ),
  );
}

/** Exercises explicit recovery before leaving a second upload pending. */
export async function exerciseStudioUpload({
  page,
  viewport,
}: VisualCase): Promise<void> {
  // A phone opens on the writing; a cover is added from Properties.
  if (viewport.width <= 640) {
    await pullUpPhoneDetails(page);
  }
  for (const name of ["retry-cover.png", "verdigris-board.png"]) {
    const selected = await evaluatePageWith(
      page,
      async ({ selector, url, name, mediaType }) => {
        const input = document.querySelector(selector);
        if (!(input instanceof HTMLInputElement)) return false;
        const response = await fetch(url);
        const file = new File([await response.arrayBuffer()], name, {
          type: mediaType,
        });
        const transfer = new DataTransfer();
        transfer.items.add(file);
        input.files = transfer.files;
        input.dispatchEvent(new Event("input", { bubbles: true }));
        input.dispatchEvent(new Event("change", { bubbles: true }));
        return true;
      },
      {
        selector: '[data-studio-field="image"] input[type="file"]',
        url: "/fixture/verdigris.png",
        name,
        mediaType: "image/png",
      },
    );
    if (!selected) throw new Error("Could not select Studio upload input");
    if (name === "retry-cover.png") {
      await waitForText(page, "Fixture upload interrupted");
      await clickText(
        page,
        '[data-studio-field="image"] button',
        "Retry upload",
      );
      await waitForText(page, "It stays once the entry is saved");
      // The recovered image is chosen: the field offers Change, not its id.
      await waitForPage("the recovered image is chosen", () =>
        evaluatePage(page, () =>
          Array.from(
            document.querySelectorAll('[data-studio-field="image"] button'),
          ).some((button) => button.textContent.trim() === "Change"),
        ),
      );
    } else {
      await waitForText(page, "Uploading verdigris-board.png");
      await evaluatePage(page, () => {
        const status = document.querySelector(
          '[data-studio-field="image"] [role="status"]',
        );
        status?.scrollIntoView({ block: "nearest" });
      });
    }
  }
}

/** A phone shows the writing: Details, if pulled up, goes back down. */
async function showPhoneWriting(page: Bun.WebView): Promise<void> {
  await evaluatePage(page, () => {
    if (document.querySelector('[data-mobile-pane="details"]'))
      document.querySelector<HTMLElement>(".studio-details-toggle")?.click();
  });
  await waitForSelector(page, '[data-mobile-pane="write"]');
}
