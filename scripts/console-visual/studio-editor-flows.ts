import { isRecord } from "@brains/utils/is-record";
import { systemFixtures } from "../fixtures/studio-system";
import {
  type VisualCase,
  auditAccessibility,
  recordVisualCapture,
  saveArtifactScreenshot,
  screenshot,
  settleVisualCapture,
} from "./capture";
import type { FixtureServerState } from "./fixture-routes";
import {
  ESCAPE_KEY,
  blurLabel,
  clickSelector,
  clickText,
  elementBounds,
  evaluatePage,
  evaluatePageWith,
  fillLabel,
  pointerDownSelector,
  pressKey,
  runPageChecks,
  waitForPage,
  waitForSelector,
  waitForText,
  waitForVisualStability,
} from "./page";
import { verifyNativeDateFits } from "./studio-checks";

const studioSaveSelector = ".studio-editor-head-save";

/** Phone System editors show their Markdown and back without hiding Properties. */
export async function exerciseSystemBodyModes(
  page: Bun.WebView,
): Promise<void> {
  for (const mode of ["markdown", "write"] as const) {
    await showBodyMode(page, mode);
    if (!(await elementBounds(page, "[data-studio-properties]")))
      throw new Error("Body view changes must not hide System Properties");
  }
  await evaluatePage(page, () => {
    const content = document.querySelector<HTMLElement>(
      "[data-studio-editor-content]",
    );
    if (content) content.scrollTop = 0;
  });
}

/**
 * Opens the delete confirmation from the document's ••• menu, which sits
 * beside its save at every width.
 */
export async function exerciseStudioDelete({
  page,
}: VisualCase): Promise<void> {
  await pointerDownSelector(page, 'button[aria-label="More document actions"]');
  await clickText(page, '[role="menuitem"]', "Delete entry");
  await waitForSelector(page, ".delete-modal");
}

/**
 * The editor's manuscript: highlighted, readable code that copies cleanly,
 * keyboard-scrollable overflow, and sync details on every viewport.
 */
/**
 * An open entry folds the navigation to its rail. Browsing an area opens it
 * without leaving the entry, and the fold control ends the browse.
 */
async function verifyEditorFocus(page: Bun.WebView): Promise<void> {
  const railWidth = (width: number): Promise<boolean> =>
    page.evaluate<boolean>(
      `Math.round(document.querySelector(".rail").getBoundingClientRect().width) === ${width}`,
    );
  await waitForPage(
    "an open entry folds the navigation",
    async () =>
      (await railWidth(68)) &&
      !(await page.evaluate<boolean>(
        'Boolean(document.querySelector(".studio-leaf-rail"))',
      )),
  );
  const entryPath = await page.evaluate<string>("location.pathname");
  await clickText(page, ".studio-area-link", "Publish");
  await waitForPage("browsing opens the navigation", () => railWidth(232));
  if ((await page.evaluate<string>("location.pathname")) !== entryPath)
    throw new Error("Browsing Publish left the open entry");
  await clickSelector(page, ".studio-navigation-collapse");
  await waitForPage("the fold control ends the browse", () => railWidth(68));
}

export async function exerciseStudioEditor({
  page,
  viewport,
  climate,
}: VisualCase): Promise<void> {
  if (viewport.width > 900) await verifyEditorFocus(page);
  if (viewport.width <= 640) {
    await evaluatePage(page, () => {
      const dock = document.querySelector("[data-studio-save-bar]");
      const pane = document
        .querySelector(".cm-scroller")
        ?.getBoundingClientRect();
      if (
        !dock?.querySelector("[data-markdown-toggle]") ||
        !dock.textContent.includes("words")
      )
        throw Error("Phone editor must keep the count and Markdown together");
      if (
        dock.querySelector("[data-studio-save-state]") ||
        !pane ||
        pane.top > 57 ||
        pane.bottom < dock.getBoundingClientRect().top - 1
      )
        throw Error(
          "The saved writing must use the space between both phone bars",
        );
    });
  }
  // An entry opens on the writing, drawn as it reads.
  await verifyLivePreview(
    page,
    `${viewport.width}x${viewport.height}-${climate}`,
  );
  await waitForVisualStability(page);
  await evaluatePage(page, () => {
    const content = document.querySelector<HTMLElement>(
      "[data-studio-editor-content], .cm-scroller",
    );
    if (content) content.scrollTop = 0;
    (document.activeElement as HTMLElement | null)?.blur();
    // The editor pins its frame; nothing above it should stay scrolled.
    window.scrollTo(0, 0);
    document.scrollingElement?.scrollTo(0, 0);
  });
  await saveArtifactScreenshot(
    page,
    `studio-markdown-${viewport.width}x${viewport.height}-${climate}.png`,
  );
  if (viewport.width <= 640) {
    await pullUpPhoneDetails(page);
  }
  await clickText(page, "summary", "Sync details");
  await evaluatePage(page, () => {
    const stations = [
      ...document.querySelectorAll<HTMLElement>("[data-studio-station]"),
    ];
    if (
      stations.length === 0 ||
      stations.some((station) => station.getBoundingClientRect().height === 0)
    )
      throw new Error("Sync diagnostics must remain visible on every viewport");
  });
  await clickText(page, "summary", "Sync details");
  // On a phone the capture shows the writing: Details goes back down.
  if (viewport.width <= 640)
    await clickText(page, "[data-studio-details-sheet] button", "Done");
}

// Page checks: serialized into the page, so each is self-contained.

function liveWritingDrawn(): void {
  const writing = document.querySelector('.cm-content[aria-label="Writing"]');
  if (!writing) throw new Error("The editor must open on the writing");
  const text = writing.textContent;
  if (text.includes("](https") || text.includes("## Responsive"))
    throw new Error("Live preview left Markdown marks in the writing");
  if (document.querySelectorAll(".cm-live-bullet").length < 3)
    throw new Error("Live preview must draw bullets");
  if (!document.querySelector(".cm-live-quote"))
    throw new Error("Live preview must draw the quote");
  if (document.querySelector(".cm-live-link")?.textContent !== "field notes")
    throw new Error("Live preview must draw the link as its words");
  const table = document.querySelector(".cm-live-table th");
  if (table?.textContent !== "Surface")
    throw new Error("Live preview must draw the table");
  const code = [...document.querySelectorAll(".cm-live-code span")];
  const line = document.querySelector(".cm-live-code");
  if (
    !line ||
    !code.some(
      (span) => getComputedStyle(span).color !== getComputedStyle(line).color,
    )
  )
    throw new Error("Code in the writing lost its highlighting");
}

function liveCodeContrast(): void {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 1;
  const context = canvas.getContext("2d", { willReadFrequently: true });
  if (!context) throw new Error("Cannot measure syntax contrast");
  const luminance = (pixel: Uint8ClampedArray): number => {
    const linear = (index: number): number => {
      const value = (pixel[index] ?? 0) / 255;
      return value <= 0.04045
        ? value / 12.92
        : ((value + 0.055) / 1.055) ** 2.4;
    };
    return 0.2126 * linear(0) + 0.7152 * linear(1) + 0.0722 * linear(2);
  };
  for (const token of document.querySelectorAll<HTMLElement>(
    ".cm-live-code span",
  )) {
    if (!token.textContent.trim()) continue;
    const ancestors: Element[] = [];
    for (let node: Element | null = token; node; node = node.parentElement)
      ancestors.unshift(node);
    context.clearRect(0, 0, 1, 1);
    context.fillStyle =
      getComputedStyle(token).getPropertyValue("--console-bg");
    context.fillRect(0, 0, 1, 1);
    for (const ancestor of ancestors) {
      context.fillStyle = getComputedStyle(ancestor).backgroundColor;
      context.fillRect(0, 0, 1, 1);
    }
    const background = luminance(context.getImageData(0, 0, 1, 1).data);
    context.fillStyle = getComputedStyle(token).color;
    context.fillRect(0, 0, 1, 1);
    const foreground = luminance(context.getImageData(0, 0, 1, 1).data);
    if (
      (Math.max(background, foreground) + 0.05) /
        (Math.min(background, foreground) + 0.05) <
      4.5
    )
      throw new Error(`Insufficient code contrast for "${token.textContent}"`);
  }
}

/**
 * The writing's tools: the formatting bar beside it on a wide screen, the /
 * menu on a new line, and undo taking the document back to what it was.
 */
async function verifyWritingTools(
  page: Bun.WebView,
  capture: string,
): Promise<void> {
  const lines = (): Promise<number> =>
    evaluatePage(page, () => document.querySelectorAll(".cm-line").length);
  const before = await lines();
  if (
    (await evaluatePage(page, () => innerWidth > 640)) &&
    !(await elementBounds(page, '[role="toolbar"][aria-label="Formatting"]'))
  )
    throw new Error("The formatting bar must sit beside the writing");
  await evaluatePage(page, () => {
    document
      .querySelector<HTMLElement>('.cm-content[aria-label="Writing"]')
      ?.focus();
  });
  await pressKey(page, {
    key: "End",
    code: "End",
    windowsVirtualKeyCode: 35,
    modifiers: 2,
  });
  await pressKey(page, {
    key: "Enter",
    code: "Enter",
    windowsVirtualKeyCode: 13,
    text: "\r",
  });
  await pressKey(page, {
    key: "/",
    code: "Slash",
    windowsVirtualKeyCode: 191,
    text: "/",
  });
  await waitForText(page, "Heading");
  await waitForSelector(page, ".cm-tooltip-autocomplete");
  await evaluatePage(page, () => {
    if (innerWidth > 640) return;
    const bar = document.querySelector("[data-format-bar]");
    if (
      !bar?.querySelector('[aria-label="Show Markdown"]') ||
      bar.scrollWidth > bar.clientWidth + 1
    )
      throw Error("Phone formatting tools must fit alongside the mode switch");
    for (const button of bar.querySelectorAll("button")) {
      const { width, height } = button.getBoundingClientRect();
      if (width && (width < 44 || height < 44))
        throw Error("Phone formatting controls need 44px targets");
    }
  });
  await waitForVisualStability(page);
  await recordVisualCapture(
    `studio-editor-slash-${capture}.png`,
    await screenshot(page),
  );
  await pressKey(page, ESCAPE_KEY);
  // Undo, as many steps as the typing took, leaves the document as it was.
  for (const _step of [1, 2, 3]) {
    if ((await lines()) === before) break;
    await pressKey(page, {
      key: "z",
      code: "KeyZ",
      windowsVirtualKeyCode: 90,
      modifiers: 2,
    });
  }
  if ((await lines()) !== before)
    throw new Error("Undo must take the writing back to what it was");
  await verifyImagePicker(page, capture);
  await verifyLinkPicker(page, capture);
}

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
async function verifyLinkPicker(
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
async function verifyImagePicker(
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

/**
 * The writing reads as the page will: its marks drawn away off the cursor's
 * line, its code in color, its table drawn; ⌘/ shows the Markdown and back.
 */
async function verifyLivePreview(
  page: Bun.WebView,
  capture: string,
): Promise<void> {
  await showBodyMode(page, "write");
  await waitForSelector(page, ".cm-live-table");
  await runPageChecks(page, [liveWritingDrawn, liveCodeContrast]);
  await evaluatePage(page, () => {
    document
      .querySelector<HTMLElement>('.cm-content[aria-label="Writing"]')
      ?.focus();
  });
  await pressKey(page, {
    key: "/",
    code: "Slash",
    windowsVirtualKeyCode: 191,
    modifiers: 2,
  });
  await waitForSelector(page, '[data-body-mode="markdown"]');
  await evaluatePage(page, () => {
    const source = document.querySelector(
      '.cm-content[aria-label="Markdown source"]',
    );
    if (!source?.textContent.includes("```ts"))
      throw new Error("The Markdown view must show the plain Markdown");
  });
  await showBodyMode(page, "write");
  await verifyWritingTools(page, capture);
  // Pressing the table opens its Markdown where it is.
  await pointerDownSelector(page, ".cm-live-table");
  await waitForPage("the table opens as Markdown", () =>
    evaluatePage(page, () => document.querySelector(".cm-live-table") === null),
  );
  // Back to the top: the table is drawn again once the cursor leaves it.
  await pressKey(page, {
    key: "Home",
    code: "Home",
    windowsVirtualKeyCode: 36,
    modifiers: 2,
  });
  await waitForSelector(page, ".cm-live-table");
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

/** The editor's Properties after the main capture: date and upload note. */
export async function captureEditorProperties({
  page,
  viewport,
  climate,
}: VisualCase): Promise<void> {
  // The main capture may have left Details up already.
  if (
    viewport.width <= 640 &&
    !(await evaluatePage(
      page,
      () => document.querySelector("[data-studio-details-sheet]") !== null,
    ))
  )
    await pullUpPhoneDetails(page);
  await evaluatePage(page, () => {
    const properties = document.querySelector<HTMLElement>(
      "[data-studio-properties]",
    );
    if (!properties) throw Error("Missing Properties scroller");
    properties.scrollTop = properties.scrollHeight;
    window.scrollTo(0, 0);
  });
  await settleVisualCapture(page);
  await verifyNativeDateFits(page);
  await evaluatePage(page, () => {
    const date = document.querySelector<HTMLInputElement>(
      'input[type="datetime-local"]',
    );
    // An empty image field shows the upload guidance, which must wrap; a
    // chosen image offers Change in its place.
    const note = document.querySelector<HTMLElement>(
      'label:has(input[type="file"]) small',
    );
    const change = Array.from(
      document.querySelectorAll<HTMLElement>(
        '[data-studio-field="image"] button',
      ),
    ).some((button) => button.textContent.trim() === "Change");
    if (
      date?.value !== "2026-07-14T09:00" ||
      (!note && !change) ||
      (note !== null && note.scrollWidth > note.clientWidth + 1)
    )
      throw Error(
        "Properties must retain the date value, and wrap the upload guidance or offer Change",
      );
  });
  const propertiesName = `studio-editor-properties-${viewport.width}x${viewport.height}-${climate}`;
  await auditAccessibility(page, propertiesName);
  await recordVisualCapture(`${propertiesName}.png`, await screenshot(page));
}

/** System documents also capture their body in Source mode. */
export async function captureSystemBody({
  page,
  surface,
  viewport,
  climate,
}: VisualCase): Promise<void> {
  await evaluatePage(page, () =>
    document
      .querySelector("[data-studio-editor-content] > section > header")
      ?.scrollIntoView({ block: "start" }),
  );
  await settleVisualCapture(page);
  const bodyName = `${surface}-body-${viewport.width}x${viewport.height}-${climate}`;
  await auditAccessibility(page, bodyName);
  await recordVisualCapture(`${bodyName}.png`, await screenshot(page));
}

/**
 * Nested validation focuses its field, and a save after mode changes sends
 * the edited value beside its siblings with the exact body bytes.
 */
export async function verifySystemSavePayload(
  page: Bun.WebView,
  state: FixtureServerState,
): Promise<void> {
  const original = systemFixtures.get("style-guide")?.entity;
  if (!original || !isRecord(original.frontmatter["voice"]))
    throw Error("Missing real Style guide fixture");
  await fillLabel(page, "Summary", "!!");
  await clickSelector(page, studioSaveSelector);
  await waitForText(page, "Review this summary.");
  if (
    !(await evaluatePage(
      page,
      () => document.activeElement?.getAttribute("aria-invalid") === "true",
    ))
  )
    throw Error("Nested validation must focus its field");
  const summary = "A revised voice, kept only in this fixture.";
  await fillLabel(page, "Summary", summary);
  for (const mode of ["markdown", "write"] as const)
    await showBodyMode(page, mode);
  await clickSelector(page, studioSaveSelector);
  const expected = {
    ...original.frontmatter,
    voice: { ...original.frontmatter["voice"], summary },
  };
  await waitForPage(
    "System save payload",
    async () =>
      JSON.stringify(state.lastSystemSave?.frontmatter) ===
      JSON.stringify(expected),
  );
  if (
    JSON.stringify(state.lastSystemSave?.frontmatter) !==
      JSON.stringify(expected) ||
    state.lastSystemSave?.body !== original.body
  )
    throw Error(
      "Nested edits and mode changes must preserve siblings and exact body bytes",
    );
  console.log(
    "✓ System nested validation, draft handoff and unchanged body payload",
  );
}

/**
 * Ask opens beside the entry from its head, or on a phone from the bar below
 * the writing, on the entry's own conversation, where a proposal is a card.
 */
export async function exerciseStudioAsk({
  page,
  viewport,
}: VisualCase): Promise<void> {
  await waitForSelector(page, "[data-studio-editor]");
  const toggle = `[data-studio-ask-toggle="${viewport.width <= 640 ? "bar" : "head"}"]`;
  // A pointer click focuses the button; the scripted click does not.
  await evaluatePageWith(
    page,
    (selector) => document.querySelector<HTMLElement>(selector)?.focus(),
    toggle,
  );
  await clickSelector(page, toggle);
  await waitForSelector(page, "[data-studio-ask-panel]");
  // Opened, Ask takes focus to its message; closed, it gives focus back.
  await waitForPage("Ask focuses its message", () =>
    evaluatePage(
      page,
      () =>
        document.activeElement?.matches("[data-studio-ask-panel] textarea") ??
        false,
    ),
  );
  await clickSelector(page, '[aria-label="Close Ask"]');
  await waitForPage("Ask gives focus back to its toggle", () =>
    evaluatePageWith(
      page,
      (selector) => document.activeElement?.matches(selector) ?? false,
      toggle,
    ),
  );
  await clickSelector(page, toggle);
  await waitForSelector(page, "[data-studio-ask-panel]");
  await waitForSelector(page, '[data-studio-chat-proposal="summary"]');
  await waitForText(page, "Apply to summary");
}

/**
 * ⌘K opens from the chrome's chip over the open entry: asking about it
 * first, then what can be done, then the pages Studio offers.
 */
export async function exerciseStudioPalette({
  page,
}: VisualCase): Promise<void> {
  await waitForSelector(page, "[data-studio-editor]");
  if (await evaluatePage(page, () => innerWidth <= 640)) {
    await pointerDownSelector(
      page,
      'button[aria-label="More document actions"]',
    );
    await clickText(page, '[role="menuitem"]', "Search and commands");
  } else await clickSelector(page, ".studio-chrome-command");
  await waitForSelector(page, "[data-studio-palette]");
  await waitForSelector(page, '[data-palette-item="ask-entry"]');
  const field = "Search or run a command";
  const home = '[data-palette-item="pages:workspace:studio:overview"]';
  await fillLabel(page, field, "Home");
  await waitForSelector(page, `${home}[aria-selected="true"]`);
  await fillLabel(page, field, "Field notes");
  await waitForSelector(
    page,
    '[data-palette-item="entries:post:field-notes"][aria-selected="true"]',
  );
  if (await evaluatePage(page, () => innerWidth <= 640)) {
    const filters = '[data-studio-palette] [aria-label="Search in"] button';
    await clickText(page, filters, "Entries");
    await waitForPage(
      "Entry scope keeps focus and shows only touch-sized matches",
      () =>
        evaluatePage(page, () => {
          const results = [
            ...document.querySelectorAll<HTMLElement>("[data-palette-item]"),
          ];
          return Boolean(
            document.activeElement?.matches('[role="combobox"]') &&
            results.length &&
            results.every(
              (item) =>
                item.dataset["paletteItem"]?.startsWith("entries:") &&
                item.getBoundingClientRect().height >= 44,
            ),
          );
        }),
    );
    // Rotate with a query and a scope selected. Even the short strip above
    // a landscape keyboard must fit a whole, tappable first match.
    await page.cdp("Emulation.setDeviceMetricsOverride", {
      mobile: true,
      width: 568,
      height: 116,
      deviceScaleFactor: 1,
    });
    await waitForPage("landscape Search keeps the first result in reach", () =>
      evaluatePage(page, () => {
        const panel = document.querySelector("[data-studio-palette]");
        const match = panel
          ?.querySelector('[role="option"][aria-selected="true"]')
          ?.getBoundingClientRect();
        return Boolean(
          innerHeight === 116 &&
          panel &&
          panel.scrollWidth <= panel.clientWidth &&
          panel.querySelector('[aria-pressed="true"]')?.textContent ===
            "Entries" &&
          panel.querySelector<HTMLInputElement>("input")?.value ===
            "Field notes" &&
          match &&
          match.height >= 44 &&
          match.top >= 44 &&
          match.bottom <= innerHeight,
        );
      }),
    );
    await page.cdp("Emulation.clearDeviceMetricsOverride");
    await waitForPage("back to portrait Search", () =>
      evaluatePage(page, () => innerHeight > innerWidth),
    );
    await clickText(page, filters, "All");
    await clickSelector(
      page,
      '[data-studio-palette] button[aria-label="Clear search"]',
    );
  } else await fillLabel(page, field, "");
  // The idle state must include server-provided destinations again.
  await waitForSelector(page, home);
}

/** The writing, or its Markdown, by the quiet toggle at the body's head. */
async function showBodyMode(
  page: Bun.WebView,
  mode: "write" | "markdown",
): Promise<void> {
  await evaluatePageWith(
    page,
    (wanted) => {
      const body = document.querySelector("[data-body-mode]");
      body?.scrollIntoView({ block: "nearest" });
      if (body?.getAttribute("data-body-mode") !== wanted)
        document.querySelector<HTMLElement>("[data-markdown-toggle]")?.click();
    },
    mode,
  );
  await waitForSelector(page, `[data-body-mode="${mode}"]`);
}

/** A phone shows the writing: Details, if pulled up, goes back down. */
async function showPhoneWriting(page: Bun.WebView): Promise<void> {
  await evaluatePage(page, () => {
    if (document.querySelector('[data-mobile-pane="details"]'))
      document.querySelector<HTMLElement>(".studio-details-toggle")?.click();
  });
  await waitForSelector(page, '[data-mobile-pane="write"]');
}

/** A phone pulls Details up over the writing from the bottom bar. */
async function pullUpPhoneDetails(page: Bun.WebView): Promise<void> {
  await clickSelector(page, ".studio-details-toggle");
  await waitForSelector(page, "[data-studio-details-sheet]");
}
