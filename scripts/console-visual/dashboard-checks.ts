import { evaluatePage, evaluatePageWith, waitForPage } from "./page";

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
    const wishes = [
      ...document.querySelectorAll<HTMLElement>(".public-wishes-card li"),
    ];
    if (
      wishes.length !== 2 ||
      wishes.some(
        (row) =>
          row.querySelector("a") !== null ||
          row.scrollWidth > row.clientWidth + 1 ||
          !/^\d+ requests?$/.test(
            row.querySelector("small")?.textContent ?? "",
          ),
      )
    )
      throw new Error("Top Wishes lost a title or its request count");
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
