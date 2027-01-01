import {
  activateWorkspaceTab,
  clickSelector,
  clickText,
  elementDisplay,
  ESCAPE_KEY,
  evaluatePage,
  evaluatePageWith,
  fillLabel,
  pointerDownSelector,
  pressKey,
  TAB_KEY,
  waitForPage,
  waitForSelector,
  waitForText,
  waitForVisualStability,
} from "./page";

/** Check the coarse pointer layout without changing the standard capture. */
export async function verifySettingsTouchTargets(
  page: Bun.WebView,
): Promise<void> {
  await page.cdp("Emulation.setTouchEmulationEnabled", {
    enabled: true,
    maxTouchPoints: 5,
  });
  try {
    await waitForPage("Settings uses the touch layout", () =>
      evaluatePage(page, () => matchMedia("(pointer: coarse)").matches),
    );
    await evaluatePage(page, () => {
      const links = Array.from(
        document.querySelectorAll("[data-studio-section-page] a"),
      );
      for (const label of ["People", "Sync", "Account"]) {
        const box = links
          .find((link) => link.textContent.trim() === label)
          ?.getBoundingClientRect();
        if (!box || box.width < 44 || box.height < 44)
          throw Error(`Settings needs a 44 × 44 px touch target for ${label}`);
      }
    });
  } finally {
    await page.cdp("Emulation.setTouchEmulationEnabled", { enabled: false });
  }
}

export async function verifyAdministrationRecords(
  page: Bun.WebView,
  surface: string,
): Promise<void> {
  const label =
    surface === "studio-administration"
      ? "View protection"
      : surface === "studio-administration-invitations"
        ? "Review"
        : "Details";
  await waitForSelector(
    page,
    '[data-detail-master] [data-record-trailing="true"]',
  );
  await clickText(
    page,
    '[data-detail-master] [data-record-trailing="true"] button',
    label,
  );
  await waitForSelector(page, "[data-operator-detail-pane] h2");
  const inspection = await evaluatePage(page, () => {
    const pane = document.querySelector("[data-operator-detail-pane]");
    return {
      selected: new URL(location.href).searchParams.has("selected"),
      text: pane?.textContent ?? "",
      unsafeAnchorControl: Array.from(
        pane?.querySelectorAll("button") ?? [],
      ).some(
        (button) =>
          /^(Change role|Suspend person)$/.test(button.textContent.trim()) &&
          !button.disabled,
      ),
    };
  });
  if (!inspection.selected)
    throw new Error(
      "Administration selection did not enter canonical query state",
    );
  if (
    surface === "studio-administration" &&
    (!inspection.text.includes("must remain an active Admin") ||
      !inspection.text.includes("cannot be suspended") ||
      inspection.unsafeAnchorControl)
  )
    throw new Error("Anchor inspection lost its protection");
  if (
    surface === "studio-administration-invitations" &&
    !inspection.text.includes("Confirm delivered")
  )
    throw new Error("Invitation review lost its manual delivery control");
  const barBack = await elementDisplay(page, ".studio-chrome-back");
  // Drawn, not merely styled: on a phone a hidden wrapper may hold it.
  const paneBack = await evaluatePage(
    page,
    () =>
      document.querySelector<HTMLElement>("[data-detail-back]")
        ?.offsetParent !== null &&
      document.querySelector("[data-detail-back]") !== null,
  );
  if (paneBack) {
    await clickText(page, "[data-detail-back]", "Back");
  } else if (barBack !== "none" && barBack !== "missing") {
    // On a phone the open item's way back is in the top bar.
    await clickSelector(page, ".studio-chrome-back");
  } else {
    // Query edits replace the current URL; desktop inspection returns through
    // the local tabs rather than pretending browser Back closes the pane.
    const next = surface === "studio-administration" ? "Invitations" : "People";
    await activateWorkspaceTab(page, next);
    await waitForPage("Administration local tab transition", () =>
      evaluatePageWith(
        page,
        (label) =>
          document
            .querySelector('[role="tab"][aria-selected="true"]')
            ?.textContent.trim() === label &&
          !document.querySelector("[data-operator-detail-pane]"),
        next,
      ),
    );
    await activateWorkspaceTab(
      page,
      surface === "studio-administration"
        ? "People"
        : surface === "studio-administration-invitations"
          ? "Invitations"
          : "Access activity",
    );
  }
  await waitForPage("Administration collection after closing inspection", () =>
    evaluatePage(
      page,
      () =>
        !!document.querySelector("[data-detail-master]") &&
        !document.querySelector("[data-operator-detail-pane]"),
    ),
  );
}

export async function verifyRecordTypography(page: Bun.WebView): Promise<void> {
  const failures = await evaluatePage(page, () => {
    const errors: string[] = [];
    const root = getComputedStyle(document.documentElement);
    const normalize = (value: string): string => value.replace(/["'\s]/g, "");
    for (const list of document.querySelectorAll<HTMLElement>(
      ".operator-list[data-presentation]",
    )) {
      const role = list.dataset["presentation"];
      const size =
        role === "editorial"
          ? 20
          : role === "attention"
            ? 18
            : role === "activity"
              ? 14
              : 16;
      const family = normalize(
        root.getPropertyValue(
          role === "editorial" ? "--console-display" : "--console-ui",
        ),
      );
      for (const title of list.querySelectorAll<HTMLElement>(
        ":scope > li > div:first-child > strong",
      )) {
        const style = getComputedStyle(title);
        if (
          style.fontSize !== `${size}px` ||
          normalize(style.fontFamily) !== family
        )
          errors.push(`${role}: ${style.fontSize} ${style.fontFamily}`);
        const link = title.querySelector("a,button");
        if (link && getComputedStyle(link).fontSize !== style.fontSize)
          errors.push(`${role}: linked title lost its typography`);
      }
    }
    return errors;
  });
  if (failures.length)
    throw new Error(`Record hierarchy mismatch: ${failures.join("; ")}`);
}

/**
 * On a phone the sections are behind the menu button: the drawer lists the
 * same tree as the sidebar, looking around in it leaves the page alone, and
 * picking a page opens it and closes the drawer.
 */
export async function verifyStudioDrawer(page: Bun.WebView): Promise<void> {
  const originalPath = await page.evaluate<string>("location.pathname");
  await clickSelector(page, "[data-studio-menu]");
  await waitForSelector(
    page,
    '[data-studio-drawer] [data-studio-section="home"][aria-current="page"]:focus',
  );
  const layout = await evaluatePage(page, () => {
    const drawer = document.querySelector("[data-studio-drawer]");
    if (!(drawer instanceof HTMLElement)) return "the drawer is missing";
    const bounds = drawer.getBoundingClientRect();
    if (bounds.left !== 0 || bounds.right > innerWidth - 44)
      return "the drawer leaves no edge of the page to close it with";
    if (!drawer.contains(document.elementFromPoint(20, innerHeight / 2)))
      return "the drawer lies under something";
    const targets = Array.from(drawer.querySelectorAll("a, button"), (target) =>
      target.getBoundingClientRect(),
    );
    if (targets.some(({ width, height }) => width < 44 || height < 44))
      return "a row is below the touch size";
    const home = drawer.querySelector('[data-studio-section="home"]');
    // Home adds up its pages: three Inbox items, and not its own summaries.
    return home?.getAttribute("aria-description") === "3 need you"
      ? null
      : "Home should announce the sum of its pages";
  });
  if (layout) throw new Error(`Studio drawer: ${layout}`);

  await clickSelector(
    page,
    '[data-studio-drawer] button[aria-label="Library pages"]',
  );
  await waitForSelector(
    page,
    '[data-studio-drawer] [data-studio-page^="type:"]',
  );
  if ((await page.evaluate<string>("location.pathname")) !== originalPath)
    throw new Error("Looking inside Library left Home");
  await clickSelector(page, '[data-studio-drawer] [data-studio-page^="type:"]');
  await waitForPage(
    "choosing a Library page opens it, without the drawer",
    () =>
      page.evaluate<boolean>(
        'location.pathname.startsWith("/studio/entities/") && !document.querySelector("[data-studio-drawer]")',
      ),
  );
  await clickSelector(page, "[data-studio-menu]");
  await waitForSelector(
    page,
    '[data-studio-drawer] [data-studio-page][aria-current="page"]:focus',
  );
  await pressKey(page, ESCAPE_KEY);
  await waitForPage("the drawer returns focus to its button", () =>
    page.evaluate<boolean>(
      'document.activeElement?.hasAttribute("data-studio-menu") ?? false',
    ),
  );
  await evaluatePage(page, () => history.back());
  await waitForPage("Studio phone navigation return", () =>
    page.evaluate<boolean>(
      `location.pathname === ${JSON.stringify(originalPath)}`,
    ),
  );
}

export async function verifyDirectStudioNavigation(
  page: Bun.WebView,
  surface: string,
  width: number,
): Promise<void> {
  const expected =
    surface === "studio-chat"
      ? "Chat"
      : surface === "studio-administration"
        ? "People"
        : "Account";
  // Chat is a section of its own; People and Account are pages in Settings.
  const section = surface === "studio-chat" ? "Chat" : "Settings";
  const state = await evaluatePage(page, () => ({
    labels: Array.from(
      document.querySelectorAll(".studio-area-link [data-area-label]"),
    ).map((node) => node.getAttribute("data-area-label")),
    current:
      document
        .querySelector(".studio-area-link[aria-current]")
        ?.getAttribute("aria-label") ?? null,
    location: document
      .querySelector('[data-studio-crumb][aria-current="page"]')
      ?.textContent.trim(),
    leaf: document.querySelector(".studio-leaf-rail") !== null,
    mainWidth: Math.round(
      document
        .querySelector("[data-studio-body] main, .studio-chat-workspace")
        ?.getBoundingClientRect().width ?? 0,
    ),
    viewportWidth: document.documentElement.clientWidth,
    width: Math.round(
      document.querySelector(".rail")?.getBoundingClientRect().width ?? 0,
    ),
  }));
  if (
    (width > 900 &&
      (state.labels.join("/") !==
        "Home/Work/Library/Publishing/Chat/Brain/Settings" ||
        state.current !== section ||
        state.leaf !== (section === "Settings"))) ||
    state.location !== expected ||
    (width > 900 && state.width !== 232) ||
    (width <= 900 && Math.abs(state.mainWidth - state.viewportWidth) > 1)
  )
    throw new Error(`Direct destination layout: ${JSON.stringify(state)}`);
  if (width > 900) {
    await clickSelector(page, ".studio-navigation-collapse");
    await waitForPage("direct collapsed width", () =>
      page.evaluate<boolean>(
        'Math.round(document.querySelector(".rail").getBoundingClientRect().width) === 68',
      ),
    );
    await clickSelector(page, ".studio-navigation-collapse");
    await waitForPage("direct expanded width", () =>
      page.evaluate<boolean>(
        'Math.round(document.querySelector(".rail").getBoundingClientRect().width) === 232',
      ),
    );
  }
}

export async function verifyStudioProfileNavigation(
  page: Bun.WebView,
  surface: string,
): Promise<void> {
  const originalUrl = await page.evaluate<string>("location.href");
  await evaluatePage(page, () => {
    document.body.dataset["navigationProbe"] = "same-document";
  });
  const openAccount = async (): Promise<void> => {
    if (
      surface === "studio-chat" &&
      (await evaluatePage(page, () => innerWidth <= 640))
    ) {
      await clickSelector(
        page,
        '[aria-label="Conversation details and options"]',
      );
      await waitForSelector(page, ".studio-chat-details");
      await clickText(page, ".studio-chat-details button", "Account");
      return;
    }
    await pointerDownSelector(page, ".studio-chrome-identity");
    await waitForSelector(page, '[role="menuitem"]');
    await clickText(page, '[role="menuitem"]', "Account");
  };
  if (surface === "studio-account") {
    await fillLabel(page, "Your name", "Unsaved profile name");
    await openAccount();
    const preserved = await evaluatePage(
      page,
      () =>
        document.body.dataset["navigationProbe"] === "same-document" &&
        Array.from(document.querySelectorAll("input")).some(
          (input) => input.value === "Unsaved profile name",
        ),
    );
    // From one of its sections the menu leads back to the whole Account.
    const whole = new URL(originalUrl);
    whole.searchParams.delete("section");
    if (
      !preserved ||
      (await page.evaluate<string>("location.href")) !== whole.href
    )
      throw new Error("Same-page Account navigation reset profile edits");
    return;
  }
  await evaluatePage(page, () => {
    const input = document.querySelector('textarea[aria-label="Message"]');
    if (!(input instanceof HTMLTextAreaElement))
      throw new Error("Missing composer");
    Object.getOwnPropertyDescriptor(
      HTMLTextAreaElement.prototype,
      "value",
    )?.set?.call(input, "Keep this navigation draft");
    input.dispatchEvent(new InputEvent("input", { bubbles: true }));
  });
  await openAccount();
  await waitForText(page, "Leave this conversation?");
  await clickText(
    page,
    '[role="dialog"] button, [role="alertdialog"] button',
    "Stay",
  );
  if ((await page.evaluate<string>("location.href")) !== originalUrl)
    throw new Error("Profile navigation ignored the Chat guard");
  await openAccount();
  await waitForText(page, "Leave this conversation?");
  await clickText(
    page,
    '[role="dialog"] button, [role="alertdialog"] button',
    "Leave",
  );
  await waitForText(page, "Sessions");
  if (
    !(await page.evaluate<boolean>(
      'document.body.dataset.navigationProbe === "same-document"',
    ))
  )
    throw new Error(
      "Profile navigation reloaded the document instead of using the guarded router",
    );
  await evaluatePage(page, () => history.back());
  await waitForSelector(page, 'textarea[aria-label="Message"]');
  if (
    !(await page.evaluate<boolean>(
      'document.querySelector("textarea").value === "Keep this navigation draft"',
    )) ||
    (await page.evaluate<string>("location.href")) !== originalUrl
  )
    throw new Error("Profile navigation lost the session route or Chat draft");
  await evaluatePage(page, () => {
    const input = document.querySelector('textarea[aria-label="Message"]');
    if (!(input instanceof HTMLTextAreaElement))
      throw new Error("Missing composer");
    Object.getOwnPropertyDescriptor(
      HTMLTextAreaElement.prototype,
      "value",
    )?.set?.call(input, "");
    input.dispatchEvent(new InputEvent("input", { bubbles: true }));
  });
}

async function verifyStudioDialogKeyboard(page: Bun.WebView): Promise<void> {
  const ready = await evaluatePage(page, () => {
    const dialog = [
      ...document.querySelectorAll<HTMLElement>(
        '[role="dialog"], [role="alertdialog"]',
      ),
    ].find((node) => node.getBoundingClientRect().height > 0);
    if (!dialog) return false;
    // A modal shuts the page behind it out of the accessibility tree; only
    // live regions, which announce changes, stay exposed.
    const behind =
      '[aria-hidden="true"], [inert], [aria-live], [role="status"], [role="alert"], [role="log"]';
    const exposed =
      dialog.getAttribute("aria-modal") === "true"
        ? []
        : [
            ...document.body.querySelectorAll<HTMLElement>(
              "a[href], button, input, select, textarea, [tabindex], h1, h2, h3, p, li, label, td",
            ),
          ].filter(
            (node) =>
              !dialog.contains(node) &&
              node.closest(behind) === null &&
              // A live region's ancestors stay, as the regions do; their other
              // content is what gets hidden.
              node.querySelector(
                '[aria-live], [role="status"], [role="alert"], [role="log"]',
              ) === null &&
              node.checkVisibility() &&
              node.getBoundingClientRect().height > 0,
          );
    if (exposed.length > 0)
      throw new Error(
        `Dialog "${(dialog.getAttribute("aria-label") ?? dialog.textContent).slice(0, 60)}" leaves the page behind it exposed: ${exposed
          .slice(0, 3)
          .map((node) => node.outerHTML.slice(0, 120))
          .join(" | ")}`,
      );
    const controls = [
      ...dialog.querySelectorAll<HTMLElement>(
        'button, input, select, textarea, summary, a[href], [tabindex], [contenteditable="true"]',
      ),
    ].filter((node) => {
      const closed = node.closest("details:not([open])");
      return (
        !node.matches(":disabled") &&
        node.tabIndex >= 0 &&
        node.getBoundingClientRect().height > 0 &&
        getComputedStyle(node).visibility !== "hidden" &&
        (!closed || closed.querySelector(":scope > summary")?.contains(node))
      );
    });
    const first = controls[0],
      last = controls.at(-1);
    if (!first || !last)
      throw new Error("Dialog has no keyboard-reachable controls");
    first.dataset["studioAuditFirst"] = "";
    last.dataset["studioAuditLast"] = "";
    const previous =
      document.activeElement instanceof HTMLElement &&
      dialog.contains(document.activeElement)
        ? document.activeElement
        : first;
    previous.dataset["studioAuditReturn"] = "";
    last.focus();
    if (document.activeElement !== last)
      throw new Error("Last dialog control could not receive focus");
    return true;
  });
  if (!ready) return;
  for (const [modifiers, expected] of [
    [0, "first"],
    [8, "last"],
  ] as const) {
    await pressKey(page, { ...TAB_KEY, modifiers });
    await evaluatePageWith(
      page,
      (edge) => {
        if (
          document.activeElement !==
          document.querySelector(`[data-studio-audit-${edge}]`)
        )
          throw new Error(
            `Dialog focus did not wrap to ${edge} control: active=${document.activeElement?.outerHTML.slice(0, 350)} expected=${document.querySelector(`[data-studio-audit-${edge}]`)?.outerHTML.slice(0, 350)}`,
          );
      },
      expected,
    );
  }
  await evaluatePage(page, () => {
    document.querySelector<HTMLElement>("[data-studio-audit-return]")?.focus();
    for (const edge of ["first", "last", "return"])
      document
        .querySelector(`[data-studio-audit-${edge}]`)
        ?.removeAttribute(`data-studio-audit-${edge}`);
  });
}

interface StudioScrollAudit {
  left: number;
  top: number;
  regions: Array<{ node: HTMLElement; left: number; top: number }>;
}

export async function verifyStudioKeyboardAccess(
  page: Bun.WebView,
): Promise<void> {
  await evaluatePage(page, () => {
    const host = globalThis as unknown as {
      __studioScrollAudit?: StudioScrollAudit;
    };
    host.__studioScrollAudit = {
      left: window.scrollX,
      top: window.scrollY,
      regions: [...document.querySelectorAll<HTMLElement>("*")]
        .filter(
          (node) =>
            node.scrollHeight > node.clientHeight ||
            node.scrollWidth > node.clientWidth,
        )
        .map((node) => ({ node, left: node.scrollLeft, top: node.scrollTop })),
    };
  });
  try {
    await verifyStudioDialogKeyboard(page);
    const ready = await evaluatePage(page, () => {
      if (
        [
          ...document.querySelectorAll<HTMLElement>(
            '[role="dialog"], [role="alertdialog"], [role="menu"]',
          ),
        ].some((node) => node.getBoundingClientRect().height > 0)
      )
        return false;
      const skip = document.querySelector<HTMLButtonElement>(
        ".studio-skip-content",
      );
      if (!skip) return false;
      skip.focus();
      if (skip.getBoundingClientRect().top < 0)
        throw new Error("Skip control is not visible on focus");
      return true;
    });
    if (!ready) return;
    await pressKey(page, {
      key: "Enter",
      code: "Enter",
      windowsVirtualKeyCode: 13,
      text: "\r",
    });
    await evaluatePage(page, () => {
      const active = document.activeElement;
      if (
        !(active instanceof HTMLElement) ||
        !active.matches('main, [role="main"]') ||
        active.id === "root" ||
        active.querySelector(".studio-chrome")
      )
        throw new Error(
          `Skip to content did not focus the main landmark: ${active?.outerHTML.slice(0, 240)}`,
        );
    });
    await pressKey(page, TAB_KEY);
    await evaluatePage(page, () => {
      const main = document.querySelector(
        '[data-studio-shell] main, [data-studio-shell] [role="main"]',
      );
      const active = document.activeElement;
      if (!(active instanceof HTMLElement) || !main?.contains(active))
        throw new Error("Tab after skipping content returned to navigation");
      const chrome = document
        .querySelector(".studio-chrome")
        ?.getBoundingClientRect();
      if (chrome && active.getBoundingClientRect().top < chrome.bottom - 1)
        throw new Error("Content focus is obscured by Studio chrome");
      active.blur();
    });
    const previous = await evaluatePage(page, () => {
      const thread = document.querySelector<HTMLElement>(
        ".studio-chat-thread-scroll",
      );
      if (
        !thread ||
        thread.scrollTop <= 0 ||
        thread.getBoundingClientRect().height === 0
      )
        return null;
      thread.focus();
      return {
        top: thread.scrollTop,
        atLatest:
          thread.scrollHeight - thread.clientHeight - thread.scrollTop <= 48,
      };
    });
    if (previous !== null) {
      await pressKey(page, {
        key: "PageUp",
        code: "PageUp",
        windowsVirtualKeyCode: 33,
      });
      await waitForPage("keyboard conversation scrolling", () =>
        evaluatePageWith(
          page,
          (top) =>
            (document.querySelector(".studio-chat-thread-scroll")?.scrollTop ??
              top) < top,
          previous.top,
        ),
      );
      await waitForVisualStability(page);
      await evaluatePageWith(
        page,
        (position) => {
          const thread = document.querySelector<HTMLElement>(
            ".studio-chat-thread-scroll",
          );
          if (thread) {
            if (position.atLatest)
              [...document.querySelectorAll("button")]
                .find((button) => button.textContent.includes("Jump to latest"))
                ?.click();
            thread.scrollTo({
              top: position.atLatest ? thread.scrollHeight : position.top,
              behavior: "instant",
            });
            thread.blur();
          }
        },
        previous,
      );
    }
  } finally {
    // Keyboard focus can scroll the document, workspace, or editor independently.
    await evaluatePage(page, () => {
      const host = globalThis as unknown as {
        __studioScrollAudit?: StudioScrollAudit;
      };
      const snapshot = host.__studioScrollAudit;
      if (!snapshot) return;
      for (const { node, left, top } of snapshot.regions)
        if (node.isConnected) node.scrollTo({ left, top, behavior: "instant" });
      window.scrollTo({
        left: snapshot.left,
        top: snapshot.top,
        behavior: "instant",
      });
      delete host.__studioScrollAudit;
    });
  }
}

export async function verifyDisabledPrimaries(
  page: Bun.WebView,
): Promise<void> {
  const check = async (): Promise<{ x: number; y: number } | undefined> =>
    evaluatePage(page, () => {
      let point: { x: number; y: number } | undefined;
      for (const button of document.querySelectorAll<HTMLButtonElement>(
        'button[data-slot="button"]:is([data-variant="default"], [data-variant="primary"]):disabled',
      )) {
        const reference = document.createElement("span");
        reference.style.cssText =
          "display:none;background-color:var(--console-card-soft);color:var(--console-text-muted);border:1px solid var(--console-rule-strong)";
        button.append(reference);
        const expected = getComputedStyle(reference),
          actual = getComputedStyle(button);
        const neutral =
          actual.backgroundColor === expected.backgroundColor &&
          actual.color === expected.color &&
          actual.borderTopColor === expected.borderTopColor &&
          actual.opacity === "1" &&
          actual.transform === "none";
        reference.remove();
        if (!neutral)
          throw Error(
            `Disabled primary must stay neutral, including on hover: ${button.getAttribute("aria-label") ?? button.textContent}`,
          );
        const rect = button.getBoundingClientRect();
        if (
          rect.width > 0 &&
          rect.height > 0 &&
          rect.top >= 0 &&
          rect.bottom <= innerHeight &&
          rect.left >= 0 &&
          rect.right <= innerWidth
        )
          point = { x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 };
      }
      return point;
    });
  const point = await check();
  if (point) {
    await page.cdp("Input.dispatchMouseEvent", {
      type: "mouseMoved",
      ...point,
    });
    await waitForVisualStability(page);
    await check();
    await page.cdp("Input.dispatchMouseEvent", {
      type: "mouseMoved",
      x: 0,
      y: 0,
    });
  }
}

export async function verifyCollectionFiltersFit(
  page: Bun.WebView,
): Promise<void> {
  await evaluatePage(page, () => {
    const panel = document.querySelector<HTMLElement>(
      ".studio-collection-controls details[open] > div",
    );
    if (!panel) throw Error("Missing open collection filters");
    const bounds = panel.getBoundingClientRect();
    const controls = panel
      .closest(".studio-chat-session-picker, [data-studio-library]")
      ?.getBoundingClientRect();
    if (
      !controls ||
      bounds.left < controls.left - 1 ||
      bounds.right > controls.right + 1 ||
      bounds.width <= 0 ||
      panel.scrollWidth > panel.clientWidth + 1
    )
      throw Error("Collection filters overflow their panel");
    for (const field of panel.querySelectorAll("select, input")) {
      const rect = field.getBoundingClientRect();
      if (
        rect.width <= 0 ||
        rect.left < bounds.left - 1 ||
        rect.right > bounds.right + 1 ||
        rect.right > innerWidth
      )
        throw Error("Collection filter control is clipped");
    }
    panel.querySelector<HTMLSelectElement>("select")?.focus();
  });
  await pressKey(page, ESCAPE_KEY);
  await evaluatePage(page, () => {
    const details = document.querySelector<HTMLDetailsElement>(
      ".studio-collection-controls details",
    );
    if (
      !details ||
      details.open ||
      document.activeElement !== details.querySelector("summary")
    )
      throw Error(
        "Escape must close only the filters and restore their trigger",
      );
  });
  await clickText(page, ".studio-collection-controls summary", "Filter");
}

export async function verifyNativeDateFits(page: Bun.WebView): Promise<void> {
  // The input's own scrollWidth does not expose clipped native date segments.
  // Inspect Chromium's user-agent shadow layout instead of guessing its locale.
  interface NativeNode {
    nodeId: number;
    nodeName: string;
    attributes?: string[];
    children?: NativeNode[];
    shadowRoots?: NativeNode[];
  }
  const tree = await page.cdp<{ root: NativeNode }>("DOM.getDocument", {
    depth: -1,
    pierce: true,
  });
  function nodes(node: NativeNode): NativeNode[] {
    return [
      node,
      ...[...(node.children ?? []), ...(node.shadowRoots ?? [])].flatMap(nodes),
    ];
  }
  const input = nodes(tree.root).find(
    (node) =>
      node.nodeName === "INPUT" && node.attributes?.includes("datetime-local"),
  );
  if (!input) throw Error("Missing native date input");
  const shadow = nodes(input);
  const edit = shadow.find((node) =>
    node.attributes?.includes("-webkit-datetime-edit"),
  );
  const fields = shadow.find((node) =>
    node.attributes?.includes("-webkit-datetime-edit-fields-wrapper"),
  );
  if (!edit || !fields) throw Error("Native date layout is unavailable");
  const box = await page.cdp<{ model: { content: number[] } }>(
    "DOM.getBoxModel",
    { nodeId: edit.nodeId },
  );
  const text = await page.cdp<{ model: { content: number[] } }>(
    "DOM.getBoxModel",
    { nodeId: fields.nodeId },
  );
  const left = box.model.content[0],
    right = box.model.content[2],
    textLeft = text.model.content[0],
    textRight = text.model.content[2];
  if (
    left === undefined ||
    right === undefined ||
    textLeft === undefined ||
    textRight === undefined ||
    textLeft < left - 1 ||
    textRight > right + 1
  )
    throw Error(
      `Native date/time segments are clipped: ${JSON.stringify({ left, right, textLeft, textRight })}`,
    );
}
