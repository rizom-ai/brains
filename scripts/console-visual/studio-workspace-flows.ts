import {
  type VisualCase,
  auditStudioAccessibility,
  recordVisualCapture,
  saveArtifactScreenshot,
  screenshot,
  settleVisualCapture,
} from "./capture";
import {
  clickSelector,
  clickText,
  evaluatePage,
  evaluatePageWith,
  fillLabel,
  waitForPage,
  waitForSelector,
  waitForText,
} from "./page";
import { verifyCollectionFiltersFit } from "./studio-checks";

/**
 * Desktop collapses the sidebar, then browses Publish without leaving the
 * document; phone opens the context sheet. Collapsed surfaces capture the
 * folded state.
 */
export async function exerciseStudioNavigation({
  page,
  surface,
  viewport,
}: VisualCase): Promise<void> {
  if (viewport.width > 900) {
    await clickSelector(page, ".studio-navigation-collapse");
    await waitForPage("collapsed shell width", () =>
      page.evaluate<boolean>(
        'Math.round(document.querySelector(".rail").getBoundingClientRect().width) === 68 && !document.querySelector(".studio-leaf-rail")',
      ),
    );
    const currentPath = await page.evaluate<string>("location.pathname");
    await clickText(page, ".studio-area-link", "Publish");
    if ((await page.evaluate<string>("location.pathname")) !== currentPath) {
      throw new Error(
        "Browsing Publish navigated away from the current document",
      );
    }
    await waitForSelector(
      page,
      '.studio-leaf-rail[aria-label="Publish destinations"]',
    );
    await waitForPage("area click expands shell", () =>
      page.evaluate<boolean>(
        'Math.round(document.querySelector(".rail").getBoundingClientRect().width) === 232',
      ),
    );
    if (surface.endsWith("-collapsed"))
      await clickSelector(page, ".studio-navigation-collapse");
  } else {
    // The page is in Library, so its tab opens Library's pages.
    await clickSelector(page, '[data-studio-tab="library"]');
    await waitForSelector(page, ".studio-tab-sheet");
  }
}

/** Pages, searches, filters, and walks history through the library. */
export async function exerciseStudioLibrary({
  page,
  viewport,
  climate,
}: VisualCase): Promise<void> {
  await waitForText(page, "1–25 of 54");
  await clickText(page, ".listing-pagination button", "Next");
  await waitForText(page, "26–50 of 54");
  await waitForText(page, "Archive note 22");
  await clickText(page, ".listing-pagination button", "Previous");
  await waitForText(page, "A console that travels well");
  await waitForText(page, "1–25 of 54");
  await clickText(page, ".listing-pagination button", "Next");
  await fillLabel(page, "Search title or content", "Archive note 22");
  // One page of results has no pager; the filter bar states the match.
  await waitForText(page, "1 match");
  await evaluatePage(page, () => {
    if (new URLSearchParams(location.search).has("offset"))
      throw new Error("Searching must reset collection offset");
  });
  await clickText(
    page,
    ".studio-collection-controls summary",
    "Filter and sort",
  );
  await verifyCollectionFiltersFit(page);
  await settleVisualCapture(page);
  const filtersName = `studio-library-filters-${viewport.width}x${viewport.height}-${climate}`;
  await auditStudioAccessibility(page, filtersName);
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
  await auditStudioAccessibility(page, compactName);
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
  // Publishing is the head's one action, and it asks first.
  await clickText(page, "button", "Publish site");
  await waitForText(page, "Build and publish the production site now?");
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
        ?.textContent.includes("14 published") ||
      document.querySelector('[data-block-id="publishing-summary"]')
    )
      throw Error(
        "Published totals belong in the page head, not a separate body panel",
      );
  });
  // One board from draft to out the door; a failure waits in its column
  // with its reason and the verb that sends it back to the queue.
  await evaluatePage(page, () => {
    const cells = [...document.querySelectorAll("[data-matrix-cell]")];
    if (cells.length !== 4)
      throw new Error(`The board shows ${cells.length} columns, not 4`);
    const failed = cells.find((cell) => cell.textContent.includes("Failed"));
    const retry = [...(failed?.querySelectorAll("button") ?? [])].find(
      (button) => button.textContent.includes("Retry"),
    );
    if (
      !failed?.textContent.includes(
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
    const queue = [...(unready?.querySelectorAll("button") ?? [])].find(
      (button) => button.textContent.includes("Queue"),
    );
    if (!unready?.textContent.includes("Needs excerpt") || !queue?.disabled)
      throw new Error("A draft missing its excerpt must not be queueable");
  });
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
}

/** Exercises the real account tabs, including native hidden-panel layout. */
export async function exerciseStudioAccount({
  page,
  viewport,
  climate,
}: VisualCase): Promise<void> {
  for (const index of [1, 2, 3, 0]) {
    await evaluatePageWith(
      page,
      (tabIndex) => {
        const tab = document.querySelectorAll<HTMLElement>(
          '.account-details [role="tab"]',
        )[tabIndex];
        if (!tab) throw new Error("Account section missing");
        tab.focus();
        tab.dispatchEvent(
          new KeyboardEvent("keydown", { key: "Enter", bubbles: true }),
        );
      },
      index,
    );
    await waitForSelector(
      page,
      `.account-details [role="tab"]:nth-child(${index + 1})[aria-selected="true"]`,
    );
    await evaluatePage(page, () => {
      const panels = [
        ...document.querySelectorAll<HTMLElement>(
          '.account-details [role="tabpanel"]',
        ),
      ];
      if (
        panels.filter((panel) => getComputedStyle(panel).display !== "none")
          .length !== 1
      )
        throw new Error("Inactive account sections must stay hidden");
      const selected = document.querySelector<HTMLElement>(
        '.account-details [role="tab"][aria-selected="true"]',
      );
      const list = selected
        ?.closest('[role="tablist"]')
        ?.getBoundingClientRect();
      const rect = selected?.getBoundingClientRect();
      if (
        !list ||
        !rect ||
        rect.left < list.left - 1 ||
        rect.right > list.right + 1
      )
        throw new Error("Selected account tab must remain fully visible");
    });
    if (index === 3) {
      await clickSelector(
        page,
        '.account-details [role="tabpanel"]:not([hidden]) summary',
      );
    }
    if (index !== 0) {
      await settleVisualCapture(page);
      await recordVisualCapture(
        `studio-account-${index === 1 ? "security" : index === 2 ? "identities" : "settings"}-${viewport.width}x${viewport.height}-${climate}.png`,
        await screenshot(page),
      );
    }
  }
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
