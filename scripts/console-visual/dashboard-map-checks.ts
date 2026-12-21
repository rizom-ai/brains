import { evaluatePage, evaluatePageWith } from "./page";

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
