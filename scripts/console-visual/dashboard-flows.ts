import {
  type VisualCase,
  auditAccessibility,
  saveArtifactScreenshot,
} from "./capture";
import {
  verifyDashboardSummary,
  verifyDashboardTextFloor,
} from "./dashboard-checks";
import { verifyDashboardChrome } from "./dashboard-chrome-checks";
import {
  verifyMapAccessibility,
  verifyMapLabels,
  verifyMapMotion,
} from "./dashboard-map-checks";
import {
  clickSelector,
  evaluatePage,
  evaluatePageWith,
  navigateToNetworkIdle,
  waitForPage,
  waitForSelector,
} from "./page";

/**
 * Verifies the Dashboard chrome and Overview, keeps System evidence for the
 * default surface, and follows the links to the map chapters.
 */
export async function exerciseDashboard({
  page,
  surface,
  viewport,
  climate,
}: VisualCase): Promise<void> {
  await verifyDashboardChrome(page);
  await verifyDashboardSummary(page);
  const context = `${surface} ${viewport.width}x${viewport.height} ${climate}`;
  if (surface === "dashboard") {
    await verifyDashboardTextFloor(page, `${context} overview`);
    await verifyExplorer(page, context);
    await clickSelector(page, ".brain-menu summary");
    await clickSelector(page, '.brain-index a[href="#connect"]');
    await clickSelector(page, ".brain-health summary");
    await evaluatePage(page, () =>
      document.getElementById("system")?.scrollIntoView(),
    );
    await verifyDashboardTextFloor(page, `${context} system`);
    await auditAccessibility(
      page,
      `dashboard-system-${viewport.width}x${viewport.height}-${climate}`,
    );
    await saveArtifactScreenshot(
      page,
      `dashboard-system-${viewport.width}x${viewport.height}-${climate}.png`,
    );
    if (viewport.width <= 720) {
      await evaluatePage(page, () =>
        document
          .querySelector(".system-checks-card")
          ?.scrollIntoView({ block: "start" }),
      );
      await saveArtifactScreenshot(
        page,
        `dashboard-system-checks-${viewport.width}x${viewport.height}-${climate}.png`,
      );
    }
    if (viewport.width <= 900) {
      await evaluatePage(page, () =>
        document
          .querySelector(".system-runtime-card")
          ?.scrollIntoView({ block: "start" }),
      );
      await saveArtifactScreenshot(
        page,
        `dashboard-system-reference-${viewport.width}x${viewport.height}-${climate}.png`,
      );
    }
    await evaluatePage(page, () =>
      window.scrollTo(0, document.body.scrollHeight),
    );
    await clickSelector(page, ".brain-top:not([hidden])");
    await waitForPage("Back to top keeps About open and focuses home", () =>
      evaluatePage(
        page,
        () =>
          window.scrollY === 0 &&
          location.hash === "#connect" &&
          document.activeElement?.matches(".brain-home") === true,
      ),
    );
    await clickSelector(page, ".brain-health summary");
    await clickSelector(page, '.brain-footer [href="#overview"]');
    await waitForSelector(page, "#overview:target");
    await clickSelector(page, '.brain-footer [href="#connect"]');
    await waitForSelector(page, "#connect:target");
    await clickSelector(page, ".brain-home");
  }
  if (surface === "dashboard-knowledge" || surface === "dashboard-network") {
    const tab = surface === "dashboard-knowledge" ? "knowledge" : "network";
    await clickSelector(page, `.brain-branch[href="#${tab}"]`);
    await verifyMapLabels(page, context);
    await verifyDashboardTextFloor(page, context);
    await verifyMapAccessibility(page, context, tab);
  }
}

async function verifyExplorer(
  page: Bun.WebView,
  context: string,
): Promise<void> {
  await clickSelector(page, '.brain-features a[href="#questions-0"]');
  await waitForPage("published answer and its two source groups", () =>
    evaluatePage(
      page,
      () =>
        document.querySelectorAll(".brain-reading:target select option")
          .length === 3,
    ),
  );
  await verifyDashboardTextFloor(page, `${context} published answer`);
  await evaluatePage(page, () => {
    const select = document.querySelector<HTMLSelectElement>(
      ".brain-reading:target select",
    );
    if (!select) throw new Error("Missing source filter");
    select.value = "Atlas";
    select.dispatchEvent(new Event("change"));
    const rows = document.querySelectorAll(
      ".brain-reading:target [data-source]:not([hidden])",
    );
    if (
      rows.length !== 2 ||
      [...rows].some((row) => row.getAttribute("data-source") !== "Atlas")
    )
      throw new Error("A source branch must select exactly its own citations");
  });
  await clickSelector(page, ".brain-reading:target .brain-back");
  await clickSelector(page, '.brain-branch[href="#knowledge"]');
  await clickSelector(page, '.brain-follow[href="#threads"]');
  await waitForPage("trace shared words", () =>
    evaluatePage(
      page,
      () =>
        document.querySelectorAll("#threads:target .thread-pack").length >= 2,
    ),
  );
  await evaluatePage(page, () => {
    for (const button of document.querySelectorAll<HTMLButtonElement>(
      ".thread-words button",
    )) {
      button.click();
      const highlights = document.querySelectorAll(".thread-pack mark");
      if (
        highlights.length < 2 ||
        [...highlights].some(
          (mark) =>
            mark.textContent.toLowerCase().replace(/s$/, "") !==
            button.textContent.toLowerCase().replace(/s$/, ""),
        )
      )
        throw new Error("Threads must show matching excerpts");
    }
  });
  await clickSelector(page, "#threads .brain-back");
  await waitForPage("open topic index", () =>
    evaluatePage(
      page,
      () =>
        location.hash === "#knowledge" &&
        !!document.querySelector("#topics input")?.checkVisibility(),
    ),
  );
  await evaluatePage(page, () => {
    const filter = document.querySelector<HTMLInputElement>("#topics input");
    if (!filter) throw new Error("Missing topic filter");
    filter.value = "collaboration";
    filter.dispatchEvent(new Event("input", { bubbles: true }));
    const pins = document.querySelectorAll(
      "#topics .brain-results a:not([hidden])",
    );
    if (pins.length !== 1 || pins[0]?.textContent !== "Human–AI collaboration")
      throw new Error("Topic filter lost its branch");
    filter.value = "";
    filter.dispatchEvent(new Event("input", { bubbles: true }));
  });
  await clickSelector(page, "#topics .brain-results a");
  await clickSelector(page, ".brain-reading:target [data-topic-link]");
  await waitForPage("selected topic and backlink", () =>
    evaluatePage(
      page,
      () =>
        document
          .querySelector('[data-selected-topic][href="#topics-0"]')
          ?.checkVisibility() === true,
    ),
  );
  await clickSelector(page, ".brain-screen:has(#knowledge) .brain-back");
  await clickSelector(page, '.brain-branch[href="#skills"]');
  await waitForPage("editable skill example", () =>
    evaluatePage(
      page,
      () =>
        document.querySelector("#skills:target textarea")?.checkVisibility() ===
        true,
    ),
  );
  await evaluatePage(page, () => {
    const example =
      document.querySelector<HTMLTextAreaElement>("#skills textarea");
    if (!example) throw new Error("Missing skill example");
    example.value = "How would this work for our team?";
    example.dispatchEvent(new Event("input", { bubbles: true }));
  });
  await clickSelector(page, "#skills [data-use-example]");
  await waitForPage("editable, unsent question", () =>
    evaluatePage(
      page,
      () =>
        document.querySelector<HTMLTextAreaElement>("dialog[open] textarea")
          ?.value === "How would this work for our team?" &&
        location.hash === "#skills",
    ),
  );
  await clickSelector(page, "dialog [data-close-draft]");
  await waitForPage("return to skill without losing edits", () =>
    evaluatePage(
      page,
      () =>
        !history.state?.readingDraft &&
        !document.querySelector("dialog[open]") &&
        document.querySelector<HTMLTextAreaElement>("#skills-0 textarea")
          ?.value === "How would this work for our team?",
    ),
  );
  await clickSelector(page, "#skills .brain-back");
  await waitForPage("return to profile", () =>
    evaluatePage(
      page,
      () =>
        location.hash === "#overview" &&
        document.querySelector(".brain-voice")?.checkVisibility() === true,
    ),
  );
}

/**
 * Re-renders the Dashboard from its degraded fixtures once the default
 * capture is recorded: a waiting brain, empty maps, a declarative network,
 * and a dense atlas.
 */
export async function verifyDashboardFixtureStates(
  visualCase: VisualCase,
): Promise<void> {
  await verifyWaitingSystem(visualCase);
  await verifyEmptyMaps(visualCase);
  await verifyDeclarativeNetwork(visualCase);
  await verifyDenseAtlas(visualCase);
}

async function verifyWaitingSystem({
  page,
  viewport,
  climate,
  origin,
}: VisualCase): Promise<void> {
  await navigateToNetworkIdle(
    page,
    `${origin}/dashboard?climate=${climate}&fixture-state=waiting#system`,
  );
  await evaluatePage(page, async () => {
    await document.fonts.ready;
    const panel = document.getElementById("system");
    if (
      !panel ||
      !panel.closest("details")?.open ||
      !panel.querySelector('[data-status-summary="warn"]') ||
      // Degraded readiness warns; empty maps are a state, not a fault.
      panel.querySelectorAll('tbody tr[data-tone="warn"]').length !== 1 ||
      panel.querySelectorAll('tbody tr[data-tone="neutral"]').length !== 2
    )
      throw new Error(
        "Production System rendering lost degraded/waiting states",
      );
    if (!panel.textContent.includes("The brain reports degraded operation"))
      throw new Error("Missing degraded readiness diagnostic");
    // Guest chat is off: its door is listed as off, never as an outage.
    if (!panel.querySelector('.system-surfaces-card li[data-tone="neutral"]'))
      throw new Error("A switched-off door lost its off state");
    panel.scrollIntoView();
  });
  await verifyDashboardTextFloor(
    page,
    `waiting system ${viewport.width} ${climate}`,
  );
  await auditAccessibility(
    page,
    `dashboard-system-waiting-${viewport.width}x${viewport.height}-${climate}`,
  );
  await saveArtifactScreenshot(
    page,
    `dashboard-system-waiting-${viewport.width}x${viewport.height}-${climate}.png`,
  );
}

async function verifyEmptyMaps({
  page,
  viewport,
  climate,
}: VisualCase): Promise<void> {
  for (const tab of ["knowledge", "network"] as const) {
    await clickSelector(page, ".brain-menu summary");
    await clickSelector(page, `.brain-index a[href="#${tab}"]`);
    await evaluatePageWith(
      page,
      (section) => {
        const panel = document.getElementById(section);
        const frame = panel?.querySelector<HTMLElement>(".map-field");
        const empty = frame?.querySelector(".map-empty");
        if (
          !panel ||
          panel.hidden ||
          !frame ||
          !empty ||
          frame.querySelector("svg") ||
          Math.abs(empty.getBoundingClientRect().width - frame.clientWidth) >
            1 ||
          getComputedStyle(empty).minHeight !==
            (window.innerWidth <= 720 ? "260px" : "360px")
        )
          throw new Error("Empty map lost its full-width reading state");
        panel.scrollIntoView();
      },
      tab,
    );
    await verifyDashboardTextFloor(
      page,
      `empty ${tab} ${viewport.width} ${climate}`,
    );
    await auditAccessibility(
      page,
      `dashboard-${tab}-empty-${viewport.width}x${viewport.height}-${climate}`,
    );
    await saveArtifactScreenshot(
      page,
      `dashboard-${tab}-empty-${viewport.width}x${viewport.height}-${climate}.png`,
    );
  }
}

async function verifyDeclarativeNetwork({
  page,
  viewport,
  climate,
  origin,
}: VisualCase): Promise<void> {
  await navigateToNetworkIdle(
    page,
    `${origin}/dashboard?climate=${climate}&fixture-state=declarative-network#network`,
  );
  await evaluatePage(page, async () => {
    await document.fonts.ready;
    const frame = document.querySelector<HTMLElement>(".proximity-map-field");
    const graphic = frame?.querySelector("svg");
    if (!frame || !graphic)
      throw new Error("Missing declarative network frame");
    if (
      graphic.getAttribute("viewBox") !== "0 0 980 560" ||
      Math.abs(
        graphic.getBoundingClientRect().width / frame.clientWidth -
          (window.innerWidth <= 720 ? 2 : 1),
      ) > 0.01 ||
      getComputedStyle(graphic).minHeight !==
        (window.innerWidth <= 720 ? "260px" : "360px") ||
      !getComputedStyle(frame).backgroundImage.includes("radial-gradient")
    )
      throw new Error("Declarative network lost its compiled projection frame");
    document.getElementById("network")?.scrollIntoView();
  });
  await verifyMapMotion(page);
  await verifyDashboardTextFloor(
    page,
    `declarative network ${viewport.width} ${climate}`,
  );
  await verifyMapLabels(
    page,
    `declarative network ${viewport.width} ${climate}`,
  );
  await verifyMapAccessibility(
    page,
    `declarative network ${viewport.width} ${climate}`,
    "network",
  );
  await auditAccessibility(
    page,
    `dashboard-network-declarative-${viewport.width}x${viewport.height}-${climate}`,
  );
  await saveArtifactScreenshot(
    page,
    `dashboard-network-declarative-${viewport.width}x${viewport.height}-${climate}.png`,
  );
}

async function verifyDenseAtlas({
  page,
  viewport,
  climate,
  origin,
}: VisualCase): Promise<void> {
  await navigateToNetworkIdle(
    page,
    `${origin}/dashboard?climate=${climate}&fixture-state=dense-map#knowledge`,
  );
  await evaluatePage(page, async () => {
    await document.fonts.ready;
    const index = document.querySelector<HTMLElement>("[data-map-index]");
    const controlsPanel = index?.closest("details");
    if (controlsPanel) controlsPanel.open = true;
    const remainder = index?.querySelector("[data-map-index-remainder]");
    const note = index?.querySelector("[data-map-index-note]");
    const controls = index?.querySelectorAll("button");
    if (!index || !remainder || !note || controls?.length !== 8)
      throw new Error("Dense atlas lost its bounded index and remainder");
    if (
      !remainder.textContent.includes("12 more topics") ||
      index.scrollWidth > index.clientWidth + 1
    )
      throw new Error("Dense atlas lost source detail or bounds");
    if (
      window.innerWidth > 720 &&
      note.getBoundingClientRect().top <
        remainder.getBoundingClientRect().bottom - 1
    )
      throw new Error("Dense atlas guidance overlaps its remainder");
    if (
      remainder.getBoundingClientRect().top <
        Math.max(
          ...Array.from(
            controls,
            (control) => control.getBoundingClientRect().bottom,
          ),
        ) -
          1 ||
      (window.innerWidth > 720 &&
        note.getBoundingClientRect().bottom >
          index.getBoundingClientRect().bottom + 1)
    )
      throw new Error("Dense atlas clips or overlaps its full record list");
    for (const control of controls) {
      if (
        control.title !== control.querySelector("strong")?.textContent ||
        (window.innerWidth <= 720 &&
          control.getBoundingClientRect().height < 44)
      )
        throw new Error("Dense atlas lost full labels or usable controls");
    }
    const labels = Array.from(
      document.querySelectorAll<SVGTextElement>("[data-knowledge-label]"),
    );
    if (labels.length === 0 || labels.length > 7)
      throw Error("Dense atlas lost its source labels");
    // A shortened label never reads the same as another: the index names it.
    const texts = labels.map((label) => label.textContent);
    if (new Set(texts).size !== texts.length)
      throw Error("Dense atlas labels read the same");
    // Labels the 11px floor cannot fit are hidden, never shrunk; the
    // territory index beside the map still names every territory.
    const drawn = labels.filter((label) => label.checkVisibility());
    if (drawn.length === 0) throw Error("Dense atlas draws none of its labels");
    for (const label of labels) {
      if (
        // The full name lives in the label's title; SVG text takes no aria-label.
        !label.querySelector("title")?.textContent ||
        label.hasAttribute("aria-label") ||
        label.getAttribute("data-label-truncated") !== "true"
      )
        throw Error(
          "Crowded label lost its full source title or explicit truncation",
        );
      if (!drawn.includes(label)) continue;
      const box = label.getBBox();
      if (
        box.x < 4 ||
        box.x + box.width > 816 ||
        box.y < 0 ||
        box.y + box.height > 480
      )
        throw Error("Territory label is outside its SVG bounds");
      for (const other of drawn) {
        if (other === label) continue;
        const target = other.getBBox();
        if (
          box.x < target.x + target.width + 2 &&
          box.x + box.width + 2 > target.x &&
          box.y < target.y + target.height + 2 &&
          box.y + box.height + 2 > target.y
        )
          throw Error("Dense territory labels overlap");
      }
    }
    index.scrollIntoView({ block: "start" });
  });
  await verifyDashboardTextFloor(
    page,
    `dense atlas ${viewport.width} ${climate}`,
  );
  await auditAccessibility(
    page,
    `dashboard-knowledge-dense-${viewport.width}x${viewport.height}-${climate}`,
  );
  await saveArtifactScreenshot(
    page,
    `dashboard-knowledge-index-dense-${viewport.width}x${viewport.height}-${climate}.png`,
  );
}

/**
 * Opens the network map's list of agents once the capture is recorded, and
 * keeps it as audited review evidence: the map's words, open.
 */
export async function verifyAgentList({
  page,
  viewport,
  climate,
}: VisualCase): Promise<void> {
  await clickSelector(page, "#network details[data-map-list] > summary");
  await evaluatePage(page, () => {
    const list = document.querySelector<HTMLDetailsElement>(
      "#network details[data-map-list]",
    );
    if (!list?.open) throw new Error("The list of agents did not open");
    if (list.scrollWidth > list.clientWidth + 1)
      throw new Error("The open list of agents overflows its card");
    list.scrollIntoView({ block: "start" });
  });
  const name = `dashboard-network-list-${viewport.width}x${viewport.height}-${climate}`;
  await verifyDashboardTextFloor(page, name);
  await auditAccessibility(page, name);
  await saveArtifactScreenshot(page, `${name}.png`);
}
