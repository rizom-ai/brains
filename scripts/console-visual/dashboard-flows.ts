import {
  type VisualCase,
  auditAccessibility,
  saveArtifactScreenshot,
} from "./capture";
import {
  verifyDashboardChrome,
  verifyDashboardSummary,
  verifyDashboardTextFloor,
  verifyMapAccessibility,
  verifyMapLabels,
  verifyMapMotion,
} from "./dashboard-checks";
import {
  clickSelector,
  evaluatePage,
  evaluatePageWith,
  navigateToNetworkIdle,
} from "./page";

/**
 * Verifies the Dashboard chrome and Overview, keeps System evidence for the
 * default surface, and opens the tab a section surface captures.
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
    const previousHash = await evaluatePage(page, () => window.location.hash);
    await clickSelector(page, '[data-dashboard-tab-link="system"]');
    await evaluatePage(page, async () => {
      await document.fonts.ready;
      window.scrollTo(0, 0);
    });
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
    await clickSelector(page, '[data-dashboard-tab-link="overview"]');
    await evaluatePageWith(
      page,
      (hash) => {
        window.history.replaceState(
          null,
          "",
          window.location.pathname + window.location.search + hash,
        );
        window.scrollTo(0, 0);
      },
      previousHash,
    );
  }
  if (surface === "dashboard-knowledge" || surface === "dashboard-network") {
    const tab = surface === "dashboard-knowledge" ? "knowledge" : "network";
    await clickSelector(page, `[data-dashboard-tab-link="${tab}"]`);
    await evaluatePage(page, () => window.scrollTo(0, 0));
    await verifyDashboardTextFloor(page, context);
    await verifyMapLabels(page, context);
    await verifyMapAccessibility(page, context, tab);
  }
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
      panel.hidden ||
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
    window.scrollTo(0, 0);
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
    await clickSelector(page, `[data-dashboard-tab-link="${tab}"]`);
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
        window.scrollTo(0, 0);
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
    window.scrollTo(0, 0);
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
