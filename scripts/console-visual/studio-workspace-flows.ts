import {
  type VisualCase,
  auditAccessibility,
  recordVisualCapture,
  saveArtifactScreenshot,
  screenshot,
  settleVisualCapture,
} from "./capture";
import {
  clickSelector,
  clickText,
  elementBounds,
  evaluatePage,
  ESCAPE_KEY,
  evaluatePageWith,
  fillLabel,
  pressKey,
  waitForPage,
  waitForSelector,
  waitForText,
} from "./page";
import { verifyCollectionFiltersFit } from "./studio-checks";

export async function verifyBoardLeave(page: Bun.WebView): Promise<void> {
  await clickText(page, "[data-matrix-cell] [data-row-link]", "Fix RSS");
  const pane = "[data-operator-detail-pane]";
  await waitForSelector(page, `${pane} button`);
  await waitForPage("edit card text", () =>
    evaluatePage(page, () =>
      [...document.querySelectorAll("[data-operator-detail-pane] button")].some(
        (button) => /^(Edit|Add) text$/.test(button.textContent.trim()),
      ),
    ),
  );
  await clickText(page, `${pane} button`, " text");
  await fillLabel(page, "Text", "Check the feed first.");
  await evaluatePage(page, () => {
    const field = document.querySelector<HTMLTextAreaElement>(
      '[data-operator-detail-pane] textarea[name="text"]',
    );
    field?.focus();
    field?.setSelectionRange(6, 14);
    history.back();
  });
  await waitForSelector(page, "#discard-navigation-title");
  await clickText(page, "button", "Keep editing");
  await waitForPage("unsaved card kept", () =>
    evaluatePage(
      page,
      () =>
        !document.querySelector("#discard-navigation-title") &&
        document.activeElement instanceof HTMLTextAreaElement &&
        document.activeElement.selectionStart === 6 &&
        document.activeElement.selectionEnd === 14 &&
        document.activeElement.value === "Check the feed first.",
    ),
  );
  await evaluatePage(page, () => history.back());
  await waitForSelector(page, "#discard-navigation-title");
  await clickText(page, "button", "Discard and continue");
  await waitForPage("returned to Board", () =>
    evaluatePage(
      page,
      () =>
        !new URLSearchParams(location.search).has("card") &&
        !document.querySelector("[data-operator-detail-pane]"),
    ),
  );
}

export async function verifyInboxHistory(page: Bun.WebView): Promise<void> {
  const item = "Could we share your field notes?";
  const detail = '[aria-label="Back to Inbox"]';
  await clickText(page, "main button", "High priority");
  await waitForPage("filtered Inbox", () =>
    evaluatePage(
      page,
      () => new URLSearchParams(location.search).get("urgency") === "high",
    ),
  );
  const list = await evaluatePage(page, () => location.href);
  await waitForText(page, item);
  await clickText(page, "main button, main [data-row-link]", item);
  await waitForSelector(page, detail);
  await evaluatePage(page, () => history.back());
  await waitForPage("Back to the filtered Inbox list", () =>
    evaluatePageWith(
      page,
      (href) =>
        location.href === href &&
        !document.querySelector('[aria-label="Back to Inbox"]') &&
        !!document.querySelector('main button[aria-pressed="true"]'),
      list,
    ),
  );
  await waitForText(page, item);
  const waitForMessageFocus = (): Promise<void> =>
    waitForPage("focus returned to the Inbox message", () =>
      evaluatePageWith(
        page,
        (title) =>
          document.activeElement?.matches("[data-row-id] button") === true &&
          document.activeElement.textContent.trim() === title,
        item,
      ),
    );
  await waitForMessageFocus();
  await evaluatePage(page, () => history.forward());
  await waitForSelector(page, detail);
  await waitForText(page, item);
  await evaluatePageWith(
    page,
    (selector) => {
      const back = document.querySelector<HTMLButtonElement>(selector);
      if (!back) throw new Error("Missing Inbox back button");
      back.focus();
      back.click();
    },
    detail,
  );
  await waitForMessageFocus();
}

/**
 * Desktop collapses the sidebar, then looks inside Publishing without leaving
 * the document; phone opens the drawer. Collapsed surfaces capture the
 * folded state.
 */
export async function exerciseStudioNavigation({
  page,
  surface,
  viewport,
}: VisualCase): Promise<void> {
  if (viewport.width > 900) {
    const toggle = await elementBounds(
      page,
      ".studio-chrome .studio-navigation-collapse",
    );
    if (!toggle || toggle.width < 44 || toggle.height < 44)
      throw new Error(
        "Desktop navigation needs a 44px toggle in the existing header",
      );
    await clickSelector(page, ".studio-navigation-collapse");
    await waitForPage("collapsed shell width", () =>
      page.evaluate<boolean>(
        'Math.round(document.querySelector(".rail").getBoundingClientRect().width) === 68 && !document.querySelector(".studio-leaf-rail")',
      ),
    );
    const currentPath = await page.evaluate<string>("location.pathname");
    await clickSelector(page, ".studio-navigation-collapse");
    await waitForPage("the toggle opens the shell", () =>
      page.evaluate<boolean>(
        'Math.round(document.querySelector(".rail").getBoundingClientRect().width) === 232',
      ),
    );
    await clickSelector(
      page,
      '.studio-area-toggle[aria-label="Publishing pages"]',
    );
    if ((await page.evaluate<string>("location.pathname")) !== currentPath) {
      throw new Error(
        "Looking inside Publishing navigated away from the current document",
      );
    }
    await waitForSelector(
      page,
      '.studio-leaf-rail[aria-label="Publishing pages"]',
    );
    if (surface.endsWith("-collapsed"))
      await clickSelector(page, ".studio-navigation-collapse");
  } else {
    // The page is in Library, so the drawer opens on Library's pages.
    await clickSelector(page, "[data-studio-menu]");
    await waitForSelector(
      page,
      '[data-studio-drawer] .studio-leaf-rail[aria-label="Library pages"]',
    );
  }
}

/** Back returns to the same result, Forward to the same passage. */
export async function verifyLibraryReturn(page: Bun.WebView): Promise<void> {
  const row = 'a[data-studio-record][href$="/archive-20"]';
  await waitForSelector(page, row);
  const top = await evaluatePageWith(
    page,
    (selector) => {
      const link = document.querySelector(selector);
      if (!link) throw new Error("Missing archive entry");
      link.scrollIntoView({ block: "center" });
      return link.getBoundingClientRect().top;
    },
    row,
  );
  await clickSelector(page, row);
  await waitForPage("long archive entry", () =>
    evaluatePage(
      page,
      () => (document.querySelector(".cm-scroller")?.scrollHeight ?? 0) > 3000,
    ),
  );
  await evaluatePage(page, () => {
    document.querySelector(".cm-scroller")?.scrollTo(0, 2500);
  });
  await waitForPage("reading in the middle", () =>
    evaluatePage(
      page,
      () => (document.querySelector(".cm-scroller")?.scrollTop ?? 0) > 2000,
    ),
  );
  await evaluatePage(page, () => history.back());
  await waitForPage("same Library position", () =>
    evaluatePageWith(
      page,
      ({ selector, y }) =>
        Math.abs(
          (document.querySelector(selector)?.getBoundingClientRect().top ??
            -1) - y,
        ) < 2,
      { selector: row, y: top },
    ),
  );
  await evaluatePage(page, () => history.forward());
  await waitForPage("reopened at the passage", () =>
    evaluatePage(
      page,
      () =>
        Math.abs(
          (document.querySelector(".cm-scroller")?.scrollTop ?? 0) - 2500,
        ) < 200,
    ),
  );
}

/** Pages, searches, filters, and walks history through the library. */
export async function exerciseStudioLibrary({
  page,
  viewport,
  climate,
}: VisualCase): Promise<void> {
  const turnPage = (label: "Next" | "Previous"): Promise<void> =>
    viewport.width <= 640
      ? clickSelector(page, `.listing-pagination button[aria-label="${label}"]`)
      : clickText(page, ".listing-pagination button", label);
  await waitForText(page, "1–25 of 54");
  if (viewport.width <= 640)
    await evaluatePage(page, () => {
      const records = Array.from(
        document.querySelectorAll("[data-studio-record]"),
      );
      if (!records[0] || records[0].getBoundingClientRect().top > 170)
        throw Error("Phone library controls crowded out the first entry");
      if (
        innerWidth === 390 &&
        innerHeight === 844 &&
        records.filter(
          (row) => row.getBoundingClientRect().bottom <= innerHeight,
        ).length < 8
      )
        throw Error("The phone library must fit eight complete sample entries");
      for (const el of document.querySelectorAll(
        ".studio-collection-controls :is(input, summary, button)",
      )) {
        const rect = el.getBoundingClientRect();
        if (rect.width < 44 || rect.height < 44)
          throw Error("Phone listing controls need 44px targets");
      }
    });
  await turnPage("Next");
  await waitForText(page, "26–50 of 54");
  await waitForText(page, "Archive note 22");
  await turnPage("Previous");
  await waitForText(page, "A console that travels well");
  await waitForText(page, "1–25 of 54");
  await turnPage("Next");
  await fillLabel(page, "Search title or content", "Archive note 22");
  // One page of results has no pager; the filter bar states the match.
  await waitForText(page, "1 match");
  await evaluatePage(page, () => {
    if (new URLSearchParams(location.search).has("offset"))
      throw new Error("Searching must reset collection offset");
  });
  await clickText(page, ".studio-collection-controls summary", "Filter");
  await verifyCollectionFiltersFit(page);
  await settleVisualCapture(page);
  const filtersName = `studio-library-filters-${viewport.width}x${viewport.height}-${climate}`;
  await auditAccessibility(page, filtersName);
  await recordVisualCapture(`${filtersName}.png`, await screenshot(page));
  await evaluatePage(page, () => {
    const select = document.querySelector<HTMLSelectElement>(
      ".studio-collection-controls select",
    );
    if (!select) throw new Error("Visibility filter missing");
    select.value = "restricted";
    select.dispatchEvent(new Event("change", { bubbles: true }));
  });
  await waitForText(page, "No entries match these filters");
  await clickText(page, ".studio-collection-controls button", "Clear");
  await waitForText(page, "1–25 of 54");
  await evaluatePage(page, () => history.back());
  await waitForText(page, "No entries match these filters");
  await evaluatePage(page, () => history.forward());
  await waitForText(page, "1–25 of 54");
  await evaluatePage(page, () => {
    const details = document.querySelector<HTMLDetailsElement>(
      ".studio-collection-controls details",
    );
    if (details) details.open = false;
  });
  // Compact rows leave out excerpts and covers, one line per entry.
  await clickText(page, ".studio-collection-controls button", "Compact");
  await evaluatePage(page, () => {
    if (
      document.querySelector(
        "[data-studio-row-excerpt], [data-studio-row-cover]",
      )
    )
      throw new Error("Compact rows still show an excerpt or cover");
  });
  await settleVisualCapture(page);
  const compactName = `studio-library-compact-${viewport.width}x${viewport.height}-${climate}`;
  await auditAccessibility(page, compactName);
  await recordVisualCapture(`${compactName}.png`, await screenshot(page));
  await clickText(page, ".studio-collection-controls button", "Compact");
}

/** Sync diagnostics keep every operation; repository facts stay exact. */
export async function exerciseContentSync({
  page,
  viewport,
  climate,
}: VisualCase): Promise<void> {
  await waitForText(page, "Recent runs");
  await waitForText(page, "Connection");
  await waitForText(page, "Repository sync needs attention");
  await clickText(page, "button", "View diagnostics");
  await waitForSelector(page, '[role="dialog"]');
  await evaluatePage(page, () => {
    const dialog = document.querySelector('[role="dialog"]');
    for (const record of [
      "git push origin main exited with 1",
      "git pull origin main exited with 1",
      "Occurred: 2026-07-11T09:15:00.000Z",
      "Occurred: 2026-07-11T09:14:30.000Z",
    ]) {
      if (!dialog?.textContent.includes(record))
        throw new Error(
          "Sync diagnostics lost a recorded operation or timestamp",
        );
    }
  });
  await clickSelector(page, '[role="dialog"] [aria-label="Close"]');
  await waitForPage("sync diagnostics closed", () =>
    evaluatePage(page, () => !document.querySelector('[role="dialog"]')),
  );
  await clickText(page, "summary", "Repository details");
  await evaluatePage(page, () => {
    const repository = [...document.querySelectorAll("details[open]")].find(
      (node) =>
        node
          .querySelector("summary")
          ?.textContent.includes("Repository details"),
    );
    if (!repository) throw new Error("Missing expanded repository facts");
    const labels = [...repository.querySelectorAll("dt")].map(
      (node) => node.textContent,
    );
    for (const label of [
      "Content files",
      "Issues",
      "Commits ahead",
      "Commits behind",
      "Commit debounce",
    ])
      if (labels.filter((value) => value === label).length !== 1)
        throw new Error(`Repository fact missing or repeated: ${label}`);
    if (!repository.textContent.includes("abcdef123456"))
      throw new Error("Repository details lost the exact commit identifier");
    repository.scrollIntoView({ block: "start" });
    window.scrollBy(0, -64);
  });
  // Scrolled well down a long screen, the top bar stays with the reader.
  await evaluatePage(page, () => {
    const bar = document.querySelector(".studio-chrome");
    if (
      window.scrollY > 200 &&
      Math.abs(bar?.getBoundingClientRect().top ?? -1) > 1
    )
      throw new Error("The top bar scrolled away with the page");
  });
  await evaluatePage(page, async () => {
    await document.fonts.ready;
  });
  await saveArtifactScreenshot(
    page,
    `studio-content-sync-repository-${viewport.width}x${viewport.height}-${climate}.png`,
  );
  await clickText(page, "summary", "Repository details");
  await evaluatePage(page, () => {
    let node: HTMLElement | null =
      [...document.querySelectorAll<HTMLElement>("summary")].find((item) =>
        item.textContent.includes("Repository details"),
      ) ?? null;
    while (node) {
      node.scrollTop = 0;
      node = node.parentElement;
    }
  });
}

/** Preview and production keep their links, details, and confirmations. */
export async function exerciseStudioSite(page: Bun.WebView): Promise<void> {
  await waitForText(page, "Build preview");
  // The site leads: its preview drawn as a page, and how it stands.
  await waitForPage("the site preview loads", () =>
    evaluatePage(page, () =>
      performance
        .getEntriesByType("resource")
        .some((entry) => entry.name.endsWith("/fixture-site/")),
    ),
  );
  await evaluatePage(page, () => {
    const frame = document.querySelector("[data-operator-webpage] iframe");
    if (!frame?.getAttribute("src")?.endsWith("/fixture-site/"))
      throw new Error("The site preview is not drawn from the preview address");
    const text = document.body.textContent;
    if (!text.includes("The preview is 3 changes ahead of your live site."))
      throw new Error("The headline does not count the changes");
    if (!text.includes("Urban Sensing Networks and the Data Commons"))
      throw new Error("The changes since the live site are not listed");
    for (const details of document.querySelectorAll(
      ".declarative-card:is(details)",
    ))
      if (details.hasAttribute("open"))
        throw new Error("Technical should start folded");
  });
  // Build settings and routes wait under Technical.
  await clickText(page, "summary", "Technical");
  await evaluatePage(page, () => {
    const technical = [...document.querySelectorAll("details[open]")].find(
      (node) => node.textContent.includes("Last successful render"),
    );
    if (!technical?.textContent.includes("build-20260711163352-preview"))
      throw new Error("Technical lost the render details");
    if (
      technical.querySelectorAll("tbody tr").length !== 8 ||
      !technical.textContent.includes("23 further routes")
    )
      throw new Error("Technical lost the bounded routes and their remainder");
  });
  await clickText(page, "summary", "Technical");
  await verifySitePublishConfirmation(page);
}

export async function verifySitePublishConfirmation(
  page: Bun.WebView,
): Promise<void> {
  // Publishing is the head's one action, and it asks first.
  await clickText(page, "button", "Publish site");
  await waitForText(
    page,
    "Publish a new live version from current eligible public entries? Studio builds it separately from the preview and excludes drafts.",
  );
  await clickText(
    page,
    '[role="dialog"] button, [role="alertdialog"] button',
    "Cancel",
  );
  await waitForText(page, "Build preview");
}

/** Traffic: the period a switch in the head, and what readers read. */
export async function exerciseStudioTraffic(page: Bun.WebView): Promise<void> {
  await waitForText(
    page,
    "1,240 readers in the last 30 days, 12% more than the month before.",
  );
  await evaluatePage(page, () => {
    const pressed = document.querySelector(
      '[data-studio-page-head] [data-query-switch="days"] [aria-pressed="true"]',
    );
    if (pressed?.textContent !== "30 days")
      throw new Error("The period is not a switch in the head, on 30 days");
    const peak = document.querySelector("[data-series-peak]");
    if (peak?.getAttribute("data-series-point") !== "2026-11-20")
      throw new Error("The busiest day is not marked");
    const read = document.querySelector('[data-ranked-row="post:resilience"]');
    if (!read?.querySelector("a, button"))
      throw new Error("Most read entries do not open the entry");
    const chips = [...document.querySelectorAll("[data-chip]")].map(
      (chip) => chip.textContent,
    );
    if (chips[0] !== "Netherlands 34%" || chips.at(-1) !== "11 more")
      throw new Error(`Countries are not chips by name: ${chips.join(", ")}`);
  });
  // Every recorded day is its own choice, not the default again.
  await clickText(page, "[data-query-switch] button", "All");
  await waitForText(page, "readers since");
  await clickText(page, "[data-query-switch] button", "30 days");
  await waitForText(page, "1,240 readers in the last 30 days");
}

/** Publishing attention, failure review, queue options, and queue tabs. */
export async function exerciseStudioPublishing(
  page: Bun.WebView,
): Promise<void> {
  await waitForText(page, "Notes from the rhizome");
  await evaluatePage(page, () => {
    if (
      !document
        .querySelector("[data-studio-page-head]")
        ?.textContent.includes("1 failed · 14 published") ||
      document.querySelector('[data-block-id="publishing-summary"]')
    )
      throw Error(
        "Published totals belong in the page head, not a separate body panel",
      );
  });
  // One board from draft to out the door, with what waits for its time;
  // a failure waits in its column with its reason and the verb that sends
  // it back to the queue.
  await evaluatePage(page, () => {
    const cells = [...document.querySelectorAll("[data-matrix-cell]")];
    if (cells.length !== 5)
      throw new Error(`The board shows ${cells.length} columns, not 5`);
    if (!cells.some((cell) => cell.textContent.includes("Scheduled")))
      throw new Error("The board lost its Scheduled column");
    const failed = cells[0];
    if (
      !failed?.textContent.includes("Failed") ||
      failed.getBoundingClientRect().top >= innerHeight
    )
      throw new Error("Unresolved failures must be visible first on the board");
    const retry = [...failed.querySelectorAll("button")].find((button) =>
      button.textContent.includes("Retry"),
    );
    if (
      !failed.textContent.includes(
        "Provider rejected the last delivery attempt.",
      ) ||
      !failed.textContent.includes("Retries: 1") ||
      !retry ||
      retry.disabled
    )
      throw new Error("The Failed column lost its reason or its retry");
    const drafts = cells.find((cell) => cell.textContent.includes("Drafts"));
    const unready = [...(drafts?.querySelectorAll("li") ?? [])].find((item) =>
      item.textContent.includes("Urban sensing"),
    );
    const canQueue = [...(unready?.querySelectorAll("button") ?? [])].some(
      (button) =>
        /queue|schedule/i.test(button.textContent) && !button.disabled,
    );
    if (!unready?.textContent.includes("Needs excerpt") || canQueue)
      throw new Error("A draft missing its excerpt must not be queueable");
  });
  await clickText(page, "button", "Schedule or queue");
  await waitForSelector(page, '[role="dialog"] input[type="datetime-local"]');
  await waitForText(page, "Queue for next run");
  await clickSelector(page, '[role="dialog"] [aria-label="Close"]');
  await waitForPage("draft schedule closed", () =>
    evaluatePage(page, () => !document.querySelector('[role="dialog"]')),
  );
  await clickText(page, "button", "Queue options");
  await waitForSelector(page, '[role="dialog"]');
  await evaluatePage(page, () => {
    const buttons = [
      ...document.querySelectorAll<HTMLButtonElement>('[role="dialog"] button'),
    ];
    for (const label of ["Move up", "Move down"]) {
      const button = buttons.find((node) => node.textContent.includes(label));
      if (!button?.disabled)
        throw new Error(
          "Single-item destination must retain disabled reorder boundaries",
        );
    }
    if (
      !buttons.some(
        (button) =>
          button.textContent.includes("Back to drafts") && !button.disabled,
      )
    )
      throw new Error("Queue options lost removal");
  });
  await clickSelector(page, '[role="dialog"] [aria-label="Close"]');
  await waitForPage("queue options closed", () =>
    evaluatePage(page, () => !document.querySelector('[role="dialog"]')),
  );
  await waitForText(page, "One entry is being prepared");
  await waitForText(page, "Quiet infrastructure");
  // Reviewing the queue scrolls the phone. Record the opening view, not that scroll position.
  await evaluatePage(page, () => {
    document
      .querySelector("[data-studio-page-head]")
      ?.scrollIntoView({ block: "start" });
  });
}

/**
 * Account lists available destinations up front. Compact screens show one
 * panel at a time; the index remains alongside it on desktop.
 */
export async function exerciseStudioAccount({
  page,
  viewport,
  climate,
}: VisualCase): Promise<void> {
  await evaluatePage(page, () => {
    if (document.querySelector('[role="tab"], [role="tabpanel"]'))
      throw new Error("The account page must not use tabs");
    const titles = [
      ...document.querySelectorAll("section[data-account-section] > h2"),
    ].map((heading) => heading.textContent.trim());
    if (
      titles.join("/") !==
      "Profile/Appearance/Security/Linked brains/Linked identities/Mailbox"
    )
      throw new Error(`Account sections out of order: ${titles.join("/")}`);
    const index = document.querySelector<HTMLElement>("[data-account-index]");
    if (
      !index ||
      !document
        .querySelector("[data-account-role]")
        ?.textContent.includes("Rover Collective")
    )
      throw new Error("Account index or active Brain missing");
    const links = [...index.querySelectorAll("a")];
    if (links.length !== 4 || index.scrollWidth > index.clientWidth)
      throw new Error(
        "Expected four visible account destinations without sideways scrolling",
      );
    for (const link of links) {
      const box = link.getBoundingClientRect();
      if (
        box.height < 44 ||
        link.scrollWidth > link.clientWidth ||
        box.left < 0 ||
        box.right > innerWidth ||
        box.bottom > innerHeight - (innerWidth <= 640 ? 64 : 0)
      )
        throw new Error(`Account destination cut off: ${link.textContent}`);
    }
    if (
      innerWidth <= 900 &&
      document.querySelector(".account-sections > div:not([hidden])")
    )
      throw new Error("Compact Account must start with the index alone");
  });
  if (viewport.width <= 900) {
    await settleVisualCapture(page);
    const indexName = `studio-account-index-${viewport.width}x${viewport.height}-${climate}`;
    await recordVisualCapture(`${indexName}.png`, await screenshot(page));
    await auditAccessibility(page, indexName);
  }
  for (const [anchor, name] of [
    ["account-appearance", "appearance"],
    ["account-identities", "identities"],
    ["account-sign-in", "sign-in"],
    ["account-profile", null],
  ] as const) {
    await evaluatePageWith(
      page,
      (id) => {
        const link = [
          ...document.querySelectorAll<HTMLAnchorElement>(
            "[data-account-index] a",
          ),
        ].find(
          (candidate) =>
            candidate.getAttribute("aria-controls") === id &&
            candidate.offsetParent !== null,
        );
        if (!link) throw new Error(`No visible index link to ${id}`);
        link.click();
      },
      anchor,
    );
    await waitForPage(`account section ${anchor} in view`, () =>
      evaluatePageWith(
        page,
        (id) => {
          const heading = document.querySelector(`#${id} > h2`);
          const bar = document
            .querySelector(".studio > .studio-chrome")
            ?.getBoundingClientRect();
          const box = heading?.getBoundingClientRect();
          // On a phone the top bar stays over the page; the heading clears it.
          const floor = innerWidth <= 640 && bar ? bar.bottom : 0;
          const marked =
            innerWidth <= 900
              ? !document.querySelector("[data-account-index]") &&
                [
                  ...document.querySelectorAll(
                    '[aria-label="Back to Account"]',
                  ),
                ].some((el) => el.getBoundingClientRect().height >= 44)
              : document.querySelector(
                  `[aria-current="true"][aria-controls="${id}"]`,
                );
          return Boolean(
            box &&
            box.height > 0 &&
            marked &&
            box.top >= floor - 1 &&
            box.top < innerHeight / 2 &&
            document.querySelectorAll(".account-sections > div:not([hidden])")
              .length === 1,
          );
        },
        anchor,
      ),
    );
    if (name) {
      await settleVisualCapture(page);
      await auditAccessibility(
        page,
        `studio-account-${name}-${viewport.width}x${viewport.height}-${climate}`,
      );
      await recordVisualCapture(
        `studio-account-${name}-${viewport.width}x${viewport.height}-${climate}.png`,
        await screenshot(page),
      );
    }
    if (anchor === "account-identities") {
      await evaluatePage(page, () =>
        document
          .getElementById("account-settings-mailbox")
          ?.scrollIntoView({ block: "start" }),
      );
      await settleVisualCapture(page);
      await recordVisualCapture(
        `studio-account-mailbox-${viewport.width}x${viewport.height}-${climate}.png`,
        await screenshot(page),
      );
      await clickText(page, "button", "Disconnect mailbox");
      await waitForText(page, "Disconnect your mailbox?");
      await clickText(page, '[role="alertdialog"] button', "Cancel");
      await waitForPage("disconnect confirmation closed", () =>
        evaluatePage(
          page,
          () => !document.querySelector('[role="alertdialog"]'),
        ),
      );
    }
    if (anchor === "account-sign-in")
      await exercisePasskeyRename(page, viewport, climate);
    if (viewport.width <= 900 && name) {
      await clickSelector(
        page,
        viewport.width <= 640
          ? ".studio-chrome-back"
          : 'main [aria-label="Back to Account"]',
      );
      await waitForPage("account index restores the last destination", () =>
        evaluatePageWith(
          page,
          (id) => document.activeElement?.getAttribute("aria-controls") === id,
          anchor,
        ),
      );
    }
  }
}

/**
 * Rename turns a passkey's name into a labeled field that takes focus, with
 * Save and Cancel beside it; Escape puts the name back and returns focus to
 * Rename, without asking the brain anything.
 */
async function exercisePasskeyRename(
  page: Bun.WebView,
  viewport: VisualCase["viewport"],
  climate: VisualCase["climate"],
): Promise<void> {
  const rename = 'button[aria-label="Rename MacBook passkey"]';
  await evaluatePageWith(
    page,
    (selector) => {
      const names = [
        ...document.querySelectorAll(
          "#account-sign-in [data-account-passkey] [data-account-row-name]",
        ),
      ].map((name) => name.textContent);
      if (names.join("/") !== "MacBook passkey/Phone passkey")
        throw new Error(`Passkeys misnamed: ${names.join("/")}`);
      const button = document.querySelector<HTMLElement>(selector);
      if (button?.textContent !== "Rename")
        throw new Error("Rename missing beside the passkey name");
      // Quiet beside the name: on its line, not pushed under it.
      const name = button
        .closest("[data-account-passkey]")
        ?.querySelector("[data-account-row-name]")
        ?.getBoundingClientRect();
      const box = button.getBoundingClientRect();
      if (
        !name ||
        Math.abs(box.top + box.height / 2 - (name.top + name.height / 2)) > 4
      )
        throw new Error("Rename sits off the passkey name's line");
      button.scrollIntoView({ block: "center" });
    },
    rename,
  );
  await clickSelector(page, rename);
  await waitForPage("passkey name field focused", () =>
    evaluatePage(
      page,
      () =>
        document.activeElement?.matches(
          'input[data-account-passkey-name][aria-label="Name for MacBook passkey"]',
        ) ?? false,
    ),
  );
  await evaluatePage(page, () => {
    const input = document.querySelector<HTMLInputElement>(
      "input[data-account-passkey-name]",
    );
    if (input?.value !== "MacBook passkey")
      throw new Error("The name field must start from the current name");
    const form = input.form;
    const labels = [...(form?.querySelectorAll("button") ?? [])].map(
      (button) => button.textContent,
    );
    if (labels.join("/") !== "Save/Cancel")
      throw new Error(`Rename offers ${labels.join("/")}, not Save/Cancel`);
    const row = input.closest<HTMLElement>("[data-account-passkey]");
    if (row && row.scrollWidth > row.clientWidth + 1)
      throw new Error("The passkey name field overflows its row");
  });
  await settleVisualCapture(page);
  await recordVisualCapture(
    `studio-account-passkey-rename-${viewport.width}x${viewport.height}-${climate}.png`,
    await screenshot(page),
  );
  await auditAccessibility(
    page,
    `studio-account-passkey-rename-${viewport.width}x${viewport.height}-${climate}`,
  );
  await pressKey(page, ESCAPE_KEY);
  await waitForPage("rename cancelled and focus back on Rename", () =>
    evaluatePageWith(
      page,
      (selector) =>
        !document.querySelector("input[data-account-passkey-name]") &&
        document.activeElement === document.querySelector(selector) &&
        document.querySelector(
          "#account-sign-in [data-account-passkey] [data-account-row-name]",
        )?.textContent === "MacBook passkey",
      rename,
    ),
  );
}

/**
 * Two entries are picked by their marks: the page's action becomes Refine
 * and the head says how many are picked. The confirm surface opens the one
 * confirmation and waits for the brain's answer, which enables Refine.
 */
export async function exerciseStudioRefine({
  page,
  surface,
}: VisualCase): Promise<void> {
  await waitForSelector(page, "[data-studio-pick]");
  await evaluatePage(page, () => {
    const marks =
      document.querySelectorAll<HTMLButtonElement>("[data-studio-pick]");
    if (marks.length < 2) throw new Error("Refine marks missing");
    marks[0]?.click();
    marks[1]?.click();
  });
  await waitForText(page, "2 picked of 54");
  await evaluatePage(page, () => {
    const picked = document.querySelectorAll(
      '[data-studio-pick][aria-checked="true"]',
    ).length;
    if (picked !== 2) throw new Error(`Expected 2 picked marks, got ${picked}`);
    if (document.querySelector("[data-studio-library-new]"))
      throw new Error("New must give way to Refine while entries are picked");
  });
  if (surface !== "studio-refine-confirm") return;
  await evaluatePage(page, () => {
    // The head's action on desktop, the action bar's on a phone.
    const visible = [
      ...document.querySelectorAll<HTMLButtonElement>(
        "[data-studio-library-refine], [data-studio-refine-action] button:last-child",
      ),
    ].find((button) => button.getClientRects().length > 0);
    if (!visible) throw new Error("Refine action missing");
    visible.click();
  });
  await waitForSelector(page, '[role="alertdialog"]');
  await waitForText(page, "Refine 2 field notes into one?");
  await waitForPage("the brain's confirmation", () =>
    page.evaluate<boolean>(
      '[...document.querySelectorAll(\'[role="alertdialog"] button\')].some((button) => button.textContent.trim() === "Refine")',
    ),
  );
}
