import { writeFile } from "node:fs/promises";
import path from "node:path";
import { getErrorMessage } from "@brains/utils/error";
import { runAxeAudit } from "../accessibility/axe-audit";
import { measureUndecidedContrast } from "../accessibility/measured-contrast";
import { chromeProfile } from "../accessibility/browser";
import {
  ARTIFACT_DIR,
  AUDIT_ACCESSIBILITY,
  BASELINE_DIR,
  FIXED_NOW,
  STUDY_STATE,
  UPDATE,
} from "./options";
import {
  BoundedWebView,
  boundPageCall,
  evaluatePage,
  livenessProbe,
} from "./page";
import { CHANGED_PIXEL_THRESHOLD, comparePng } from "./png";

/** One surface, at one viewport, in one climate, open in its own page. */
export interface VisualCase {
  page: Bun.WebView;
  surface: string;
  viewport: { readonly width: number; readonly height: number };
  climate: string;
  /** `http://127.0.0.1:<port>` of the fixture server. */
  origin: string;
}

/** Comparison and audit failures, reported together once every case ran. */
export const failures: string[] = [];

export async function openCapturePage(
  viewport: VisualCase["viewport"],
  backend: Bun.WebView.Backend,
  origin: string,
  conversation: string,
): Promise<Bun.WebView> {
  const page = new BoundedWebView({
    width: viewport.width,
    height: viewport.height,
    backend,
    dataStore: chromeProfile(),
  });
  await page.navigate("about:blank");
  // Each capture starts from a fresh fixture preference. The browser backend
  // can reuse storage across WebViews; collapsed captures must not seed the next case.
  await page.cdp("Storage.clearDataForOrigin", {
    origin,
    storageTypes: "local_storage",
  });
  await page.cdp("Emulation.setLocaleOverride", { locale: "en-GB" });
  await page.cdp("Emulation.setTimezoneOverride", { timezoneId: "UTC" });
  await addVisualInitScript(page, conversation);
  return page;
}

async function addVisualInitScript(
  page: Bun.WebView,
  conversation: string,
): Promise<void> {
  await page.cdp("Page.addScriptToEvaluateOnNewDocument", {
    source: `(() => {
      // The whole clock: a page also reads the time as new Date() or Date().
      const now = ${FIXED_NOW};
      Date.now = () => now;
      globalThis.Date = new Proxy(Date, {
        construct: (target, args, newTarget) =>
          Reflect.construct(target, args.length > 0 ? args : [now], newTarget),
        apply: target => new target(now).toString(),
      });
      // Keep Account snapshots in the normal browser-tab state. Prompt timing
      // varies by profile; studio-install.test.ts covers the installable state.
      window.addEventListener("beforeinstallprompt", event => {
        event.preventDefault();
        event.stopImmediatePropagation();
      });
      localStorage.setItem(
        "console.climate",
        new URL(location.href).searchParams.get("climate") ?? "instrument",
      );
      if (${JSON.stringify(STUDY_STATE !== "empty")}) localStorage.setItem(
        "brain:web-chat:conversation-id",
        ${JSON.stringify(conversation)},
      );
    })()`,
  });
}

export async function settleVisualCapture(page: Bun.WebView): Promise<void> {
  await evaluatePage(page, async () => {
    await document.fonts.ready;
    const style = document.createElement("style");
    style.textContent =
      "*,*::before,*::after{animation-duration:0s!important;animation-delay:0s!important;transition-duration:0s!important;caret-color:transparent!important}";
    document.head.append(style);
    // Zero durations stop only what starts afterwards: a transition already
    // under way (a control enabled once its data loaded) keeps its own clock,
    // so the capture could land mid-way. Run every one to its end. Infinite
    // animations cannot finish; the zero duration above holds them instead.
    for (const animation of document.getAnimations()) {
      const timing = animation.effect?.getComputedTiming();
      if (timing?.endTime !== Infinity) animation.finish();
    }
    // SVG animations (<animate>, <animateMotion>) run on each SVG's own clock,
    // which CSS cannot stop: hold every clock at its start, so each capture
    // draws the same frame.
    for (const svg of document.querySelectorAll("svg")) {
      svg.pauseAnimations();
      svg.setCurrentTime(0);
    }
    await new Promise<void>((resolve) =>
      requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
    );
  });
}

type CaptureFocusHost = Window & {
  __captureFocus?: { element: Element | null; visible: boolean };
};

/**
 * Remembers what the surface has focused, and whether it shows a ring, once
 * its flow has settled and before the checks that run ahead of a capture
 * move focus and the pointer about. A flow waits on what it sets, so this
 * state is the same every run; what the checks leave is not.
 */
export async function rememberInteraction(page: Bun.WebView): Promise<void> {
  await evaluatePage(page, () => {
    const element =
      document.activeElement === document.body ? null : document.activeElement;
    (window as CaptureFocusHost).__captureFocus = {
      element,
      visible: element?.matches(":focus-visible") ?? false,
    };
  });
}

/**
 * Puts the page back into the state `rememberInteraction` recorded: the same
 * element focused without scrolling to it, or nothing focused; and the
 * pointer off the page, where it hovers nothing. Whichever check ran last
 * then never decides how a field or button is drawn. A surface that captures
 * a focus state of its own sets it after this.
 */
export async function restoreInteraction(page: Bun.WebView): Promise<void> {
  // Off the page entirely: a point inside it would hover whatever lies there.
  await page.cdp("Input.dispatchMouseEvent", {
    type: "mouseMoved",
    x: -1,
    y: -1,
  });
  await evaluatePage(page, async () => {
    const host = window as CaptureFocusHost;
    const remembered = host.__captureFocus;
    delete host.__captureFocus;
    const active = document.activeElement;
    if (
      remembered?.element instanceof HTMLElement &&
      remembered.element.isConnected
    )
      remembered.element.focus({
        focusVisible: remembered.visible,
        preventScroll: true,
      });
    else if (active instanceof HTMLElement || active instanceof SVGElement)
      active.blur();
    // Hover leaves a few frames after the pointer does; wait until it has,
    // within a bound, so a page that keeps a :hover cannot stall the run.
    const until = performance.now() + 2000;
    await new Promise<void>((resolve) => {
      const tick = (): void => {
        if (
          document.querySelectorAll(":hover").length === 0 ||
          performance.now() > until
        )
          requestAnimationFrame(() => resolve());
        else requestAnimationFrame(tick);
      };
      tick();
    });
  });
}

export async function screenshot(page: Bun.WebView): Promise<Buffer> {
  return boundPageCall(
    page.screenshot({ encoding: "buffer", format: "png" }),
    "screenshot",
    livenessProbe(page, "evaluate"),
  );
}

/** Compares a capture with its baseline, or replaces the baseline on --update. */
export async function recordVisualCapture(
  name: string,
  image: Buffer,
): Promise<void> {
  const baselinePath = path.join(BASELINE_DIR, name);
  if (UPDATE) {
    const ratio = await comparePng(image, baselinePath).catch(() => 1);
    if (ratio > CHANGED_PIXEL_THRESHOLD) await writeFile(baselinePath, image);
  } else {
    // Keep CI-native evidence even when small, intentional changes (for
    // example rail marks) fall below the whole-page comparison threshold.
    await writeFile(path.join(ARTIFACT_DIR, name), image);
    try {
      const ratio = await comparePng(image, baselinePath);
      if (ratio > CHANGED_PIXEL_THRESHOLD) {
        failures.push(`${name}: ${(ratio * 100).toFixed(2)}% pixels changed`);
      }
    } catch (error) {
      failures.push(`${name}: ${getErrorMessage(error)}`);
    }
  }
}

/** Writes review evidence that has no committed baseline. */
export async function saveArtifactScreenshot(
  page: Bun.WebView,
  name: string,
): Promise<void> {
  await writeFile(path.join(ARTIFACT_DIR, name), await screenshot(page));
}

export async function auditAccessibility(
  page: Bun.WebView,
  name: string,
): Promise<void> {
  if (!AUDIT_ACCESSIBILITY) return;
  const audit = await runAxeAudit(page);
  // What axe cannot decide is measured as drawn.
  const contrast = await measureUndecidedContrast(page, audit.incomplete, () =>
    screenshot(page),
  );
  await writeFile(
    path.join(ARTIFACT_DIR, `${name}-a11y.json`),
    JSON.stringify({ ...audit, measuredContrast: contrast }, null, 2),
  );
  if (audit.violations.length)
    failures.push(
      `${name}: accessibility ${audit.violations.map((violation) => `${violation.id} (${violation.nodes.length})`).join(", ")}`,
    );
  const low = contrast.measured.filter(
    (entry) => entry.ratio + 0.005 < entry.required,
  );
  if (low.length)
    failures.push(
      `${name}: measured contrast ${low.map((entry) => `${entry.target} ${entry.ratio.toFixed(2)}:1 < ${entry.required}:1`).join(", ")}`,
    );
}
