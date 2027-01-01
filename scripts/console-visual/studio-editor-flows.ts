import {
  type VisualCase,
  auditAccessibility,
  recordVisualCapture,
  saveArtifactScreenshot,
  screenshot,
  settleVisualCapture,
} from "./capture";
import {
  ESCAPE_KEY,
  clickSelector,
  clickText,
  elementBounds,
  evaluatePage,
  evaluatePageWith,
  pointerDownSelector,
  pressKey,
  runPageChecks,
  waitForPage,
  waitForSelector,
  waitForText,
  waitForVisualStability,
} from "./page";
import {
  verifyImagePicker,
  verifyLinkPicker,
} from "./studio-body-picker-flows";
import { verifyNativeDateFits } from "./studio-checks";

/**
 * An open entry folds the navigation to its rail. The fold control opens it
 * without leaving the entry, and folds it again.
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
  await clickSelector(page, ".studio-navigation-collapse");
  await waitForPage("the control opens the navigation", () => railWidth(232));
  if ((await page.evaluate<string>("location.pathname")) !== entryPath)
    throw new Error("Opening the navigation left the open entry");
  await clickSelector(page, ".studio-navigation-collapse");
  await waitForPage("the control folds it again", () => railWidth(68));
}

/**
 * The editor's manuscript: highlighted, readable code that copies cleanly,
 * keyboard-scrollable overflow, and sync details on every viewport.
 */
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
  const phone = await evaluatePage(page, () => innerWidth <= 640);
  if (
    !phone &&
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
  if (phone) await evaluatePage(page, touchFormattingTargets);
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
  // The selection belongs to the editor. The window shortcut must not
  // replace its link picker with Search after CodeMirror handles the key.
  await evaluatePage(page, () =>
    document
      .querySelector<HTMLElement>('.cm-content[aria-label="Writing"]')
      ?.focus(),
  );
  await pressKey(page, {
    key: "Home",
    code: "Home",
    windowsVirtualKeyCode: 36,
    modifiers: 2,
  });
  await pressKey(page, {
    key: "ArrowRight",
    code: "ArrowRight",
    windowsVirtualKeyCode: 39,
    modifiers: 8,
  });
  await pressKey(page, {
    key: "k",
    code: "KeyK",
    windowsVirtualKeyCode: 75,
    modifiers: 2,
  });
  await waitForSelector(page, '[data-link-picker] input[aria-label="Link to"]');
  if (
    !(await evaluatePage(
      page,
      () =>
        document.activeElement?.getAttribute("aria-label") === "Link to" &&
        !document.querySelector("[data-studio-palette]"),
    ))
  )
    throw new Error("Search took over the link shortcut");
  await pressKey(page, ESCAPE_KEY);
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
  if (viewport.width === 768) await verifyCompactWriting(page);
}

/** The first split layout and a phone turned sideways still need writing space. */
async function verifyCompactWriting(page: Bun.WebView): Promise<void> {
  await page.cdp("Emulation.setTouchEmulationEnabled", { enabled: true });
  for (const [width, height] of [
    [641, 521],
    [667, 375],
  ] as const) {
    await page.cdp("Emulation.setDeviceMetricsOverride", {
      mobile: true,
      width,
      height,
      deviceScaleFactor: 1,
    });
    await waitForVisualStability(page);
    await evaluatePage(page, () => {
      const writing = document.querySelector(".cm-scroller");
      if (!writing || writing.clientHeight < 100)
        throw Error(`No room to write at ${innerWidth}×${innerHeight}`);
    });
    await evaluatePage(page, touchFormattingTargets);
  }
}

function touchFormattingTargets(): void {
  const bar = document.querySelector("[data-format-bar]");
  if (!bar?.clientWidth) throw Error("Missing touch formatting tools");
  if (
    innerWidth <= 640 &&
    (!bar.querySelector('[aria-label="Show Markdown"]') ||
      bar.scrollWidth > bar.clientWidth + 1)
  )
    throw Error("Phone formatting tools must fit alongside the mode switch");
  if (
    bar.scrollWidth > bar.clientWidth + 1 &&
    getComputedStyle(bar).overflowX !== "auto"
  )
    throw Error("Formatting controls are unreachable");
  for (const button of bar.querySelectorAll("button")) {
    const { width, height } = button.getBoundingClientRect();
    if (width && (width < 44 || height < 44))
      throw Error("Touch formatting controls need 44px targets");
  }
}

/** The writing, or its Markdown, by the quiet toggle at the body's head. */
export async function showBodyMode(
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

/** A phone pulls Details up over the writing from the bottom bar. */
export async function pullUpPhoneDetails(page: Bun.WebView): Promise<void> {
  await clickSelector(page, ".studio-details-toggle");
  await waitForSelector(page, "[data-studio-details-sheet]");
}
