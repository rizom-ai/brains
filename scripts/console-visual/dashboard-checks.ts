import {
  evaluatePage,
  evaluatePageWith,
  runPageChecks,
  waitForPage,
} from "./page";

export async function verifyMapMotion(page: Bun.WebView): Promise<void> {
  await page.cdp("Emulation.setEmulatedMedia", {
    features: [{ name: "prefers-reduced-motion", value: "no-preference" }],
  });
  try {
    await evaluatePage(page, () => {
      const marks = document.querySelectorAll(".atlas-terrain path");
      if (marks.length < 5) throw Error("Missing animated map marks");
      for (const mark of marks)
        if (getComputedStyle(mark).animationName === "none")
          throw Error("Map lost its compiled animation");
    });
    await page.cdp("Emulation.setEmulatedMedia", {
      features: [{ name: "prefers-reduced-motion", value: "reduce" }],
    });
    await evaluatePage(page, () => {
      if (!matchMedia("(prefers-reduced-motion: reduce)").matches)
        throw Error("Reduced-motion emulation failed");
      const marks = document.querySelectorAll(
        ".atlas-terrain path, .net-reply",
      );
      for (const mark of marks) {
        const style = getComputedStyle(mark);
        if (
          style.animationName !== "none" ||
          Number.parseFloat(style.opacity) !== 1 ||
          style.transform !== "none"
        )
          throw Error("Reduced-motion map marks are animated or hidden");
      }
      for (const path of document.querySelectorAll(".atlas-terrain path"))
        if (Number.parseFloat(getComputedStyle(path).strokeDashoffset) !== 0)
          throw Error("Reduced-motion contours did not finish drawing");
    });
  } finally {
    await page.cdp("Emulation.setEmulatedMedia", { features: [] });
  }
  await Bun.sleep(1200);
}

/** Elements and values the chrome checks hand to the checks after them. */
interface DashboardChromeState {
  header?: Element;
  knowledge?: HTMLElement;
  atlas?: HTMLElement;
  atlasSummary?: HTMLElement;
  firstTerritory?: HTMLButtonElement;
  disclosure?: HTMLDetailsElement;
  systemPanel?: HTMLElement;
  checks?: HTMLTableElement;
}

/**
 * Check the public portrait and chapters in reading order, then restore the
 * opening view after exercising the map and health disclosure.
 */
export async function verifyDashboardChrome(page: Bun.WebView): Promise<void> {
  await evaluatePage(page, async () => {
    await document.fonts.ready;
  });
  await runPageChecks<DashboardChromeState>(page, [
    documentFoundation,
    headerDestinations,
    portraitGeometry,
    climateToggle,
    chapterNavigation,
  ]);
  await evaluatePage(page, () => {
    location.hash = "knowledge";
  });
  await runPageChecks<DashboardChromeState>(page, [
    knowledgeMapFraming,
    knowledgeMapSummary,
    territorySelection,
    territoryGuidance,
    mapLegend,
    leadingTerritoryRestored,
  ]);
  await evaluatePage(page, async () => {
    location.hash = "network";
    await new Promise((resolve) =>
      requestAnimationFrame(() => requestAnimationFrame(resolve)),
    );
  });
  await runPageChecks<DashboardChromeState>(page, [
    networkVisualization,
    networkLegend,
  ]);
  await evaluatePage(page, () => {
    location.hash = "connect";
  });
  await runPageChecks<DashboardChromeState>(page, [
    systemActivation,
    panelInsets,
    systemPanelLayout,
    systemStatus,
    systemCheckMetadata,
    referenceFacts,
    runtimeMetadata,
    restorePortrait,
  ]);
}

// Page checks: serialized into the page, so each is self-contained.

function documentFoundation(): void {
  const paper = document.documentElement.dataset["climate"] === "paper";
  const bodyStyle = getComputedStyle(document.body),
    grain = getComputedStyle(document.body, "::before"),
    vignette = getComputedStyle(document.body, "::after");
  if (
    bodyStyle.fontSize !== "14px" ||
    bodyStyle.lineHeight !== "21px" ||
    bodyStyle.overflowX !== "clip" ||
    grain.opacity !== (paper ? "0.06" : "0.035") ||
    grain.mixBlendMode !== (paper ? "multiply" : "overlay") ||
    vignette.opacity !== (paper ? "0.7" : "0.55") ||
    !grain.backgroundImage.includes("feTurbulence") ||
    !vignette.backgroundImage.includes("radial-gradient") ||
    (paper && !vignette.backgroundImage.includes("-10%"))
  )
    throw Error("Compiled document foundation lost its climate treatment");
  for (const overlay of [grain, vignette])
    if (
      overlay.position !== "fixed" ||
      overlay.pointerEvents !== "none" ||
      overlay.zIndex !== "0"
    )
      throw Error(
        "Document ambience intercepts or overlays content incorrectly",
      );
}

function headerDestinations(state: DashboardChromeState): void {
  const header = document.querySelector(".public-header");
  if (
    !header ||
    header.querySelector("a")?.getAttribute("href") !== "/dashboard"
  )
    throw new Error("Dashboard lost its home link");
  if (
    header.querySelector(".public-header-ask")?.getAttribute("href") !==
      "/ask" ||
    header.querySelector(".public-header-sign-in")?.getAttribute("href") !==
      "/login"
  )
    throw new Error("Dashboard changed its guest or sign-in destinations");
  if (
    header.querySelector(".brain-tab, [data-threads-link]") ||
    !header.querySelector(".brain-invite")?.checkVisibility()
  )
    throw new Error("The header must expose Ask, not exploration modes");
  if (window.innerWidth <= 640) {
    const menu = header.querySelector<HTMLDetailsElement>(".brain-menu");
    if (!menu) throw new Error("Missing mobile index");
    menu.open = true;
    for (const link of header.querySelectorAll("a"))
      if (link.getBoundingClientRect().height < 44)
        throw new Error("Public header lost a phone touch target");
    menu.open = false;
    const description = document.querySelector(".brain-voice > p");
    if (!description || getComputedStyle(description).paddingBottom !== "0px")
      throw new Error("Phone masthead retained desktop description spacing");
  }
  state.header = header;
}

function portraitGeometry(): void {
  const intro = document.querySelector(".brain-intro");
  const voice = document.querySelector(".brain-voice")?.getBoundingClientRect();
  const art = document
    .querySelector(".brain-branches")
    ?.getBoundingClientRect();
  const invite = document.querySelector(".brain-invite");
  const footer = document.querySelector(".colophon");
  if (
    !intro ||
    !voice ||
    !art ||
    !footer ||
    invite?.getAttribute("href") !== "/ask"
  )
    throw new Error("Missing identity, portrait, invitation or footer");
  if (
    (window.innerWidth <= 970
      ? voice.bottom > art.top
      : voice.right > art.left) ||
    intro.scrollWidth > intro.clientWidth + 1
  )
    throw new Error("Portrait overlaps the identity or exceeds page bounds");
  if (window.innerWidth <= 640) {
    for (const link of document.querySelectorAll(
      ".brain-intro a:not(.canopy-mark,.branch-samples a), .colophon a, .brain-branches button",
    ))
      if (
        link.getClientRects().length &&
        link.getBoundingClientRect().height < 44
      )
        throw new Error("Public link lost its phone touch target");
  }
}

function panelInsets(): void {
  const phone = window.innerWidth <= 640;
  const cards = [...document.querySelectorAll<HTMLElement>(".card")];
  if (cards.length !== 5 || cards.some((card) => !card.closest("#system")))
    throw new Error("Only the five System panels should have card framing");
  for (const card of cards) {
    const style = getComputedStyle(card);
    const edgeAligned = card.classList.contains("system-health-card");
    // On a phone every card insets its content 14px.
    const bottom = edgeAligned ? "0px" : phone ? "14px" : "16px";
    const left = phone ? "14px" : "18px";
    const heading = card.querySelector(":scope > header");
    if (
      style.borderTopWidth !== "1px" ||
      style.paddingBottom !== bottom ||
      style.paddingLeft !== left ||
      style.containerType !== "inline-size" ||
      style.containerName !== "operator-panel" ||
      !heading ||
      getComputedStyle(heading).marginBottom !== (phone ? "10px" : "12px") ||
      card.scrollWidth > card.clientWidth + 1
    )
      throw new Error(
        "Compiled panel changed its inset, heading, containment, or bounds",
      );
  }
}

function climateToggle(state: DashboardChromeState): void {
  const { header } = state;
  if (!header) throw new Error("Dashboard lost its home link");
  const climate = header.querySelector<HTMLButtonElement>("#climateToggle");
  if (!climate) throw new Error("Missing climate control");
  if (getComputedStyle(climate).display !== "none") {
    const before = document.documentElement.getAttribute("data-climate");
    climate.click();
    if (document.documentElement.getAttribute("data-climate") === before)
      throw new Error("Climate control no longer toggles");
    climate.click();
    if (document.documentElement.getAttribute("data-climate") !== before)
      throw new Error("Climate control did not restore the selected climate");
  }
}

function chapterNavigation(): void {
  const menu = document.querySelector<HTMLDetailsElement>(".brain-menu");
  if (!menu) throw new Error("Missing public menu");
  menu.open = true;
  for (const id of ["knowledge", "network", "skills", "connect"]) {
    const link = document.querySelector<HTMLElement>(
      `.brain-index a[href="#${id}"]`,
    );
    const heading = document.querySelector(`#${id} > h2`);
    if (!link || !heading || heading.checkVisibility())
      throw new Error(
        `Missing ${id} destination or competing with the overview`,
      );
    link.focus();
    if (document.activeElement !== link)
      throw new Error(`Cannot focus ${id} link`);
  }
  menu.open = false;
  const paths = [
    ...document.querySelectorAll<HTMLAnchorElement>(".brain-branch"),
  ];
  if (
    paths.map((a) => a.hash).join(",") !== "#knowledge,#network,#skills" ||
    paths.some(
      (a) =>
        a.getBoundingClientRect().bottom > innerHeight ||
        a.scrollWidth > a.clientWidth + 1,
    )
  )
    throw new Error("All three discovery paths must fit the opening viewport");
  const marks = [...document.querySelectorAll(".canopy-mark")];
  const links = paths.flatMap((a) => [
    ...document.querySelectorAll(
      `.brain-reading[data-collection="${a.dataset["branch"]}"]`,
    ),
  ]);
  if (
    links.length !== 12 ||
    marks.length !== links.length ||
    marks.some(
      (mark, i) =>
        mark.getAttribute("href") !== `#${links[i]?.id}` ||
        mark.getAttribute("aria-label") !==
          links[i]?.querySelector("h2")?.textContent,
    )
  )
    throw new Error(
      "Canopy marks must match all seven topics, three skills and two approved peers",
    );
  if (
    document.querySelectorAll(".brain-branch").length !== 3 ||
    document.querySelectorAll(".canopy-mark.featured").length !== 3
  )
    throw new Error("Expected three branches with one featured record each");
}

function knowledgeMapFraming(state: DashboardChromeState): void {
  const atlas = document.querySelector<HTMLElement>(".knowledge-map-field");
  const atlasCanvas = atlas?.querySelector<HTMLElement>(
    ".knowledge-map-canvas",
  );
  const atlasGraphic = atlasCanvas?.querySelector("svg");
  const atlasSummary = document.querySelector<HTMLElement>(
    ".knowledge-atlas-summary",
  );
  if (!atlas || !atlasCanvas || !atlasGraphic || !atlasSummary)
    throw new Error("Missing shared map framing");
  const box = atlasGraphic.getBoundingClientRect();
  if (
    !box.width ||
    getComputedStyle(
      atlas.closest(".brain-split") ?? atlas,
    ).gridTemplateColumns.split(" ").length !==
      (window.innerWidth < 920 ? 1 : 2) ||
    Math.abs(box.width - atlasCanvas.clientWidth) > 1 ||
    Math.abs(box.height - (box.width * 480) / 820) > 1 ||
    !atlasGraphic.querySelector(".atlas-terrain path[d]")
  )
    throw new Error(
      "The terrain must fit the entire knowledge projection, even on phones",
    );
  const controls = atlas.querySelector("details");
  if (!controls || controls.open)
    throw new Error("Expected collapsed map controls");
  controls.open = true;
  const back = atlas
    .closest(".brain-screen")
    ?.querySelector<HTMLElement>(".brain-back");
  if (!back) throw new Error("Missing return to overview");
  state.knowledge = back;
  state.atlas = atlas;
  state.atlasSummary = atlasSummary;
}

function knowledgeMapSummary(state: DashboardChromeState): void {
  const { atlasSummary } = state;
  if (!atlasSummary) throw new Error("Missing shared map framing");
  const values = atlasSummary.querySelectorAll("dd strong");
  const labels = atlasSummary.querySelectorAll("dt");
  if (
    // How much of what it holds is on the map, then its topics.
    values.length !== 2 ||
    labels.length !== 2 ||
    !values[0] ||
    !labels[0] ||
    parseFloat(getComputedStyle(values[0]).fontSize) <=
      parseFloat(getComputedStyle(labels[0]).fontSize)
  )
    throw new Error("Map summary lost its numeric hierarchy");
  const originalValue = values[0].textContent;
  try {
    values[0].textContent = "1234567890".repeat(30);
    if (atlasSummary.scrollWidth > atlasSummary.clientWidth + 1)
      throw new Error("Long map summary data escaped its frame");
  } finally {
    values[0].textContent = originalValue;
  }
}

function territorySelection(state: DashboardChromeState): void {
  const { atlas } = state;
  if (!atlas) throw new Error("Missing shared map framing");
  const phoneMap = window.innerWidth <= 720;
  const territoryControls = atlas.querySelectorAll<HTMLButtonElement>(
    "[data-knowledge-zone-ref]",
  );
  const firstTerritory = territoryControls[0],
    secondTerritory = territoryControls[1];
  if (!firstTerritory || !secondTerritory)
    throw new Error("Missing source territory controls");
  for (const control of territoryControls) {
    if (
      control.classList.contains("is-active") ||
      (phoneMap && control.getBoundingClientRect().height < 44)
    )
      throw new Error(
        "Territory controls lost native-state styling or phone targets",
      );
  }
  const selectedTerritoryBackground =
    getComputedStyle(firstTerritory).backgroundColor;
  secondTerritory.focus();
  if (
    getComputedStyle(secondTerritory).backgroundColor !==
      selectedTerritoryBackground ||
    getComputedStyle(firstTerritory).backgroundColor ===
      selectedTerritoryBackground
  )
    throw new Error("Territory selection did not follow ARIA state");
  const activeZone = atlas.querySelector(
    '.knowledge-zone[data-map-active="true"]',
  );
  if (!activeZone) throw new Error("Missing selected region");
  if (
    secondTerritory.getAttribute("aria-pressed") !== "true" ||
    activeZone.getAttribute("data-knowledge-zone") !==
      secondTerritory.getAttribute("data-knowledge-zone-ref")
  )
    throw new Error("Map focus no longer traces its source territory");
  const ring = activeZone.querySelector(".knowledge-zone-ring");
  const other = atlas.querySelector(
    '[data-map-active="false"] .knowledge-zone-ring',
  );
  const members = atlas.querySelectorAll("[data-in-topic]");
  if (
    !ring ||
    !other ||
    getComputedStyle(ring).stroke === getComputedStyle(other).stroke ||
    members.length !== 2 ||
    [...members].some(
      (m) =>
        m.getAttribute("data-member-of") !==
        activeZone.getAttribute("data-knowledge-zone"),
    )
  )
    throw new Error(
      "The selected ring and its actual entries must light together",
    );
  state.firstTerritory = firstTerritory;
}

/** Leaves the map, so its guidance must sit below the source records. */
function territoryGuidance(state: DashboardChromeState): void {
  const { atlas, knowledge } = state;
  if (!atlas) throw new Error("Missing shared map framing");
  if (!knowledge) throw new Error("Missing Dashboard section links");
  const phoneMap = window.innerWidth <= 720;
  knowledge.focus();
  const indexNote = atlas.querySelector("[data-map-index-note]");
  const indexList = atlas.querySelector("ol");
  if (
    !indexNote ||
    !indexList ||
    (!phoneMap &&
      (getComputedStyle(indexNote).position === "absolute" ||
        indexNote.getBoundingClientRect().top <
          indexList.getBoundingClientRect().bottom - 1))
  )
    throw new Error("Territory guidance overlaps its source records");
}

/**
 * Each legend marker is the map's own mark for its category: same element,
 * paint, stroke, dash and opacity as a mark the map draws in that category.
 */
function mapLegend(): void {
  const items = document.querySelectorAll(
    "#knowledge .map-legend [data-map-category]",
  );
  if (items.length === 0) throw new Error("Missing compiled map legend");
  const map = document.querySelector('#knowledge svg[role="img"]');
  if (!map) throw new Error("Missing knowledge map");
  let compared = 0;
  for (const item of items) {
    const category = item.getAttribute("data-map-category") ?? "";
    const frame = item.querySelector(':scope > svg[aria-hidden="true"]');
    if (!frame || getComputedStyle(frame).width !== "14px")
      throw new Error(`Legend marker for ${category} lost its compiled frame`);
    const legendMarks = frame.querySelectorAll(`[data-map-mark="${category}"]`);
    if (legendMarks.length === 0)
      throw new Error(`Legend entry ${category} draws no mark`);
    // The last drawn instance: the leading territory is highlighted on purpose.
    const drawnMarks =
      [...map.querySelectorAll(`[data-map-mark="${category}"]`)]
        .at(-1)
        ?.parentElement?.querySelectorAll(
          `:scope > [data-map-mark="${category}"]`,
        ) ?? [];
    if (drawnMarks.length === 0) continue;
    if (drawnMarks.length !== legendMarks.length)
      throw new Error(`Legend marker for ${category} differs from the map`);
    for (const [index, legendMark] of [...legendMarks].entries()) {
      const drawn = drawnMarks[index];
      if (drawn?.tagName !== legendMark.tagName)
        throw new Error(`Legend marker for ${category} has another shape`);
      const legendStyle = getComputedStyle(legendMark),
        drawnStyle = getComputedStyle(drawn);
      for (const property of [
        "fill",
        "stroke",
        "stroke-width",
        "stroke-dasharray",
        "stroke-opacity",
        "opacity",
      ])
        if (
          legendStyle.getPropertyValue(property) !==
          drawnStyle.getPropertyValue(property)
        )
          throw new Error(
            `Legend marker for ${category} differs from the map in ${property}`,
          );
      if (
        legendMark.tagName.toLowerCase() === "circle" &&
        drawn.closest(".knowledge-point") &&
        legendMark.getAttribute("r") !== drawn.getAttribute("r")
      )
        throw new Error(`Legend marker for ${category} has another size`);
    }
    compared++;
  }
  if (compared < 5)
    throw new Error("Legend markers were not compared with the map's marks");
}

function leadingTerritoryRestored(state: DashboardChromeState): void {
  if (state.firstTerritory?.getAttribute("aria-pressed") !== "true")
    throw new Error("Map focus exit did not restore the leading territory");
  const controls = state.atlas?.querySelector("details");
  if (controls) controls.open = false;
}

function networkVisualization(): void {
  const art = document.querySelector(".net-art");
  const marks = art?.querySelectorAll<HTMLButtonElement>(".net-mark");
  if (
    !art ||
    marks?.length !== 2 ||
    art.querySelectorAll(".net-strands").length !== marks.length ||
    !art.querySelector(".net-origin")
  )
    throw new Error("Missing registered Ask network or etched routes");
  const frame = art.getBoundingClientRect();
  const labels = [...art.querySelectorAll(".net-name:not([hidden])")].map(
    (el) => el.getBoundingClientRect(),
  );
  if (
    !frame.width ||
    labels.length !== marks.length ||
    labels.some(
      (a, i) =>
        a.left < frame.left - 1 ||
        a.right > frame.right + 1 ||
        labels
          .slice(i + 1)
          .some(
            (b) =>
              a.left < b.right &&
              a.right > b.left &&
              a.top < b.bottom &&
              a.bottom > b.top,
          ),
    )
  )
    throw new Error("Network names overlap or escape the map");
  for (const mark of marks) {
    mark.click();
    if (
      mark.getAttribute("aria-pressed") !== "true" ||
      art.querySelector(".net-reply.is-hot")?.getAttribute("data-route") !==
        mark.dataset["proximityNode"] ||
      document.querySelector(".net-reading strong")?.textContent !==
        mark.textContent ||
      !document.querySelector('.net-reading a[href^="#peers-"]:not([hidden])')
    )
      throw new Error(
        "Inspecting a Brain lost its route, name or public profile",
      );
    mark.click();
  }
}

function networkLegend(): void {
  for (const node of document.querySelectorAll<HTMLElement>(".net-mark")) {
    const key = document.querySelector(
      `.net-key [data-kind="${node.dataset["kind"]}"]`,
    );
    const legend = key?.querySelector('i[aria-hidden="true"]');
    const mark = node.querySelector("i");
    if (!key?.textContent.trim() || !legend || !mark)
      throw new Error("Missing network key");
    for (const property of [
      "width",
      "height",
      "border-radius",
      "rotate",
      "background-color",
    ])
      if (
        getComputedStyle(mark).getPropertyValue(property) !==
        getComputedStyle(legend).getPropertyValue(property)
      )
        throw new Error("Network key differs from the drawing in " + property);
  }
}

function systemActivation(state: DashboardChromeState): void {
  const systemPanel = document.getElementById("system");
  const disclosure = systemPanel?.closest("details");
  if (!systemPanel || !disclosure || disclosure.open)
    throw new Error("Expected a closed System disclosure");
  disclosure.querySelector("summary")?.click();
  if (!disclosure.hasAttribute("open"))
    throw new Error("System section did not activate");
  for (const card of systemPanel.querySelectorAll<HTMLElement>(".card")) {
    if (
      card.getBoundingClientRect().height <= 0 ||
      card.scrollWidth > card.clientWidth + 1
    )
      throw new Error("System panel content is hidden or overflowing");
  }
  state.disclosure = disclosure;
  state.systemPanel = systemPanel;
}

function systemPanelLayout(state: DashboardChromeState): void {
  const { systemPanel } = state;
  if (!systemPanel) throw new Error("Missing System section");
  const columns = systemPanel.querySelector(
    '[data-columns-presentation="panels"]',
  );
  const primaryColumns = columns?.firstElementChild;
  const supporting = columns?.querySelector(":scope > aside");
  if (
    !columns ||
    !primaryColumns ||
    !supporting ||
    getComputedStyle(columns).gap !== "14px" ||
    getComputedStyle(columns).gridTemplateColumns.split(" ").length !==
      (window.innerWidth <= 900 ? 1 : 2) ||
    getComputedStyle(primaryColumns).gridTemplateColumns.split(" ").length !==
      (window.innerWidth <= 720 ? 1 : 2) ||
    getComputedStyle(supporting).display !==
      (window.innerWidth <= 900 ? "grid" : "flex")
  )
    throw new Error(
      "System lost its responsive primary/supporting panel layout",
    );
  if (
    window.innerWidth <= 900 &&
    getComputedStyle(supporting).gridTemplateColumns.split(" ").length !==
      (window.innerWidth <= 720 ? 1 : 3)
  )
    throw new Error("Supporting panels lost their tablet/phone columns");
  for (const card of systemPanel.querySelectorAll(
    ".system-health-card,.system-checks-card",
  ))
    if (
      Math.abs(
        card.getBoundingClientRect().width -
          primaryColumns.getBoundingClientRect().width,
      ) > 1
    )
      throw new Error("A spanning System panel lost the full primary width");
}

function systemStatus(state: DashboardChromeState): void {
  const { systemPanel } = state;
  if (!systemPanel) throw new Error("Missing System section");
  const summary = systemPanel.querySelector("[data-status-summary]");
  const band = systemPanel.querySelector('[data-stats-presentation="band"]');
  const checks = systemPanel.querySelector("table");
  if (!summary || !band || !checks)
    throw new Error("Missing compiled System content");
  const firstMetric = band.firstElementChild;
  if (!firstMetric) throw new Error("Missing snapshot metrics");
  if (
    getComputedStyle(band).gridTemplateColumns.split(" ").length !==
      (window.innerWidth <= 720 ? 1 : 3) ||
    getComputedStyle(firstMetric).borderTopWidth !== "0px"
  )
    throw new Error("Snapshot band lost its responsive geometry");
  if (
    checks.querySelectorAll('thead th[scope="col"]').length !== 3 ||
    checks.querySelectorAll('tbody th[scope="row"]').length !== 4
  )
    throw new Error("System checks lost their semantic headers");
  // A check without a time of its own leaves its cell empty.
  for (const updated of checks.querySelectorAll("tbody td:first-of-type"))
    if (
      updated.textContent !== "" &&
      (getComputedStyle(updated).display === "none" ||
        updated.getBoundingClientRect().height < 1)
    )
      throw new Error(
        "System check update metadata became unavailable on phones",
      );
  state.checks = checks;
}

function systemCheckMetadata(state: DashboardChromeState): void {
  const { systemPanel, checks } = state;
  if (!systemPanel || !checks)
    throw new Error("Missing compiled System content");
  const operation = checks.querySelector("tbody strong"),
    diagnostic = checks.querySelector("tbody small"),
    status = checks.querySelector("tbody td:last-child span");
  const checkPanel = systemPanel.querySelector<HTMLElement>(
    ".system-checks-card",
  );
  if (!operation || !diagnostic || !status || !checkPanel)
    throw new Error("Missing check records");
  const copy = [
    operation.textContent,
    diagnostic.textContent,
    status.textContent,
  ];
  try {
    operation.textContent = "exact-operation-identifier".repeat(24);
    diagnostic.textContent = "Full diagnostic without truncation. ".repeat(24);
    status.textContent = "long-status-token".repeat(24);
    if (checkPanel.scrollWidth > checkPanel.clientWidth + 1)
      throw new Error("Long check metadata escaped its panel");
  } finally {
    operation.textContent = copy[0] ?? "";
    diagnostic.textContent = copy[1] ?? "";
    status.textContent = copy[2] ?? "";
  }
}

function referenceFacts(state: DashboardChromeState): void {
  const { systemPanel } = state;
  if (!systemPanel) throw new Error("Missing System section");
  const facts = systemPanel.querySelectorAll(
    '[data-facts-presentation="reference"]',
  );
  if (facts.length !== 1) throw new Error("Missing public reference facts");
  for (const row of systemPanel.querySelectorAll(
    '[data-facts-presentation="reference"] > div',
  )) {
    const label = row.querySelector("dt"),
      value = row.querySelector("dd");
    if (
      !label ||
      !value ||
      getComputedStyle(row).paddingTop !== "8px" ||
      getComputedStyle(label).fontSize !== "11px" ||
      getComputedStyle(value).fontSize !== "11px"
    )
      throw new Error("Reference facts lost their compiled row hierarchy");
  }
}

function runtimeMetadata(state: DashboardChromeState): void {
  const { systemPanel } = state;
  if (!systemPanel) throw new Error("Missing System section");
  const version = systemPanel.querySelector(".system-runtime-card dd");
  const runtime = systemPanel.querySelector<HTMLElement>(
    ".system-runtime-card",
  );
  if (!version || !runtime) throw new Error("Missing public runtime metadata");
  const versionText = version.textContent;
  try {
    version.textContent = "long-version-token".repeat(40);
    if (runtime.scrollWidth > runtime.clientWidth + 1)
      throw new Error("Long public metadata escaped its panel");
  } finally {
    version.textContent = versionText;
  }
  if (
    !systemPanel.querySelector("time[datetime]") ||
    !systemPanel.querySelector("header > .system-scope-mark")
  )
    throw new Error(
      "System lost its exact timestamp or direct public-scope accessory",
    );
}

function restorePortrait(state: DashboardChromeState): void {
  if (!state.disclosure) throw new Error("Missing System disclosure");
  state.disclosure.open = false;
  location.hash = "overview";
  window.scrollTo(0, 0);
}

export async function verifyDashboardSummary(page: Bun.WebView): Promise<void> {
  await evaluatePage(
    page,
    () =>
      new Promise<void>((resolve) => {
        window.addEventListener("hashchange", () => resolve(), { once: true });
        location.hash = "connect";
      }),
  );
  const target = await evaluatePage(page, () => {
    const phone = window.innerWidth <= 640;
    const paragraph = document.querySelector(".brain-about p");
    const ledger = document.querySelector(
      '.brain-holdings [data-stats-presentation="ledger"]',
    );
    const links = [
      ...document.querySelectorAll<HTMLAnchorElement>(
        ".public-contact-card li > a",
      ),
    ];
    const link = links[0];
    if (!paragraph || !ledger || !link || links.length !== 3)
      throw new Error(
        "Overview lost its public copy, totals, or contact sources",
      );
    if (
      getComputedStyle(paragraph).fontSize !== "16px" ||
      getComputedStyle(ledger).gridTemplateColumns.split(" ").length !==
        (phone ? 2 : 4)
    )
      throw new Error(
        "Compiled overview copy or totals changed their responsive hierarchy",
      );
    const values = [...ledger.querySelectorAll("dd")];
    if (
      values.length !== 4 ||
      values.some(
        (value) =>
          getComputedStyle(value).fontSize !== (phone ? "25px" : "28px"),
      )
    )
      throw new Error("Overview lost its four source-supplied totals");
    for (const item of links) {
      if (phone && item.getBoundingClientRect().height < 44)
        throw new Error("A public contact link lost its phone touch target");
    }
    const skills = document.querySelectorAll(
      '.public-skills-card li[data-tone="good"]',
    );
    if (
      skills.length !== 3 ||
      [...skills].some(
        (row) =>
          row.querySelector("a") !== null ||
          row.querySelector('[aria-hidden="true"]') === null,
      )
    )
      throw new Error(
        "Skill summaries changed into links or lost their positive marker",
      );
    const longLabel = link.querySelector("strong");
    const longBadge = link.querySelector("small");
    if (!longLabel || !longBadge)
      throw new Error("Missing summary copy or badge");
    // Only the label's own words change: its arrow stays in place.
    const labelNode = longLabel.firstChild;
    if (!labelNode) throw new Error("Missing summary label text");
    const labelText = labelNode.textContent,
      badgeText = longBadge.textContent;
    try {
      labelNode.textContent = "unbroken-summary-label".repeat(40);
      longBadge.textContent = "unbroken-badge".repeat(40);
      if (link.scrollWidth > link.clientWidth + 1)
        throw new Error("Long authored summary copy overflowed its link");
    } finally {
      labelNode.textContent = labelText;
      longBadge.textContent = badgeText;
    }
    link.scrollIntoView({ block: "center" });
    link.focus();
    if (
      !link.matches(":focus-visible") ||
      getComputedStyle(link).outlineWidth !== "2px"
    )
      throw new Error("Public contact keyboard focus is not visible");
    link.blur();
    const rect = link.getBoundingClientRect();
    return {
      x: rect.x + rect.width / 2,
      y: rect.y + rect.height / 2,
      href: link.getAttribute("href"),
    };
  });
  await page.cdp("Input.dispatchMouseEvent", {
    type: "mouseMoved",
    x: target.x,
    y: target.y,
  });
  try {
    await waitForPage("Summary link hover transition", () =>
      evaluatePage(page, () => {
        const label = document.querySelector(
          ".public-contact-card li > a strong",
        );
        const primary = document.querySelector(".brain-invite");
        return (
          !!label &&
          !!primary &&
          getComputedStyle(label).color ===
            getComputedStyle(primary).backgroundColor
        );
      }),
    );
    await evaluatePageWith(
      page,
      (href) => {
        const link = document.querySelector(".public-contact-card li > a");
        const label = link?.querySelector("strong");
        const primary = document.querySelector(".brain-invite");
        if (
          !link ||
          !label ||
          !primary ||
          !link.matches(":hover") ||
          getComputedStyle(label).color !==
            getComputedStyle(primary).backgroundColor ||
          link.getAttribute("href") !== href
        )
          throw new Error(
            `Compiled summary hover: hovered=${link?.matches(":hover")}, color=${label ? getComputedStyle(label).color : "missing"}, accent=${primary ? getComputedStyle(primary).backgroundColor : "missing"}, destination=${link?.getAttribute("href") === href}`,
          );
      },
      target.href,
    );
  } finally {
    await page.cdp("Input.dispatchMouseEvent", {
      type: "mouseMoved",
      x: 0,
      y: 0,
    });
    await evaluatePage(page, () => {
      window.scrollTo(0, 0);
    });
    await waitForPage("Summary hover cleared", () =>
      evaluatePage(page, () => {
        const label = document.querySelector(
          ".public-contact-card li > a strong",
        );
        const unlinked = document.querySelector(".public-skills-card strong");
        return (
          !!label &&
          !!unlinked &&
          getComputedStyle(label).color === getComputedStyle(unlinked).color
        );
      }),
    );
    await evaluatePage(page, () => {
      location.hash = "overview";
    });
  }
}

/** Text that carries meaning, as drawn: below this it fails the floor. */
export const DASHBOARD_TEXT_FLOOR_PX = 11;

/**
 * Holds the dashboard's 11px text floor: every visible run of text, as the
 * browser draws it. HTML text reads its computed size; SVG text reads its
 * computed size scaled by the map's current transform, since a viewBox
 * shrinks or grows everything drawn inside it.
 */
export async function verifyDashboardTextFloor(
  page: Bun.WebView,
  context: string,
): Promise<void> {
  const small = await evaluatePageWith(
    page,
    (floor) => {
      const found: string[] = [];
      const walker = document.createTreeWalker(
        document.body,
        NodeFilter.SHOW_TEXT,
      );
      for (let node = walker.nextNode(); node; node = walker.nextNode()) {
        const element = node.parentElement;
        const text = (node.textContent ?? "").trim();
        if (!text || !element) continue;
        if (
          !element.checkVisibility({
            visibilityProperty: true,
            opacityProperty: true,
          })
        )
          continue;
        const range = document.createRange();
        range.selectNodeContents(node);
        const drawn = range.getBoundingClientRect();
        if (drawn.width === 0 || drawn.height === 0) continue;
        const matrix =
          element instanceof SVGGraphicsElement ? element.getScreenCTM() : null;
        const scale = matrix
          ? Math.sqrt(Math.abs(matrix.a * matrix.d - matrix.b * matrix.c))
          : 1;
        const size = parseFloat(getComputedStyle(element).fontSize) * scale;
        if (size < floor - 0.01)
          found.push(`"${text.slice(0, 32)}" at ${size.toFixed(2)}px`);
      }
      return found;
    },
    DASHBOARD_TEXT_FLOOR_PX,
  );
  if (small.length)
    throw new Error(
      `Dashboard text below the ${DASHBOARD_TEXT_FLOOR_PX}px floor (${context}): ${small.join("; ")}`,
    );
}

/**
 * Holds every visible map label to full contrast as drawn: once the maps'
 * entrance motion has finished, no label is faded (its own opacity, its fill
 * opacity, or any group's around it inside the map), and each is drawn over a
 * halo (a stroke painted under its fill), so a glow, mist or thread passing
 * beneath it never decides its contrast.
 */
export async function verifyMapLabels(
  page: Bun.WebView,
  context: string,
): Promise<void> {
  const problems = await evaluatePage(page, async () => {
    await Promise.all(
      document
        .getAnimations()
        .filter(
          (animation) => animation.effect?.getTiming().iterations !== Infinity,
        )
        .map((animation) => animation.finished.catch(() => undefined)),
    );
    // Give the map's ResizeObserver a layout pass after the fragment opens.
    await new Promise((resolve) =>
      requestAnimationFrame(() => requestAnimationFrame(resolve)),
    );
    const labels = [...document.querySelectorAll("svg text, .net-name")].filter(
      (label) =>
        label.checkVisibility({ visibilityProperty: true }) &&
        label.getBoundingClientRect().width > 0 &&
        // dense mode hides crowded names until their agent is hovered
        !label.closest(".proximity-field--dense"),
    );
    if (labels.length === 0) return ["no map labels drawn"];
    const found: string[] = [];
    for (const label of labels) {
      const name = label.textContent.trim().slice(0, 32);
      const style = getComputedStyle(label);
      let opacity = Number.parseFloat(style.fillOpacity);
      for (
        let element: Element | null = label;
        element && element.tagName.toLowerCase() !== "svg";
        element = element.parentElement
      )
        opacity *= Number.parseFloat(getComputedStyle(element).opacity);
      if (opacity < 0.999)
        found.push(`"${name}" drawn at opacity ${opacity.toFixed(2)}`);
      if (
        label.matches(".net-name")
          ? style.backgroundColor !==
            getComputedStyle(document.body).backgroundColor
          : !style.paintOrder.startsWith("stroke") ||
            style.stroke === "none" ||
            Number.parseFloat(style.strokeWidth) < 2
      )
        found.push(`"${name}" has no halo under it`);
    }
    return found;
  });
  if (problems.length)
    throw new Error(
      `Map labels lose contrast (${context}): ${problems.join("; ")}`,
    );
}

/**
 * A map is read three ways: as one labeled image, by panning it from the
 * keyboard where it is wider than its frame, and as the text list of what it
 * draws. Nothing inside a `role="img"` takes focus, since assistive
 * technology does not expose an image's children.
 */
export async function verifyMapAccessibility(
  page: Bun.WebView,
  context: string,
  tab: "knowledge" | "network",
): Promise<void> {
  const problems = await evaluatePageWith(
    page,
    async (section) => {
      const panel = document.getElementById(section);
      if (!panel) return [`missing #${section}`];
      const found: string[] = [];
      for (const image of panel.querySelectorAll('[role="img"]'))
        if (
          image.querySelector(
            '[tabindex]:not([tabindex="-1"]), a[href], button, input, select, textarea',
          )
        )
          found.push("a focusable element sits inside role=img");
      for (const pan of panel.querySelectorAll<HTMLElement>(
        "[data-map-pan], .proximity-pan",
      )) {
        // A pan with nothing to scroll is no tab stop and no named group.
        if (pan.scrollWidth <= pan.clientWidth + 1) {
          if (pan.hasAttribute("tabindex") || pan.hasAttribute("role"))
            found.push("a map that does not pan is still a tab stop");
          continue;
        }
        if (pan.tabIndex !== 0) {
          found.push("a panning map cannot be reached from the keyboard");
          continue;
        }
        if (!pan.getAttribute("aria-label") || !pan.getAttribute("role"))
          found.push("a panning map has no name");
        const scrollY = window.scrollY;
        pan.focus();
        const style = getComputedStyle(pan);
        if (
          !pan.matches(":focus-visible") ||
          style.outlineStyle === "none" ||
          Number.parseFloat(style.outlineWidth) < 2
        )
          found.push("a focused panning map shows no focus ring");
        const before = pan.scrollLeft;
        pan.scrollBy({ left: 40, behavior: "instant" });
        await new Promise((resolve) => requestAnimationFrame(resolve));
        if (pan.scrollLeft === before) found.push("a focused map does not pan");
        pan.scrollLeft = before;
        pan.blur();
        window.scrollTo(0, scrollY);
      }
      if (section === "network") {
        const drawn = panel.querySelectorAll(
          "[data-proximity-node], [data-proximity-sighting], .proximity-node",
        ).length;
        const list = panel.querySelector<HTMLDetailsElement>(
          "details[data-map-list]",
        );
        const summary = list?.querySelector(":scope > summary");
        const items = list?.querySelectorAll("[data-map-list-item]") ?? [];
        if (!list || !summary) found.push("no text list of agents");
        else {
          if (!summary.checkVisibility())
            found.push("the agent list is not visible");
          // The Ask drawing leaves sightings and archived records in the list only.
          const listed = panel.querySelector("[data-ask-network]")
            ? [...items].filter(
                (item) => !/(sighting|archived)/i.test(item.textContent),
              ).length
            : items.length;
          if (listed !== drawn)
            found.push(`the agent list names ${listed} of ${drawn}`);
          for (const item of items)
            if (!/approved|pending|archived|sighting/i.test(item.textContent))
              found.push(`"${item.textContent.trim()}" has no status`);
        }
      }
      return found;
    },
    tab,
  );
  if (problems.length)
    throw new Error(
      `Map is not readable without the drawing (${context}): ${problems.join("; ")}`,
    );
}
