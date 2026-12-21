import { recordVisualCapture, screenshot } from "./capture";
import {
  clickSelector,
  evaluatePage,
  evaluatePageWith,
  fillLabel,
  pressKey,
  waitForPage,
  waitForSelector,
  waitForText,
  waitForVisualStability,
} from "./page";

/**
 * Scroll the writing to its end and keep it there until its height has held
 * for three frames. When focus leaves the writing, the cursor's line is drawn
 * again without its Markdown and the writing gets shorter; CodeMirror then
 * re-anchors the scroll, landing at the end or a line short of it depending
 * on when it measures.
 */
async function scrollWritingToEnd(page: Bun.WebView): Promise<void> {
  await evaluatePage(page, async () => {
    const scroller = document.querySelector<HTMLElement>(".cm-scroller");
    if (!scroller) throw new Error("No writing to scroll");
    const frame = (): Promise<void> =>
      new Promise((resolve) => requestAnimationFrame(() => resolve()));
    const settle = async (
      last: number,
      steady: number,
      left: number,
    ): Promise<void> => {
      scroller.scrollTop = scroller.scrollHeight;
      await frame();
      const now = scroller.scrollHeight;
      if (now === last && steady >= 2) return;
      if (left === 0) throw new Error("The writing never settled at its end");
      await settle(now, now === last ? steady + 1 : 0, left - 1);
    };
    await settle(scroller.scrollHeight, 0, 120);
  });
}

/**
 * The bar's link button opens Link to: searching finds an entry, and
 * choosing it writes [[type/id|words]], drawn as a link to that entry; undo
 * takes it out again.
 */
export async function verifyLinkPicker(
  page: Bun.WebView,
  capture: string,
): Promise<void> {
  // A link shows as its Markdown on the cursor's line, drawn elsewhere.
  const raw = "[[post/field-notes|Field notes from the rhizome]]";
  const links = (): Promise<number> =>
    evaluatePageWith(
      page,
      (markdown) =>
        (document.querySelector(".cm-content")?.textContent ?? "").split(
          markdown,
        ).length -
        1 +
        document.querySelectorAll('[data-wiki-target="post/field-notes"]')
          .length,
      raw,
    );
  if ((await links()) !== 0)
    throw new Error("The fixture writing must not link the entry yet");
  await evaluatePage(page, () => {
    document
      .querySelector<HTMLElement>('.cm-content[aria-label="Writing"]')
      ?.focus();
  });
  // Focus leaves the writing wherever it last scrolled; the capture reads
  // its end, where the picker opens.
  await evaluatePage(page, () => {
    const scroller = document.querySelector<HTMLElement>(".cm-scroller");
    if (scroller) scroller.scrollTop = scroller.scrollHeight;
  });
  await waitForVisualStability(page);
  await clickSelector(
    page,
    '[role="toolbar"][aria-label="Formatting"] button[aria-label="Link"]',
  );
  await waitForSelector(page, '[data-link-picker] input[aria-label="Link to"]');
  await fillLabel(page, "Link to", "field");
  await waitForText(page, "Field notes from the rhizome");
  // The search has taken focus from the writing; once its line is drawn
  // again, settle the writing at its end so the capture is one picture.
  await waitForPage("the writing has let go of focus", () =>
    evaluatePage(
      page,
      () => document.querySelector(".cm-editor.cm-focused") === null,
    ),
  );
  await scrollWritingToEnd(page);
  await waitForVisualStability(page);
  await recordVisualCapture(
    `studio-editor-link-picker-${capture}.png`,
    await screenshot(page),
  );
  await pressKey(page, {
    key: "Enter",
    code: "Enter",
    windowsVirtualKeyCode: 13,
  });
  // Written in the one full form, on the line the cursor is on.
  await waitForPage("the chosen entry is linked in the writing", () =>
    evaluatePageWith(
      page,
      (markdown) =>
        (document.querySelector(".cm-content")?.textContent ?? "").includes(
          markdown,
        ),
      raw,
    ),
  );
  // Off the cursor's line, it is drawn as its words, naming the entry.
  await pressKey(page, {
    key: "Home",
    code: "Home",
    windowsVirtualKeyCode: 36,
    modifiers: 2,
  });
  await waitForSelector(page, '[data-wiki-target="post/field-notes"]');
  for (const _step of [1, 2]) {
    if ((await links()) === 0) break;
    await pressKey(page, {
      key: "z",
      code: "KeyZ",
      windowsVirtualKeyCode: 90,
      modifiers: 2,
    });
  }
  if ((await links()) !== 0)
    throw new Error("Undo must take the added link out again");
}

/**
 * The bar's image button opens Add an image: the brain's recent images and
 * upload. Choosing one draws it in the writing; undo takes it out again.
 */
export async function verifyImagePicker(
  page: Bun.WebView,
  capture: string,
): Promise<void> {
  const images = (): Promise<number> =>
    evaluatePage(
      page,
      () => document.querySelectorAll(".cm-live-image").length,
    );
  const before = await images();
  await evaluatePage(page, () => {
    document
      .querySelector<HTMLElement>('.cm-content[aria-label="Writing"]')
      ?.focus();
  });
  await clickSelector(
    page,
    '[role="toolbar"][aria-label="Formatting"] button[aria-label="Image"]',
  );
  await waitForSelector(page, "[data-body-image-picker] ul button");
  await waitForText(page, "Upload from this device");
  // Each recent image draws its thumbnail from bytes fetched after the
  // picker opens: capture once every one has drawn, not as the grid appears.
  await waitForPage("every recent image has drawn its thumbnail", () =>
    evaluatePage(page, () => {
      const thumbs = document.querySelectorAll(
        "[data-body-image-picker] ul button",
      );
      const drawn = Array.from(
        document.querySelectorAll<HTMLImageElement>(
          "[data-body-image-picker] ul img",
        ),
      ).filter((image) => image.complete && image.naturalWidth > 0);
      return thumbs.length > 0 && drawn.length === thumbs.length;
    }),
  );
  await waitForVisualStability(page);
  await recordVisualCapture(
    `studio-editor-image-picker-${capture}.png`,
    await screenshot(page),
  );
  await clickSelector(page, "[data-body-image-picker] ul button");
  await waitForPage(
    "the chosen image is drawn in the writing",
    async () => (await images()) === before + 1,
  );
  for (const _step of [1, 2]) {
    if ((await images()) === before) break;
    await pressKey(page, {
      key: "z",
      code: "KeyZ",
      windowsVirtualKeyCode: 90,
      modifiers: 2,
    });
  }
  if ((await images()) !== before)
    throw new Error("Undo must take the added image out again");
}
