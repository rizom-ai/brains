import {
  type VisualCase,
  auditAccessibility,
  recordVisualCapture,
  screenshot,
  settleVisualCapture,
} from "./capture";
import {
  clickSelector,
  clickText,
  ESCAPE_KEY,
  evaluatePage,
  evaluatePageWith,
  fillLabel,
  navigateToNetworkIdle,
  pressKey,
  waitForPage,
  waitForSelector,
  waitForText,
} from "./page";
import { verifyCollectionFiltersFit } from "./studio-checks";

/**
 * Chat before its capture: the conversation renders beside the others, then
 * the default surface renames it, searches and filters the conversations, and
 * reads details without losing the draft; the other Chat surfaces show the
 * conversations screen or the context sources.
 */
export async function exerciseStudioChat(
  visualCase: VisualCase,
): Promise<void> {
  const { page, surface } = visualCase;
  await waitForText(page, "And the Studio?");
  await waitForSelector(page, ".studio-chat-upload");
  await verifyConversationHead(page);
  if (surface === "studio-chat") await renameConversation(page);
  if (surface === "studio-chat") await browseConversations(visualCase);
  if (surface === "studio-chat-sessions") await showConversations(page);
  if (surface === "studio-chat") await verifyDetailsKeepDraft(page);
  if (surface === "studio-chat-context") {
    await clickSelector(
      page,
      '[aria-label="Conversation details and options"]',
    );
    await waitForSelector(page, ".studio-chat-details");
    await clickText(
      page,
      ".studio-chat-details summary",
      "Sources and attachments",
    );
  }
}

/** The head says what the conversation is about, and opens the entry. */
async function verifyConversationHead(page: Bun.WebView): Promise<void> {
  await waitForSelector(page, ".studio-chat-open-entry");
  await evaluatePage(page, () => {
    const open = document.querySelector(".studio-chat-open-entry");
    if (!open?.getAttribute("href")?.endsWith("/entities/posts/field-notes"))
      throw new Error("Open entry does not lead to the entry");
    const note = document.querySelector(
      '.studio-chat-session[aria-current="true"] .studio-chat-session-note',
    );
    if (note?.textContent !== "Notes from the rhizome")
      throw new Error("The conversation's row does not carry its entry");
    const days = [
      ...document.querySelectorAll(".studio-chat-session-list h3"),
    ].map((heading) => heading.textContent);
    if (days.join(",") !== "Yesterday,This week")
      throw new Error(
        `Conversations are not grouped by day: ${days.join(",")}`,
      );
  });
}

/** On a phone the conversations are their own screen; elsewhere, in view. */
async function showConversations(page: Bun.WebView): Promise<void> {
  const phone = await evaluatePage(page, () => window.innerWidth <= 640);
  if (phone)
    await clickSelector(
      page,
      '[data-studio-phone-bar] button[aria-label="Back to Conversations"]',
    );
  await waitForPage("the conversations are in view", () =>
    evaluatePage(page, () => {
      const list = document.querySelector(".studio-chat-session-picker");
      return list !== null && getComputedStyle(list).display !== "none";
    }),
  );
}

async function renameConversation(page: Bun.WebView): Promise<void> {
  await clickSelector(page, '[aria-label="Conversation details and options"]');
  await waitForSelector(page, '[role="dialog"]');
  await clickText(page, "button", "Rename");
  await fillLabel(page, "Conversation title", "Reviewed conversation");
  await clickText(page, ".studio-chat-rename button", "Save title");
  await waitForText(page, "Reviewed conversation");
  await clickText(page, "button", "Rename");
  await fillLabel(page, "Conversation title", "Responsive console audit");
  await clickText(page, ".studio-chat-rename button", "Save title");
  await waitForText(page, "Responsive console audit");
  await clickSelector(page, '[role="dialog"] [data-slot="dialog-close"]');
}

/** Searches, filters, and archives the conversations, then reopens one. */
async function browseConversations({
  page,
  viewport,
  climate,
}: VisualCase): Promise<void> {
  await showConversations(page);
  await fillLabel(page, "Search conversations", "Verdigris");
  await waitForPage("session search filters results", () =>
    evaluatePage(
      page,
      () => document.querySelectorAll(".studio-chat-session").length === 1,
    ),
  );
  await evaluatePage(page, () => {
    const target = document
      .querySelector('[aria-label="Pin Verdigris export review"]')
      ?.getBoundingClientRect();
    if (!target || target.height < 44 || target.width < 44)
      throw new Error("Conversation pin needs a 44px target");
  });
  await fillLabel(page, "Search conversations", "");
  await clickText(page, ".studio-collection-controls summary", "Filter");
  await verifyCollectionFiltersFit(page);
  await waitForPage("unfiltered conversation collection", () =>
    page.evaluate<boolean>(
      'document.querySelector(".studio-chat-session-list")?.textContent?.includes("Responsive console audit") ?? false',
    ),
  );
  await settleVisualCapture(page);
  const filtersName = `studio-chat-filters-${viewport.width}x${viewport.height}-${climate}`;
  await auditAccessibility(page, filtersName);
  await recordVisualCapture(`${filtersName}.png`, await screenshot(page));
  const choose = (value: string): Promise<void> =>
    evaluatePageWith(
      page,
      (next) => {
        const select = document.querySelector<HTMLSelectElement>(
          ".studio-chat-session-controls select",
        );
        if (!select) throw new Error("Missing archive selector");
        select.value = next;
        select.dispatchEvent(new Event("change", { bubbles: true }));
      },
      value,
    );
  await choose("archived");
  await waitForText(page, "Archived review");
  await choose("active");
  await waitForText(page, "Responsive console audit");
  await clickText(
    page,
    ".studio-chat-session-picker .studio-chat-session",
    "Responsive console audit",
  );
  // Choosing a conversation shows it: over the list on a phone.
  await waitForPage("the chosen conversation is shown", () =>
    evaluatePage(page, () => {
      const thread = document.querySelector(".studio-chat-thread");
      return thread !== null && getComputedStyle(thread).display !== "none";
    }),
  );
}

async function verifyDetailsKeepDraft(page: Bun.WebView): Promise<void> {
  await fillLabel(page, "Message", "Keep this draft while reading context");
  const height = await evaluatePage(
    page,
    () => document.querySelector(".studio-chat-thread-scroll")?.clientHeight,
  );
  await clickSelector(page, '[aria-label="Conversation details and options"]');
  await waitForSelector(page, ".studio-chat-details");
  await evaluatePageWith(
    page,
    (previousHeight) => {
      if (
        document.querySelector(".studio-chat-thread-scroll")?.clientHeight !==
        previousHeight
      )
        throw new Error("Details squeezed the conversation");
      if (document.querySelectorAll(".studio-chat-context").length !== 1)
        throw new Error("Context duplicated");
    },
    height,
  );
  await clickSelector(page, '[role="dialog"] [data-slot="dialog-close"]');
  await waitForPage("Details focus restoration", () =>
    evaluatePage(
      page,
      () =>
        document.activeElement?.getAttribute("aria-label") ===
        "Conversation details and options",
    ),
  );
  await evaluatePage(page, () => {
    if (
      document.querySelector<HTMLTextAreaElement>(".studio-chat-message")
        ?.value !== "Keep this draft while reading context"
    )
      throw new Error("Details lost draft");
  });
  await fillLabel(page, "Message", "");
}

/**
 * The card-states session after the default capture: the generated image
 * fits its card, and its full preview returns focus on Escape.
 */
export async function verifyChatAttachments({
  page,
  viewport,
  climate,
}: VisualCase): Promise<void> {
  const attachmentUrl = new URL(await page.evaluate<string>("location.href"));
  attachmentUrl.pathname = "/chat";
  attachmentUrl.searchParams.set("session", "cards");
  attachmentUrl.searchParams.set("climate", climate);
  await navigateToNetworkIdle(page, attachmentUrl.href);
  await waitForSelector(page, ".studio-chat-attachment-preview");
  await evaluatePage(page, () =>
    document
      .querySelector(".studio-chat-attachment-preview")
      ?.scrollIntoView({ block: "center" }),
  );
  await waitForPage("generated image to load", () =>
    evaluatePage(page, () => {
      const preview = document.querySelector<HTMLImageElement>(
        ".studio-chat-attachment-preview",
      );
      return Boolean(preview?.complete && preview.naturalWidth > 0);
    }),
  );
  await evaluatePage(page, () => {
    const preview = document.querySelector<HTMLImageElement>(
      ".studio-chat-attachment-preview",
    );
    const card = preview?.closest(".studio-chat-card");
    if (
      !preview ||
      !card ||
      preview.getBoundingClientRect().width > card.clientWidth ||
      document.documentElement.scrollWidth > innerWidth
    )
      throw new Error("Generated image escaped its card or viewport");
  });
  await clickSelector(page, ".studio-chat-image-trigger");
  await waitForPage("full image to load", () =>
    evaluatePage(page, () => {
      const image = document.querySelector<HTMLImageElement>(
        '[role="dialog"] .studio-chat-full-image',
      );
      return Boolean(image?.complete && image.naturalWidth > 0);
    }),
  );
  await auditAccessibility(
    page,
    `studio-chat-image-preview-${viewport.width}x${viewport.height}-${climate}`,
  );
  await pressKey(page, ESCAPE_KEY);
  await waitForPage("image preview focus restoration", () =>
    evaluatePage(
      page,
      () =>
        !document.querySelector('[role="dialog"]') &&
        document.activeElement?.matches(".studio-chat-image-trigger") === true,
    ),
  );
  const attachmentName = `studio-chat-attachments-${viewport.width}x${viewport.height}-${climate}`;
  await auditAccessibility(page, attachmentName);
  await recordVisualCapture(`${attachmentName}.png`, await screenshot(page));
  if (viewport.width === 390) await verifyShortThread(page);
}

/** The thread's height once it has stayed the same for three frames. */
async function settledThreadHeight(page: Bun.WebView): Promise<number> {
  return evaluatePage(page, async () => {
    const thread = document.querySelector(".studio-chat-thread-scroll");
    if (!thread) throw new Error("No thread to measure");
    const frame = (): Promise<void> =>
      new Promise((resolve) => requestAnimationFrame(() => resolve()));
    const settle = async (
      last: number,
      steady: number,
      left: number,
    ): Promise<number> => {
      await frame();
      const now = thread.clientHeight;
      if (now === last && steady >= 2) return now;
      if (left === 0) throw new Error("The thread never settled");
      return settle(now, now === last ? steady + 1 : 0, left - 1);
    };
    return settle(thread.clientHeight, 0, 120);
  });
}

/** After the last capture, rotate the phone and read back in the same thread. */
async function verifyShortThread(page: Bun.WebView): Promise<void> {
  await page.cdp("Emulation.setDeviceMetricsOverride", {
    mobile: true,
    width: 740,
    height: 360,
    deviceScaleFactor: 1,
  });
  await waitForPage("landscape Chat", () =>
    evaluatePage(page, () => innerWidth === 740),
  );
  // The width changes before the layout finishes following it: read the
  // thread only once its height has held for a few frames, before and after
  // the button appears, so only a real squeeze fails.
  const height = await settledThreadHeight(page);
  await evaluatePage(page, () => {
    const thread = document.querySelector(".studio-chat-thread-scroll");
    if (!thread || thread.clientHeight < 80)
      throw new Error("No room to read the thread");
    thread.scrollTop = 0;
  });
  await waitForSelector(page, '[aria-label="Jump to latest"]');
  if ((await settledThreadHeight(page)) !== height)
    throw new Error("Jump to latest squeezed the thread");
  await clickSelector(page, '[aria-label="Jump to latest"]');

  // Keep typing after the composer has grown: measuring the second edit
  // must not scroll a long thread back by one line.
  await page.cdp("Emulation.setDeviceMetricsOverride", {
    mobile: true,
    width: 320,
    height: 568,
    deviceScaleFactor: 1,
  });
  await waitForPage("narrow portrait Chat", () =>
    evaluatePage(page, () => innerWidth === 320),
  );
  for (const draft of ["First\n", "First\nSecond"]) {
    await fillLabel(page, "Message", draft);
    await settleVisualCapture(page);
    await evaluatePage(page, () => {
      const field = document.querySelector(".studio-chat-message");
      const thread = document.querySelector(".studio-chat-thread-scroll");
      if (
        !field ||
        field.clientHeight <= 44 ||
        !thread ||
        thread.scrollHeight <= thread.clientHeight
      )
        throw new Error("Expected a multiline composer and scrolling thread");
      if (thread.scrollHeight - thread.clientHeight - thread.scrollTop > 2)
        throw new Error(
          "Typing moved the conversation away from the latest message",
        );
    });
  }
  await verifyChatKeyboard(page);
}

async function verifyChatKeyboard(page: Bun.WebView): Promise<void> {
  await evaluatePage(page, () => {
    const field = document.querySelector<HTMLTextAreaElement>(
      ".studio-chat-message",
    );
    if (!field) throw Error("Missing message field");
    field.focus();
    field.setSelectionRange(field.value.length, field.value.length);
  });
  // A keyboard can shorten the composer without changing its width.
  await page.cdp("Emulation.setDeviceMetricsOverride", {
    mobile: true,
    width: 320,
    height: 300,
    deviceScaleFactor: 1,
  });
  await settledThreadHeight(page);
  await evaluatePage(page, () => {
    const field = document.activeElement;
    if (
      !(field instanceof HTMLTextAreaElement) ||
      field.selectionStart !== field.value.length ||
      field.scrollHeight <= field.clientHeight ||
      field.scrollHeight - field.clientHeight - field.scrollTop > 1
    )
      throw Error("The keyboard hid the end of the draft");
  });
  // In landscape the keyboard can shrink only the visual viewport.
  for (const [width, height, available] of [
    [568, 320, 116],
    [844, 390, 156],
    [932, 430, 176],
  ] as const) {
    await page.cdp("Emulation.setDeviceMetricsOverride", {
      mobile: true,
      width,
      height,
      deviceScaleFactor: 1,
    });
    await settledThreadHeight(page);
    await evaluatePageWith(
      page,
      (space) => {
        const viewport = window.visualViewport;
        if (!viewport) throw Error("No visual viewport");
        Object.defineProperty(viewport, "height", {
          configurable: true,
          value: space,
        });
        viewport.dispatchEvent(new Event("resize"));
      },
      available,
    );
    await waitForSelector(page, "[data-chat-keyboard]");
    const thread = await settledThreadHeight(page);
    const fits = await evaluatePage(page, () => {
      const field = document.querySelector<HTMLTextAreaElement>(
        ".studio-chat-message",
      );
      const send = document.querySelector('[aria-label="Send message"]');
      return (
        field &&
        send &&
        field === document.activeElement &&
        field.value === "First\nSecond" &&
        [field, send].every((element) => {
          const rect = element.getBoundingClientRect();
          return (
            rect.height >= 44 &&
            rect.top >= 0 &&
            rect.bottom <= (window.visualViewport?.height ?? 0) &&
            element.contains(
              document.elementFromPoint(
                rect.x + rect.width / 2,
                rect.y + rect.height / 2,
              ),
            )
          );
        })
      );
    });
    if (!fits || thread < 44)
      throw Error(
        `Keyboard crowds out Chat at ${width}px: controls fit=${fits}, thread=${thread}px`,
      );
  }
  await evaluatePage(page, () => {
    if (window.visualViewport) {
      Reflect.deleteProperty(window.visualViewport, "height");
      window.visualViewport.dispatchEvent(new Event("resize"));
    }
  });
}
