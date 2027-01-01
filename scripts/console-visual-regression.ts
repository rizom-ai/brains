/**
 * Console visual regression: renders the Dashboard and every Studio surface
 * from fixtures, at each viewport and climate, verifies their behavior and
 * layout contracts, and compares each capture with its committed baseline.
 * The harness lives in `scripts/console-visual/`; see
 * `test/visual/console/README.md` for running it.
 */
import { mkdir } from "node:fs/promises";
import { chromeBackend } from "./accessibility/browser";
import { supportsStudioStudyState } from "./fixtures/studio-study-state";
import { systemFixtures } from "./fixtures/studio-system";
import {
  type VisualCase,
  auditAccessibility,
  failures,
  openCapturePage,
  recordVisualCapture,
  rememberInteraction,
  restoreInteraction,
  screenshot,
  settleVisualCapture,
} from "./console-visual/capture";
import {
  exerciseDashboard,
  verifyAgentList,
  verifyDashboardFixtureStates,
} from "./console-visual/dashboard-flows";
import type { FixtureServerState } from "./console-visual/fixture-routes";
import { startFixtureServer } from "./console-visual/fixture-server";
import { checkLayout } from "./console-visual/layout-checks";
import {
  ARTIFACT_DIR,
  BASELINE_DIR,
  CLIMATE_FILTER,
  CLIMATES,
  STUDY_STATE,
  SURFACE_FILTER,
  SURFACE_PREFIX,
  UPDATE,
  VIEWPORT_FILTER,
  VIEWPORTS,
} from "./console-visual/options";
import {
  ESCAPE_KEY,
  clickSelector,
  clickText,
  fillLabel,
  pointerDownSelector,
  pressKey,
  waitForSelector,
  focusSelector,
  evaluatePage,
  navigateToNetworkIdle,
  waitForPage,
  waitForText,
  waitForVisualStability,
} from "./console-visual/page";
import { runStudyStateCase } from "./console-visual/study-states";
import { CASE_DEADLINE_MS, withDeadline } from "./console-visual/case-deadline";
import {
  exerciseStudioChat,
  verifyChatAttachments,
} from "./console-visual/studio-chat-flows";
import {
  verifyAdministrationRecords,
  verifyDirectStudioNavigation,
  verifyDisabledPrimaries,
  verifyRecordTypography,
  verifySettingsTouchTargets,
  verifyStudioKeyboardAccess,
  verifyStudioDrawer,
  verifyStudioProfileNavigation,
} from "./console-visual/studio-checks";
import {
  exerciseStudioConflict,
  exerciseStudioInvalid,
  exerciseStudioUpload,
  verifyHomeDraft,
} from "./console-visual/studio-draft-flows";
import {
  captureEditorProperties,
  exerciseStudioEditor,
  pullUpPhoneDetails,
} from "./console-visual/studio-editor-flows";
import {
  exerciseStudioAsk,
  exerciseStudioDelete,
  exerciseStudioPalette,
} from "./console-visual/studio-entry-action-flows";
import {
  captureSystemBody,
  exerciseSystemBodyModes,
  verifySystemSavePayload,
} from "./console-visual/studio-system-editor-flows";
import {
  exerciseContentSync,
  exerciseStudioAccount,
  exerciseStudioLibrary,
  exerciseStudioNavigation,
  verifyBoardLeave,
  verifyInboxHistory,
  verifyLibraryReturn,
  exerciseStudioPublishing,
  exerciseStudioRefine,
  exerciseStudioSite,
  exerciseStudioTraffic,
} from "./console-visual/studio-workspace-flows";
import {
  type SurfacePlan,
  consoleSurfaces,
  planSurface,
  viewportCapturesSurface,
} from "./console-visual/surfaces";

/** Interactions that bring a surface into the state its capture pins. */
async function exerciseSurface(
  visualCase: VisualCase,
  plan: SurfacePlan,
): Promise<void> {
  const { page, surface, viewport, climate } = visualCase;
  if (
    surface === "studio-system" &&
    viewport.width <= 640 &&
    climate === "instrument"
  )
    await exerciseSystemBodyModes(page);
  if (surface.startsWith("studio-navigation"))
    await exerciseStudioNavigation(visualCase);
  if (
    surface === "studio-overview" &&
    viewport.width <= 640 &&
    climate === "instrument"
  )
    await verifyStudioDrawer(page);
  if (surface.startsWith("studio-chat")) await exerciseStudioChat(visualCase);
  if (plan.isDashboard) await exerciseDashboard(visualCase);
  if (surface === "studio-library") await exerciseStudioLibrary(visualCase);
  if (surface === "studio-images") {
    // Open the first image that needs describing, as the capture shows it.
    await waitForSelector(page, '[data-studio-image="image/sensor-wall"]');
    await clickSelector(page, '[data-studio-image="image/sensor-wall"]');
    await waitForSelector(page, "[data-studio-image-details]");
  }
  if (surface.startsWith("studio-refine"))
    await exerciseStudioRefine(visualCase);
  if (surface === "studio-overview") await waitForText(page, "Needs you");
  if (surface === "studio-history") await waitForText(page, "What happened");
  if (surface === "studio-content-sync") await exerciseContentSync(visualCase);
  if (surface === "studio-site") await exerciseStudioSite(page);
  if (surface === "studio-traffic") await exerciseStudioTraffic(page);
  if (surface === "studio-publishing") await exerciseStudioPublishing(page);
  if (
    surface === "studio-content-sync" ||
    surface === "studio-inbox" ||
    surface === "studio-history"
  )
    await verifyRecordTypography(page);
  if (surface === "studio-appearance") {
    await waitForSelector(page, "#appearance-intro");
    await fillLabel(
      page,
      "Introduction",
      "Field notes from the public garden.",
    );
    await waitForText(page, "Field notes from the public garden.");
    await evaluatePage(page, () => {
      if (document.querySelector('input[name="accent"]'))
        throw new Error("Dashboard colors must follow the site theme");
      const topic = document.querySelector<HTMLSelectElement>(
        'select:has(option[value="topic:trust"])',
      );
      if (topic?.value !== "")
        throw new Error("Expected automatic topic selection");
      topic.value = "topic:trust";
      topic.dispatchEvent(new Event("change", { bubbles: true }));
    });
    await clickSelector(page, 'button[aria-label="Choose Logo or avatar"]');
    await waitForText(page, "Sensor wall");
    await clickText(page, "button", "Sensor wall");
    await waitForSelector(page, '#appearance-preview img[src^="blob:"]');
    await clickText(page, "button", "Save appearance");
    await waitForText(page, "Saved to the public Dashboard.");
    await evaluatePage(page, () => {
      if (!document.querySelector('option[value="topic:trust"]:checked'))
        throw new Error("Saved topic selection was lost");
      window.scrollTo(0, 0);
    });
  }
  if (surface === "studio-account") await exerciseStudioAccount(visualCase);
  if (surface === "studio-administration-invitations-form")
    await clickSelector(page, ".declarative-action-disclosure");
  if (surface === "studio-delete") await exerciseStudioDelete(visualCase);
  if (surface === "studio-editor") await exerciseStudioEditor(visualCase);
  if (surface === "studio-ask") await exerciseStudioAsk(visualCase);
  if (surface === "studio-palette") await exerciseStudioPalette(visualCase);
  if (surface === "studio-conflict") await exerciseStudioConflict(page);
  if (surface === "studio-invalid") await exerciseStudioInvalid(visualCase);
  if (surface === "studio-upload") await exerciseStudioUpload(visualCase);
  if (surface === "studio-other-brains") {
    if (viewport.width <= 640) await pullUpPhoneDetails(page);
    await waitForText(page, "atlas.example shared with this brain");
  }
  if (
    ["studio-chat", "studio-administration", "studio-account"].includes(surface)
  )
    await verifyDirectStudioNavigation(page, surface, viewport.width);
  if (
    [
      "studio-administration",
      "studio-administration-invitations",
      "studio-administration-audit",
    ].includes(surface)
  )
    await verifyAdministrationRecords(page, surface);
}

/**
 * Verifies the settled surface, captures it, runs the follow-up checks that
 * leave the captured state, then records the capture.
 */
async function captureSurface(
  visualCase: VisualCase,
  state: FixtureServerState,
): Promise<void> {
  const { page, surface, viewport, climate } = visualCase;
  await evaluatePage(page, () => document.fonts.ready);
  await waitForVisualStability(page);
  // The surface as its flow left it: the checks below move focus and the
  // pointer, and the capture must not show whichever of them ran last.
  await rememberInteraction(page);
  await checkLayout(page, surface, viewport.width, viewport.height);
  if (surface.startsWith("studio-")) await verifyStudioKeyboardAccess(page);
  await auditAccessibility(
    page,
    `${surface}-${viewport.width}x${viewport.height}-${climate}`,
  );
  await settleVisualCapture(page);
  await verifyDisabledPrimaries(page);
  // Give back the focus the surface had before the checks, and take the
  // pointer off the page: what they left focused or hovered would otherwise
  // decide how a field or button is drawn, and which ran last is timing.
  await restoreInteraction(page);
  // Focus last, once motion is frozen: the keyboard and accessibility checks
  // above move focus, and a ring focused before the freeze starts its
  // transition, so the capture would catch whichever frame of it was drawn.
  if (surface === "studio-board-focus")
    await focusSelector(page, "[data-matrix-cell] li [data-row-link]");
  // Narrower, an open item has the page and its filters step aside.
  if (surface === "studio-inbox-open" && viewport.width >= 1200)
    await focusSelector(page, "main select");
  const image = await screenshot(page);
  if (surface === "studio-editor") await captureEditorProperties(visualCase);
  if (surface === "studio-system" || surface === "studio-system-anchor-profile")
    await captureSystemBody(visualCase);
  if (
    surface === "studio-system" &&
    viewport.width === 1440 &&
    climate === "instrument"
  )
    await verifySystemSavePayload(page, state);
  if (surface === "dashboard") await verifyDashboardFixtureStates(visualCase);
  if (surface === "dashboard-network") await verifyAgentList(visualCase);
  const name = `${surface}-${viewport.width}x${viewport.height}-${climate}.png`;
  await recordVisualCapture(name, image);
  if (surface === "studio-section-settings" && viewport.width <= 640)
    await verifySettingsTouchTargets(page);
  if (
    surface === "studio-overview" &&
    (viewport.width === 390 || viewport.width === 1440)
  )
    await verifyHomeDraft(page);
  if (surface === "studio-account") {
    // The account menu, open over the page it was opened from.
    await pointerDownSelector(page, ".studio-chrome-identity");
    await waitForSelector(page, '[role="menuitem"]');
    await waitForVisualStability(page);
    await recordVisualCapture(
      `studio-account-menu-${viewport.width}x${viewport.height}-${climate}.png`,
      await screenshot(page),
    );
    await pressKey(page, ESCAPE_KEY);
  }
  if (surface === "studio-chat" || surface === "studio-account")
    await verifyStudioProfileNavigation(page, surface);
  if (surface === "studio-chat") await verifyChatAttachments(visualCase);
  if (surface === "studio-library" && viewport.width === 1440)
    await verifyLibraryReturn(page);
  if (
    surface === "studio-board" &&
    (viewport.width === 390 || viewport.width === 1440)
  )
    await verifyBoardLeave(page);
  if (surface === "studio-inbox" && viewport.width === 390)
    await verifyInboxHistory(page);
}

await mkdir(BASELINE_DIR, { recursive: true });
await mkdir(ARTIFACT_DIR, { recursive: true });
const fixtureServer = await startFixtureServer();

const executablePath = process.env["CONSOLE_CHROMIUM_PATH"];
if (!executablePath) {
  await fixtureServer.stop();
  throw new Error("Set CONSOLE_CHROMIUM_PATH to a Chromium executable.");
}
const browserBackend = chromeBackend(executablePath);
try {
  for (const climate of CLIMATES) {
    if (CLIMATE_FILTER && climate !== CLIMATE_FILTER) continue;
    for (const viewport of VIEWPORTS) {
      if (
        VIEWPORT_FILTER &&
        `${viewport.width}x${viewport.height}` !== VIEWPORT_FILTER
      )
        continue;
      for (const surface of consoleSurfaces()) {
        if (SURFACE_FILTER && surface !== SURFACE_FILTER) continue;
        if (SURFACE_PREFIX && !surface.startsWith(SURFACE_PREFIX)) continue;
        if (STUDY_STATE && !supportsStudioStudyState(surface, STUDY_STATE))
          continue;
        const plan = planSurface(surface, STUDY_STATE);
        if (!viewportCapturesSurface(surface, viewport)) continue;
        const caseName = `${surface} ${viewport.width}x${viewport.height} ${climate}`;
        console.error(`→ ${caseName}`);
        await withDeadline(
          (async (): Promise<void> => {
            fixtureServer.state.reviewingSystem = plan.reviewingSystem;
            fixtureServer.state.refining = plan.refining;
            fixtureServer.state.remembering = plan.remembering;
            fixtureServer.state.fromOtherBrains = plan.fromOtherBrains;
            fixtureServer.state.showProjects =
              surface.startsWith("studio-projects");
            const page = await openCapturePage(
              viewport,
              browserBackend,
              fixtureServer.origin,
              "responsive",
            );
            const visualCase: VisualCase = {
              page,
              surface,
              viewport,
              climate,
              origin: fixtureServer.origin,
            };
            await navigateToNetworkIdle(
              page,
              `${fixtureServer.origin}${plan.route}?climate=${climate}${plan.workspaceQuery}`,
            );
            const systemFixture = systemFixtures.get(plan.systemType);
            const emptySystemDocument =
              plan.reviewingSystem &&
              !plan.systemCollection &&
              systemFixture?.hasBody &&
              systemFixture.entity.body.trim() === "";
            if (emptySystemDocument)
              await waitForPage(
                "Properties visible when the document has no body",
                () =>
                  evaluatePage(
                    page,
                    () =>
                      document.querySelector<HTMLDetailsElement>(
                        "details[data-studio-properties]",
                      )?.open === true,
                  ),
              );
            if (STUDY_STATE) {
              await runStudyStateCase(visualCase, STUDY_STATE);
              page.close();
              return;
            }
            await exerciseSurface(visualCase, plan);
            await captureSurface(visualCase, fixtureServer.state);
            page.close();
          })(),
          CASE_DEADLINE_MS,
          caseName,
        );
      }
    }
  }
} finally {
  Bun.WebView.closeAll();
  await fixtureServer.stop();
}

failures.push(
  ...new Set(
    fixtureServer.state.policyViolations.map(
      (report) => `Content-Security-Policy: ${report}`,
    ),
  ),
);
if (failures.length > 0) {
  throw new Error(
    `Console visual regression failed:\n${failures.join("\n")}\nReview artifacts in ${ARTIFACT_DIR}.`,
  );
}
console.log(
  UPDATE
    ? `Updated console baselines in ${BASELINE_DIR}`
    : "Console visual regression passed.",
);
