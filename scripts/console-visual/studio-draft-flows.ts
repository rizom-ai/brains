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

/** Review a Home question both ways without ever pressing Send or Save. */
export async function verifyHomeDraft(page: Bun.WebView): Promise<void> {
  const prompt = "Write something down, or ask your brain";
  const question = "When does the Lantern project meet?";
  await fillLabel(page, prompt, question);
  await waitForText(page, "Everyone can read this note once you save it.");
  await waitForText(page, "Choose Restricted for admins only.");
  await waitForText(page, "This draft stays in this tab");
  await waitForText(page, "Ask in Chat can sync a copy to your account");
  await evaluatePage(page, () => {
    const root = document.querySelector("[data-home-composer]");
    const notice = root
      ?.querySelector("textarea")
      ?.getAttribute("aria-describedby");
    const ask = root?.querySelector("button[aria-keyshortcuts]");
    if (
      !notice ||
      ask?.getAttribute("aria-describedby") !== notice ||
      !document.getElementById(notice)?.textContent.includes("can sync a copy")
    ) {
      throw Error("Home and Ask in Chat must describe draft sync");
    }
    const field = document.querySelector<HTMLSelectElement>(
      "[data-home-composer] select",
    );
    if (field?.value !== "public") throw Error("Missing public default");
    field.value = "restricted";
    field.dispatchEvent(new Event("change", { bubbles: true }));
  });
  await waitForText(page, "Only admins can read this note.");
  let parked = false;
  for (const action of ["New chat", "Ask in Chat", "New chat", "shortcut"]) {
    const text = action === "shortcut" ? "Which weekday?" : question;
    if (action === "shortcut") {
      await fillLabel(page, prompt, text);
      await evaluatePage(page, () =>
        document
          .querySelector<HTMLTextAreaElement>("[data-home-composer] textarea")
          ?.focus(),
      );
      await pressKey(page, {
        key: "Enter",
        code: "Enter",
        windowsVirtualKeyCode: 13,
        modifiers: 2,
      });
    } else {
      await clickText(
        page,
        action === "New chat"
          ? "[data-studio-ask]"
          : "[data-home-composer] button",
        action,
      );
    }
    const expected = action === "New chat" ? "" : text;
    await waitForPage(`${action} focuses the intended draft`, () =>
      evaluatePageWith(
        page,
        (value) => {
          const field = document.querySelector<HTMLTextAreaElement>(
            'textarea[aria-label="Message"]',
          );
          return field?.value === value && document.activeElement === field;
        },
        expected,
      ),
    );
    await waitForSelector(page, 'button[aria-label="Send message"]');
    if (action === "New chat" && parked) {
      await clickText(page, "button", "Resume draft");
      await waitForPage("New chat keeps the earlier draft available", () =>
        evaluatePageWith(
          page,
          (value) =>
            document.querySelector<HTMLTextAreaElement>(
              'textarea[aria-label="Message"]',
            )?.value === value,
          question,
        ),
      );
    }
    if (expected) parked = true;
    await evaluatePageWith(
      page,
      (value) => {
        if (
          [
            location.href,
            JSON.stringify(history.state),
            JSON.stringify(localStorage),
            JSON.stringify(sessionStorage),
          ].some((stored) => stored.includes(value))
        )
          throw Error("Private draft leaked into browser history or storage");
        history.back();
      },
      text,
    );
    if (parked) {
      await waitForSelector(page, "#chat-navigation-title");
      await waitForText(page, "Its text can also sync to your account.");
      await clickText(
        page,
        '[role="dialog"] button, [role="alertdialog"] button',
        "Leave",
      );
    }
    await waitForPage("Home kept the question and audience", () =>
      evaluatePageWith(
        page,
        (value) =>
          document.querySelector<HTMLTextAreaElement>(
            "[data-home-composer] textarea",
          )?.value === value &&
          document.querySelector<HTMLSelectElement>(
            "[data-home-composer] select",
          )?.value === "restricted",
        text,
      ),
    );
  }
}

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
  await evaluatePage(page, () => {
    const actions = [
      ...document.querySelectorAll("[data-studio-conflict] button"),
    ];
    const primary = actions.filter((item) =>
      item.matches('[data-variant="primary"], [data-variant="default"]'),
    );
    if (
      primary.length !== 1 ||
      primary[0]?.textContent.trim() !== "Compare changes" ||
      !actions.some(
        (item) => item.textContent.trim() === "Replace my draft with latest…",
      )
    )
      throw Error(
        "Comparison must lead, and replacement must name the draft at risk",
      );
  });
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
  await clickText(
    page,
    '[role="dialog"] button',
    "Replace my draft with latest…",
  );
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
    if (innerWidth <= 640) return;
    const card = document.querySelector("[data-studio-conflict]");
    const properties = document.querySelector("[data-studio-properties]");
    const series = properties?.querySelector("select");
    if (!card || !properties || !series)
      throw Error("Missing Series field or conflict");
    const top = properties.scrollTop;
    series.focus();
    const box = series.getBoundingClientRect();
    if (
      document.activeElement !== series ||
      box.top < properties.getBoundingClientRect().top ||
      box.bottom > card.getBoundingClientRect().top
    )
      throw Error("The conflict card covers the focused Series field");
    series.blur();
    properties.scrollTop = top;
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
  await evaluatePage(page, () => {
    const bar = document.querySelector("[data-studio-save-bar]");
    if (
      !bar?.textContent.includes("Your edits are still here.") ||
      bar.querySelector("details, [data-studio-save-state]") ||
      document.querySelector(".studio-editor-head-save-status")
    )
      throw Error(
        "One field error needs one summary without a second save warning",
      );
    bar.querySelector<HTMLButtonElement>("button")?.focus();
  });
  await clickText(page, "[data-studio-save-bar] button", "Review field");
  await waitForPage("the summary returns focus to the rejected title", () =>
    evaluatePage(
      page,
      () =>
        document.activeElement?.matches(
          'textarea[name="title"][aria-invalid="true"]',
        ) === true,
    ),
  );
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
