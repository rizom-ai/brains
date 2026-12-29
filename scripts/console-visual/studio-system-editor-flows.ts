import { isRecord } from "@brains/utils/is-record";
import { systemFixtures } from "../fixtures/studio-system";
import {
  type VisualCase,
  auditAccessibility,
  recordVisualCapture,
  screenshot,
  settleVisualCapture,
} from "./capture";
import type { FixtureServerState } from "./fixture-routes";
import {
  clickSelector,
  elementBounds,
  evaluatePage,
  fillLabel,
  waitForPage,
  waitForText,
} from "./page";
import { showBodyMode } from "./studio-editor-flows";

const studioSaveSelector = ".studio-editor-head-save";

/** Phone System editors show their Markdown and back without hiding Properties. */
export async function exerciseSystemBodyModes(
  page: Bun.WebView,
): Promise<void> {
  for (const mode of ["markdown", "write"] as const) {
    await showBodyMode(page, mode);
    if (!(await elementBounds(page, "[data-studio-properties]")))
      throw new Error("Body view changes must not hide System Properties");
  }
  await evaluatePage(page, () => {
    const content = document.querySelector<HTMLElement>(
      "[data-studio-editor-content]",
    );
    if (content) content.scrollTop = 0;
  });
}

/** System documents also capture their body in Source mode. */
export async function captureSystemBody({
  page,
  surface,
  viewport,
  climate,
}: VisualCase): Promise<void> {
  await evaluatePage(page, () =>
    document
      .querySelector("[data-studio-editor-content] > section > header")
      ?.scrollIntoView({ block: "start" }),
  );
  await settleVisualCapture(page);
  const bodyName = `${surface}-body-${viewport.width}x${viewport.height}-${climate}`;
  await auditAccessibility(page, bodyName);
  await recordVisualCapture(`${bodyName}.png`, await screenshot(page));
}

/**
 * Nested validation focuses its field, and a save after mode changes sends
 * the edited value beside its siblings with the exact body bytes.
 */
export async function verifySystemSavePayload(
  page: Bun.WebView,
  state: FixtureServerState,
): Promise<void> {
  const original = systemFixtures.get("style-guide")?.entity;
  if (!original || !isRecord(original.frontmatter["voice"]))
    throw Error("Missing real Style guide fixture");
  await fillLabel(page, "Summary", "!!");
  await clickSelector(page, studioSaveSelector);
  await waitForText(page, "Review this summary.");
  if (
    !(await evaluatePage(
      page,
      () => document.activeElement?.getAttribute("aria-invalid") === "true",
    ))
  )
    throw Error("Nested validation must focus its field");
  const summary = "A revised voice, kept only in this fixture.";
  await fillLabel(page, "Summary", summary);
  for (const mode of ["markdown", "write"] as const)
    await showBodyMode(page, mode);
  await clickSelector(page, studioSaveSelector);
  const expected = {
    ...original.frontmatter,
    voice: { ...original.frontmatter["voice"], summary },
  };
  await waitForPage(
    "System save payload",
    async () =>
      JSON.stringify(state.lastSystemSave?.frontmatter) ===
      JSON.stringify(expected),
  );
  if (
    JSON.stringify(state.lastSystemSave?.frontmatter) !==
      JSON.stringify(expected) ||
    state.lastSystemSave?.body !== original.body
  )
    throw Error(
      "Nested edits and mode changes must preserve siblings and exact body bytes",
    );
  console.log(
    "✓ System nested validation, draft handoff and unchanged body payload",
  );
}
