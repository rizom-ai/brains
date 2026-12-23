import type { VisualCase } from "./capture";
import {
  clickSelector,
  clickText,
  evaluatePage,
  evaluatePageWith,
  fillLabel,
  pointerDownSelector,
  waitForPage,
  waitForSelector,
  waitForText,
} from "./page";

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
    // Rotate with a query and scope selected. Search stays focused while
    // the results get the full strip above a landscape keyboard.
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
          document.activeElement === panel.querySelector("input") &&
          match.top >= 0 &&
          match.bottom <= innerHeight,
        );
      }),
    );
    await clickText(page, filters, "Pages");
    await waitForPage("two complete page matches beside the filters", () =>
      evaluatePage(page, () => {
        const panel = document.querySelector("[data-studio-palette]");
        const input = panel?.querySelector("input");
        const pages = panel?.querySelectorAll('[data-palette-item^="pages:"]');
        return Boolean(
          input &&
          document.activeElement === input &&
          input.value === "Field notes" &&
          pages &&
          pages.length >= 2 &&
          [...pages].slice(0, 2).every((page) => {
            const rect = page.getBoundingClientRect();
            return (
              rect.left >= input.getBoundingClientRect().right &&
              rect.top >= 0 &&
              rect.bottom <= innerHeight &&
              rect.height >= 44
            );
          }),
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
