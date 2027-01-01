import { systemFixtures } from "../fixtures/studio-system";
import { STUDY_STATE } from "./options";
import {
  elementBounds,
  elementDisplay,
  evaluatePage,
  evaluatePageWith,
  runPageChecks,
} from "./page";
import { isStudioAppShellSurface } from "./surfaces";

interface DocumentDimensions {
  clientWidth: number;
  clientHeight: number;
  scrollWidth: number;
  scrollHeight: number;
  rootOverflowY: string;
  bodyOverflowY: string;
}

/**
 * The layout contract every capture must meet before its screenshot: no
 * document overflow, then the phone chrome, scroll ownership, typography,
 * and workspace geometry each surface family promises.
 */
export async function checkLayout(
  page: Bun.WebView,
  surface: string,
  width: number,
  viewportHeight: number,
): Promise<void> {
  const dimensions = await evaluatePage(page, () => ({
    clientWidth: document.documentElement.clientWidth,
    clientHeight: document.documentElement.clientHeight,
    scrollWidth: document.documentElement.scrollWidth,
    scrollHeight: document.documentElement.scrollHeight,
    rootOverflowY: getComputedStyle(document.documentElement).overflowY,
    bodyOverflowY: getComputedStyle(document.body).overflowY,
  }));
  if (dimensions.scrollWidth !== dimensions.clientWidth) {
    throw new Error(
      `${surface} at ${width}px has document overflow (${dimensions.scrollWidth} > ${dimensions.clientWidth})`,
    );
  }
  if (surface.startsWith("studio-") && width <= 640)
    await checkStudioPhoneChrome(page);
  if (
    surface.startsWith("studio-") &&
    !surface.startsWith("studio-chat") &&
    width <= 640
  )
    await checkStudioPhoneDocument(
      page,
      surface,
      width,
      viewportHeight,
      dimensions,
    );
  if (surface.startsWith("studio-"))
    await runPageChecks(page, [
      topBarIsOneRow,
      pageTabsAreOneRow,
      pageHeadingInsets,
      studioTypeRoles,
      hostedCardHeadings,
      tagPlaceholdersFit,
      wordsStayWhole,
      selectedMarkersClear,
      readingPaneFits,
    ]);
  if (surface === "studio-overview") await checkOverviewNavigation(page);
  if (width <= 640 && !STUDY_STATE) {
    if (surface === "studio-overview")
      await checkPhoneRow(
        page,
        "[data-home-composer] select, [data-home-composer] button",
        3,
      );
    if (surface === "studio-board")
      await checkPhoneRow(page, '[aria-label="Filter by column"] button', 5);
    if (surface === "studio-board-open")
      await checkPhoneRow(
        page,
        "[data-operator-detail-pane] form :is(input,button[type=submit])",
        2,
      );
    if (surface === "studio-chat")
      await checkPhoneRow(
        page,
        ".studio-chat-composer-form :is(label,textarea,button[type=submit])",
        3,
      );
  }
  if (surface.startsWith("studio-chat"))
    await checkStudioChatLayout(page, width, viewportHeight);
  if (isStudioAppShellSurface(surface))
    await checkStudioEditorLayout(page, surface, width, viewportHeight);
}

async function checkPhoneRow(
  page: Bun.WebView,
  selector: string,
  count: number,
): Promise<void> {
  const { width, boxes } = await evaluatePageWith(
    page,
    (query: string) => ({
      width: innerWidth,
      boxes: [...document.querySelectorAll(query)].map((node) => {
        const { left, right, width, height, bottom } =
          node.getBoundingClientRect();
        return { left, right, width, height, bottom };
      }),
    }),
    selector,
  );
  const baseline = boxes[0]?.bottom ?? 0;
  if (
    boxes.length !== count ||
    boxes.some(
      (box) =>
        box.width < 44 ||
        box.height < 44 ||
        Math.abs(box.bottom - baseline) > 1 ||
        box.left < 0 ||
        box.right > width,
    )
  )
    throw new Error(
      `Expected ${count} touch targets on one phone row: ${selector} ${JSON.stringify(boxes)}`,
    );
}

async function checkStudioPhoneChrome(page: Bun.WebView): Promise<void> {
  const chrome = await elementBounds(page, ".studio > .studio-chrome");
  // One row plus the device's top safe area. The fixtures have no notch.
  if (chrome?.height !== 56) {
    throw new Error(
      `Expected a 56px Studio phone header, got ${chrome?.height ?? "none"}`,
    );
  }
  await evaluatePage(page, () => {
    const bar = document.querySelector<HTMLElement>(".studio > .studio-chrome");
    if (!bar) throw new Error("Missing Studio phone bar");
    const frame = bar.getBoundingClientRect();
    for (const control of bar.querySelectorAll<HTMLElement>("a, button")) {
      if (
        control.closest(".studio-chrome-mobile-navigation, [role=menu]") ||
        control.classList.contains("studio-skip-content")
      )
        continue;
      const box = control.getBoundingClientRect();
      if (!box.height) continue;
      if (
        box.width < 44 ||
        box.height < 44 ||
        box.left < frame.left ||
        box.right > frame.right ||
        box.top < frame.top ||
        box.bottom > frame.bottom
      ) {
        throw new Error(
          `Phone bar target must fit on one row and be at least 44px: ${control.getAttribute("aria-label") ?? control.textContent} ${JSON.stringify(box)}`,
        );
      }
    }
  });
  const smallActions = await evaluatePage(page, () =>
    Array.from(
      document.querySelectorAll<HTMLElement>(
        '[data-record-trailing="true"] button[data-variant="link"]',
      ),
    )
      .filter((button) => {
        const bounds = button.getBoundingClientRect();
        const minimum =
          parseFloat(
            getComputedStyle(button).getPropertyValue("--console-touch"),
          ) || 40;
        return bounds.height > 0 && bounds.height < minimum;
      })
      .map((button) => button.textContent.trim()),
  );
  if (smallActions.length)
    throw new Error(
      `Text actions lost their phone touch targets: ${smallActions.join(", ")}`,
    );
}

/** Phone Studio surfaces other than Chat, which owns its own working room. */
async function checkStudioPhoneDocument(
  page: Bun.WebView,
  surface: string,
  width: number,
  viewportHeight: number,
  dimensions: DocumentDimensions,
): Promise<void> {
  const railDisplay = await elementDisplay(
    page,
    "[data-studio-shell] > [data-studio-body] > .rail",
  );
  if (railDisplay !== "none") {
    throw new Error(`Studio rendered a duplicate phone navigation rail`);
  }
  const hasOpenActionSheet =
    surface === "studio-administration-invitations-form" ||
    surface === "studio-refine-confirm" ||
    surface.startsWith("studio-navigation");
  await checkPhoneScrollOwnership(
    page,
    surface,
    viewportHeight,
    dimensions,
    hasOpenActionSheet,
  );
  await checkPhonePageHead(page, surface, width, dimensions);
  await checkPhoneMenu(page, hasOpenActionSheet);
  if (surface.startsWith("studio-administration")) {
    const records = await elementBounds(
      page,
      STUDY_STATE === "empty"
        ? "[data-detail-master]"
        : "[data-detail-master] [data-record-list]",
    );
    if (!records || records.width > width)
      throw new Error(
        "Administration must use bounded record lists, not reflowed tables",
      );
  }
}

/**
 * One phone scroll region, and the right one owns it. The editor is an app
 * shell — fixed pane switcher, pinned save bar — so it locks the document
 * and scrolls its panes. Reading surfaces are documents: locking them
 * would pin the mobile browser's collapsible URL bar open, costing more
 * viewport than the chrome budget ever saves, so the document scrolls and
 * nothing nested may scroll with it.
 */
async function checkPhoneScrollOwnership(
  page: Bun.WebView,
  surface: string,
  viewportHeight: number,
  dimensions: DocumentDimensions,
  hasOpenActionSheet: boolean,
): Promise<void> {
  const scrollRegions = await evaluatePage(page, () =>
    Array.from(document.querySelectorAll<HTMLElement>("*"))
      .filter((element) => {
        const overflowY = getComputedStyle(element).overflowY;
        return (
          (overflowY === "auto" || overflowY === "scroll") &&
          element.scrollHeight > element.clientHeight + 1 &&
          // A sheet pulled up over the page scrolls on its own, as a dialog does.
          !(
            element.closest("[data-studio-sheet]") &&
            getComputedStyle(
              element.closest<HTMLElement>("[data-studio-sheet]") ?? element,
            ).position === "fixed"
          )
        );
      })
      .map((element) => element.className.toString().slice(0, 60)),
  );
  if (hasOpenActionSheet) {
    const dialog = await elementBounds(
      page,
      '[role="dialog"], [role="alertdialog"]',
    );
    if (!dialog || dialog.y + dialog.height > viewportHeight + 1) {
      throw new Error(`Studio action sheet escaped the phone viewport`);
    }
  } else if (isStudioAppShellSurface(surface)) {
    if (
      dimensions.scrollHeight > dimensions.clientHeight + 1 &&
      dimensions.rootOverflowY !== "hidden" &&
      dimensions.bodyOverflowY !== "hidden"
    ) {
      throw new Error(
        `Studio editor created a second phone scroll region (${dimensions.scrollHeight} > ${dimensions.clientHeight})`,
      );
    }
  } else if (scrollRegions.length > 0) {
    throw new Error(
      `Studio nested a phone scroll region inside the document: ${JSON.stringify(scrollRegions)}`,
    );
  } else if (
    dimensions.rootOverflowY === "hidden" ||
    dimensions.bodyOverflowY === "hidden"
  ) {
    throw new Error(
      `Studio locked the phone document scroll on a reading surface`,
    );
  }
}

async function checkPhonePageHead(
  page: Bun.WebView,
  surface: string,
  width: number,
  dimensions: DocumentDimensions,
): Promise<void> {
  // On a phone the top bar carries the title; what stays of the head (facts,
  // switches) starts the page, and a head with nothing left is not drawn.
  const shown = await evaluatePage(page, () => {
    const element = document.querySelector(".studio-page-head");
    return element !== null && getComputedStyle(element).display !== "none";
  });
  const head = shown
    ? await elementBounds(page, ".studio-page-head")
    : { x: 0, y: 0, width: 0, height: 0 };
  // Measured from the top bar's foot.
  const bar = await elementBounds(page, ".studio > .studio-chrome");
  const barFoot = bar ? bar.y + bar.height : 56;
  if (!head || head.y > barFoot + 76) {
    const chrome = await evaluatePage(page, () =>
      [
        ".console-strip",
        ".rail",
        "[data-studio-page-parts]",
        "[data-studio-body]",
        ".studio-workspace-frame",
        "[data-studio-library]",
        ".account-studio-pane",
      ].map((selector) => {
        const element = document.querySelector(selector);
        if (!(element instanceof HTMLElement)) return `${selector}: absent`;
        const bounds = element.getBoundingClientRect();
        return `${selector}: y=${Math.round(bounds.y)} h=${Math.round(bounds.height)} display=${getComputedStyle(element).display}`;
      }),
    );
    throw new Error(
      `Studio content starts too low at ${width}px (${head?.y ?? "missing"})\n  ${chrome.join("\n  ")}`,
    );
  }
  const expectsPrimaryAction =
    surface === "studio-library" ||
    surface === "studio-projects" ||
    surface.startsWith("studio-administration-invitations");
  if (expectsPrimaryAction) {
    // The page's one action sits in the phone's top bar, on screen.
    const action = await elementBounds(page, "[data-studio-phone-action]");
    const bar = await elementBounds(page, ".studio-chrome");
    if (
      !action ||
      !bar ||
      action.width === 0 ||
      action.y < bar.y - 1 ||
      action.y + action.height > bar.y + bar.height + 1 ||
      action.x < 11 ||
      action.x + action.width > dimensions.clientWidth - 11
    ) {
      throw new Error(
        `Studio primary action is not in the phone top bar: ${JSON.stringify(action)}`,
      );
    }
  }
}

async function checkPhoneMenu(
  page: Bun.WebView,
  hasOpenActionSheet: boolean,
): Promise<void> {
  // The phone's sections are behind one button at the start of the top bar.
  const menu = await evaluatePage(page, () => {
    const button = document.querySelector("[data-studio-menu]");
    if (!(button instanceof HTMLElement) || button.offsetHeight === 0)
      return undefined;
    const { width, height } = button.getBoundingClientRect();
    button.focus();
    const focusReached = document.activeElement === button;
    button.blur();
    return { small: width < 44 || height < 44, focusReached };
  });
  if (menu?.small)
    throw new Error("Studio's phone menu button is below the touch size");
  if (!hasOpenActionSheet && menu?.focusReached === false)
    throw new Error("Studio's phone menu was not keyboard reachable");
}

// Page checks: serialized into the page, so each is self-contained.

function topBarIsOneRow(): void {
  const parts = Array.from(
    document.querySelectorAll(
      ".studio > .studio-chrome > :not(.studio-skip-content)",
    ),
    (part) => part.getBoundingClientRect(),
  ).filter(({ width, height }) => width > 0 && height > 0);
  const [first] = parts;
  if (!first) return;
  if (first.left > 24)
    throw new Error("Studio's top bar must begin at the screen's edge");
  if (
    parts.some(({ top, bottom }) => top >= first.bottom || bottom <= first.top)
  )
    throw new Error("Studio's top bar broke into two rows");
}

function pageTabsAreOneRow(): void {
  const strip = document.querySelector("[data-studio-page-parts]");
  if (!strip) return;
  const { height } = strip.getBoundingClientRect();
  if (height < 44 || height > 60)
    throw new Error(`A page's tabs take ${Math.round(height)}px, not one row`);
}

// Only phones scroll the document. Home and Library must let the reader
// reach the last row without moving the shell.
function readingPaneFits(): void {
  if (innerWidth <= 640) return;
  const pane = document.querySelector<HTMLElement>(
    "[data-studio-home], [data-studio-library], [data-studio-images], [data-studio-documents]",
  );
  if (!pane) return;
  if (
    pane.getBoundingClientRect().bottom > innerHeight + 1 ||
    (pane.scrollHeight > pane.clientHeight + 1 &&
      !["auto", "scroll"].includes(getComputedStyle(pane).overflowY))
  )
    throw new Error("Studio reading pane clips its last row");
}

function pageHeadingInsets(): void {
  const head = document.querySelector<HTMLElement>("[data-studio-page-head]");
  const frame = head?.closest<HTMLElement>(
    "[data-studio-editor], [data-studio-library], .studio-workspace-frame, .studio-chat-workspace, .account-column",
  );
  if (!head || !frame) return;
  // A head with nothing left on a phone (a singleton) is not drawn there.
  if (getComputedStyle(head).display === "none") return;
  if (
    innerWidth <= 640 &&
    head.querySelector('textarea[name="title"]') &&
    head.offsetHeight === 0
  ) {
    const edit = document.querySelector<HTMLElement>(
      ".studio-chrome-page button",
    );
    if (!edit || edit.offsetHeight < 44 || !edit.textContent.trim())
      throw new Error("The folded title must be editable from the phone bar");
    return;
  }
  // On a phone the top bar names the page; its head keeps only what is left.
  if (innerWidth <= 640 && head.hasAttribute("data-studio-head-barred")) {
    const named = document.querySelector(".studio-chrome-page");
    if (
      !named ||
      getComputedStyle(named).display === "none" ||
      !named.textContent.trim()
    )
      throw new Error("The phone top bar does not name the page");
    if (getComputedStyle(head.querySelector("h1") ?? head).display !== "none")
      throw new Error("A phone page names itself twice");
    return;
  }
  const box = head.getBoundingClientRect();
  const parent = frame.getBoundingClientRect();
  const inset = innerWidth <= 640 ? 16 : 36;
  const left = box.left - parent.left - frame.clientLeft + frame.scrollLeft;
  const right = frame.clientWidth - left - box.width;
  const top = box.top - parent.top - frame.clientTop + frame.scrollTop;
  if (Math.abs(left - inset) > 1 || Math.abs(right - inset) > 1)
    throw new Error(
      `Page heading inset mismatch: ${left}/${right}, expected ${inset}`,
    );
  if (
    frame.firstElementChild?.contains(head) &&
    Math.abs(top - (innerWidth <= 640 ? 24 : 36)) > 1
  )
    throw new Error(`Page heading top inset mismatch: ${top}`);
  const title = head.querySelector("h1");
  if (
    !title ||
    getComputedStyle(title).fontSize !==
      (innerWidth <= 640 ? "26px" : "36px") ||
    getComputedStyle(title).fontWeight !== "600"
  )
    throw new Error("Page heading display scale diverged");
  // On a phone the action is in the top bar; the head keeps none to place.
  const action = head.querySelector(".studio-page-head-action");
  if (action && getComputedStyle(action).display !== "none") {
    const control = action.getBoundingClientRect();
    const heading = title.getBoundingClientRect();
    if (
      control.left < heading.right - 1 ||
      control.top - heading.top > parseFloat(getComputedStyle(title).fontSize)
    )
      throw new Error(
        "Page action overlaps the title or falls below its first line",
      );
  }
  if (
    getComputedStyle(head).borderBottomWidth !== "2px" ||
    getComputedStyle(head).borderBottomColor !== getComputedStyle(title).color
  )
    throw new Error("Page heading divider diverged");
}

function studioTypeRoles(): void {
  const typeRoles = [
    {
      selector:
        ".people-detail-name, .account-section-title, .studio-leaf-head h2",
      size: "24px",
      weight: "500",
      tracking: -0.48,
    },
    {
      selector:
        ".account-section-label h3, .studio-chat-sessions-title, .studio-chat-context-card-title, .studio-mobile-group-name",
      size: "14px",
      weight: "650",
    },
    {
      selector:
        '.studio-leaf-label, [data-studio-editor] aside > div > h2, button[aria-label="Editor view"], [aria-label="Publication actions"] header, [aria-label="Publication actions"] b, [data-studio-shell] th',
      size: "10px",
      weight: "600",
      tracking: 1.2,
    },
  ];
  for (const role of typeRoles) {
    for (const element of document.querySelectorAll(role.selector)) {
      const font = getComputedStyle(element);
      if (
        font.fontSize !== role.size ||
        font.fontWeight !== role.weight ||
        (role.tracking !== undefined &&
          !(
            Math.abs(parseFloat(font.letterSpacing) - role.tracking) <= 0.01
          )) ||
        (role.size === "10px" && font.textTransform !== "uppercase")
      )
        throw new Error(
          `Studio type role diverged for ${element.textContent.trim()}: ${font.fontSize}/${font.fontWeight}/${font.letterSpacing}`,
        );
    }
  }
}

function hostedCardHeadings(): void {
  const shell = document.querySelector("[data-studio-shell]");
  const uiFamily = shell ? getComputedStyle(shell).fontFamily : undefined;
  const cardWeights: Record<string, string> = {
    "10px": "600",
    "14px": "650",
    "24px": "500",
    // Attention disclosures retain the shared control's separate callout role.
    "18px": "500",
  };
  for (const title of document.querySelectorAll("[data-card] > header > h2")) {
    if (!title.parentElement) throw new Error("Missing card heading owner");
    const font = getComputedStyle(title);
    const owner = getComputedStyle(title.parentElement);
    const tracking =
      font.fontSize === "10px"
        ? 1.2
        : font.fontSize === "24px"
          ? -0.48
          : undefined;
    if (
      (font.fontSize === "14px" && font.fontFamily !== uiFamily) ||
      (tracking !== undefined &&
        !(Math.abs(parseFloat(font.letterSpacing) - tracking) <= 0.01)) ||
      font.fontWeight !== cardWeights[font.fontSize] ||
      font.fontSize !== owner.fontSize ||
      font.fontWeight !== owner.fontWeight ||
      font.fontFamily !== owner.fontFamily ||
      font.letterSpacing !== owner.letterSpacing
    )
      throw new Error(
        `Hosted card type role diverged: ${title.textContent}/${font.fontSize}/${font.fontWeight}`,
      );
  }
}

function tagPlaceholdersFit(): void {
  const context = document.createElement("canvas").getContext("2d");
  if (!context) throw new Error("Cannot measure tag placeholders");
  for (const input of document.querySelectorAll<HTMLInputElement>(
    "input[data-studio-list-add]",
  )) {
    if (!input.getBoundingClientRect().width) continue;
    const font = getComputedStyle(input);
    context.font = `${font.fontWeight} ${font.fontSize} ${font.fontFamily}`;
    if (
      input.clientWidth -
        parseFloat(font.paddingLeft) -
        parseFloat(font.paddingRight) <
      context.measureText(input.placeholder).width + 2
    )
      throw new Error("Tag placeholder clips its label or caret");
  }
}

/**
 * Prose words never break across lines: a narrow column that splits "Review"
 * into "Revie / w" is squeezed, not wrapped. Identifiers and URLs may break.
 */
function wordsStayWhole(): void {
  const root = document.querySelector("main") ?? document.body;
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const text = node.textContent ?? "";
    for (const match of text.matchAll(
      /(?<=^|\s)[A-Za-z]{2,}(?=[.,:;!?)]*(?:\s|$))/g,
    )) {
      const range = document.createRange();
      range.setStart(node, match.index);
      range.setEnd(node, match.index + match[0].length);
      const tops = new Set(
        Array.from(range.getClientRects())
          .filter((rect) => rect.width > 0)
          .map((rect) => Math.round(rect.top)),
      );
      if (tops.size > 1) {
        // Name the squeezed element, so the failure points at its column.
        const parent = node.parentElement;
        const where = parent
          ? ` in <${parent.tagName.toLowerCase()} class="${parent.className}"> ${Math.round(parent.getBoundingClientRect().width)}px wide`
          : "";
        throw new Error(`The word "${match[0]}" breaks across lines${where}`);
      }
    }
  }
}

/**
 * An open row's accent edge keeps clear of its text: a marker drawn on a
 * flush row sits on the first letter of every line it spans.
 */
function selectedMarkersClear(): void {
  for (const row of document.querySelectorAll<HTMLElement>(
    'main [aria-current="true"]',
  )) {
    // A master hidden beside its open detail draws no marker.
    if (row.getClientRects().length === 0) continue;
    if (!getComputedStyle(row).boxShadow.includes("inset")) continue;
    const text = document.evaluate(
      ".//text()[normalize-space()]",
      row,
      null,
      XPathResult.FIRST_ORDERED_NODE_TYPE,
      null,
    ).singleNodeValue;
    if (!text) continue;
    const range = document.createRange();
    range.selectNodeContents(text);
    const gap =
      range.getBoundingClientRect().left - row.getBoundingClientRect().left;
    if (gap < 8)
      throw new Error(
        `An open row's marker sits ${Math.round(gap)}px from its text`,
      );
  }
}

async function checkOverviewNavigation(page: Bun.WebView): Promise<void> {
  await evaluatePage(page, () => {
    // A phone or a tablet has the drawer instead, which its own flow opens.
    if (innerWidth <= 900) return;
    // Overview is Home's page; Home lists its other pages under it.
    const pages = document.querySelector(
      '.rail .studio-leaf-rail[aria-label="Home pages"]',
    );
    if (!pages?.textContent.includes("Inbox"))
      throw new Error("Overview must list Home's pages under Home");
    const width =
      document.querySelector(".rail")?.getBoundingClientRect().width ?? 0;
    if (Math.abs(width - 232) > 1)
      throw new Error("Studio's sidebar is not one 232px column");
  });
}

async function checkStudioChatLayout(
  page: Bun.WebView,
  width: number,
  viewportHeight: number,
): Promise<void> {
  // The conversations stay beside the open one; on a phone one screen shows
  // at a time, the conversations or the one open over them.
  const conversations = await elementDisplay(
    page,
    ".studio-chat-session-picker",
  );
  const thread = await elementDisplay(page, ".studio-chat-thread");
  const shown = [conversations, thread].filter(
    (display) => display !== "missing" && display !== "none",
  ).length;
  if (conversations === "missing" || shown !== (width <= 640 ? 1 : 2)) {
    throw new Error(
      `Studio Chat must show ${width <= 640 ? "one screen" : "its conversations beside the open one"} at ${width}px`,
    );
  }
  if (thread === "none") return;
  const workspace = await elementBounds(page, ".studio-chat-room");
  const composer = await elementBounds(page, ".studio-chat-composer");
  const transcript = await elementBounds(page, ".studio-chat-thread-scroll");
  if (!transcript || !workspace || transcript.height < workspace.height * 0.55)
    throw new Error("Conversation must dominate the workspace");
  await evaluatePage(page, () => {
    if (
      document.querySelector(".studio-chat-workspace > [data-studio-page-head]")
    )
      throw new Error("Chat duplicates its page header");
    const form = document.querySelector(".studio-chat-composer-form");
    if (
      !form ||
      getComputedStyle(form).borderTopWidth !== "1px" ||
      getComputedStyle(form).borderRadius !== "12px"
    )
      throw new Error(
        `Composer frame missing: ${form ? getComputedStyle(form).cssText + form.className + getComputedStyle(form).borderTop : "missing"}`,
      );
    if (
      document.querySelector(".studio-chat-thread-scroll .studio-chat-context")
    )
      throw new Error("Context must stay outside the dialogue");
  });
  if (!composer) {
    throw new Error(`Studio Chat workspace did not render at ${width}px`);
  }
  if (composer.y + composer.height > viewportHeight + 1) {
    throw new Error(
      `Studio Chat composer escaped the viewport at ${width}px: ${JSON.stringify({ composer, workspace, viewportHeight, root: await elementBounds(page, ".studio"), frame: await elementBounds(page, ".studio-chat-workspace") })}`,
    );
  }
  if (composer.y + composer.height > workspace.y + workspace.height + 1) {
    throw new Error(
      `Studio Chat composer escaped its working room at ${width}px`,
    );
  }
}

async function checkStudioEditorLayout(
  page: Bun.WebView,
  surface: string,
  width: number,
  viewportHeight: number,
): Promise<void> {
  const stacked = await evaluatePage(page, () => {
    const editor = document.querySelector("[data-studio-editor]");
    return editor?.getAttribute("data-editor-presentation") !== "split";
  });
  if (stacked) {
    if (await elementBounds(page, ".studio-mobile-tabs"))
      throw new Error("Stacked editors must not duplicate body navigation");
    // Compare against the usable scrollport, not its scrollbar-inclusive box.
    const contentWidth = await evaluatePage(
      page,
      () =>
        document.querySelector("[data-studio-editor-content]")?.clientWidth ??
        0,
    );
    const properties = await elementBounds(page, "[data-studio-properties]");
    const insets = width > 640 ? 72 : 40;
    if (
      !contentWidth ||
      !properties ||
      properties.width < contentWidth - insets - 2
    )
      throw new Error("System Properties must use the available editor width");
    if ((await elementDisplay(page, "[data-markdown-toggle]")) === "none")
      throw new Error("The Markdown toggle must remain available on phones");
  } else {
    // On phones Markdown moves beside Details in the bottom bar.
    const modes = await elementDisplay(page, "[data-markdown-toggle]");
    const details = await elementDisplay(page, ".studio-details-toggle");
    if (
      modes === "none" ||
      modes === "missing" ||
      width <= 640 !== (details !== "none" && details !== "missing")
    )
      throw new Error(`Studio responsive mode mismatch at ${width}px`);
  }
  if (width <= 900) {
    const pipeline = await elementBounds(page, "[data-studio-save-bar]");
    if (!pipeline || pipeline.y + pipeline.height > viewportHeight + 1)
      throw new Error(`Studio save bar escaped the viewport at ${width}px`);
    if (width <= 640) {
      const more = await elementBounds(
          page,
          'button[aria-label="More document actions"]',
        ),
        save = await elementBounds(page, ".studio-editor-head-save");
      const readOnlyProfile = systemFixtures.get(
        surface.slice("studio-system-".length),
      )?.readOnly;
      // A draft saves as it is typed: its save state stands where Save
      // does for other entries, in view, but it is no control to size.
      const saveState = await elementBounds(
        page,
        ".studio-editor-head-save-status",
      );
      if (readOnlyProfile) {
        if (save) throw Error("Read-only profiles must not offer Save");
      } else if (saveState) {
        if (saveState.y > 220)
          throw Error(
            "Phone save state must remain visible in the document head",
          );
      } else if (!save || save.width < 44 || save.height < 44 || save.y > 220)
        throw Error("Phone Save must remain visible in the document head");
      if (more && (more.y > 220 || more.width < 44 || more.height < 44))
        throw Error(
          `Phone document actions must sit beside Save in the head: ${JSON.stringify({ more, save })}`,
        );
    }
  }
}
