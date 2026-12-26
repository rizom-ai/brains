import { describe, expect, it } from "bun:test";
import { systemFixtures } from "../fixtures/studio-system";
import {
  consoleSurfaces,
  isStudioAppShellSurface,
  planSurface,
  viewportCapturesSurface,
} from "./surfaces";

describe("consoleSurfaces", () => {
  it("captures every System profile except the Style guide, which studio-system covers", () => {
    const surfaces = consoleSurfaces();
    const systemProfiles = [...systemFixtures.keys()]
      .filter((key) => key !== "style-guide")
      .map((key) => `studio-system-${key}`);
    expect(surfaces).toEqual(expect.arrayContaining(systemProfiles));
    expect(surfaces).not.toContain("studio-system-style-guide");
    expect(new Set(surfaces).size).toBe(surfaces.length);
  });

  it("captures the Dashboard first and the secondary editor states last", () => {
    const surfaces = consoleSurfaces();
    expect(surfaces.slice(0, 3)).toEqual([
      "dashboard",
      "dashboard-knowledge",
      "dashboard-network",
    ]);
    expect(surfaces.slice(-5)).toEqual([
      "studio-delete",
      "studio-conflict",
      "studio-invalid",
      "studio-upload",
      "studio-other-brains",
    ]);
  });
});

describe("planSurface", () => {
  it.each([
    ["dashboard-network", "/dashboard"],
    ["studio-library", "/studio/entities/posts"],
    ["studio-refine", "/studio/entities/posts"],
    ["studio-refine-confirm", "/studio/entities/posts"],
    ["studio-images", "/studio/images"],
    ["studio-series", "/studio/entities/series"],
    ["studio-series-open", "/studio/entities/series/trust-and-identity"],
    ["studio-editor", "/studio/entities/posts/field-notes"],
    ["studio-ask", "/studio/entities/posts/field-notes"],
    ["studio-palette", "/studio/entities/posts/field-notes"],
    ["studio-upload", "/studio/entities/posts/field-notes"],
    ["studio-overview", "/studio/workspaces/studio%3Aoverview"],
    ["studio-account", "/studio/workspaces/studio%3Aaccount"],
    ["studio-chat-context", "/chat"],
    ["studio-inbox", "/studio/workspaces/unified-inbox%3Ainbox"],
    ["studio-content-sync", "/studio/workspaces/directory-sync%3Async"],
    ["studio-site", "/studio/workspaces/site-builder%3Asite"],
    ["studio-traffic", "/studio/workspaces/analytics%3Atraffic"],
    ["studio-publishing", "/studio/workspaces/content-pipeline%3Apublishing"],
    ["studio-board", "/studio/workspaces/action-board%3Aboard"],
    ["studio-memory", "/studio/workspaces/conversation-memory%3Amemory"],
    [
      "studio-administration-invitations-form",
      "/studio/workspaces/admin%3Aadministration",
    ],
    ["studio-system", "/studio/entities/style-guide/style-guide"],
    ["studio-system-prompt-collection", "/studio/entities/prompt"],
    ["studio-system-agent", "/studio/entities/agent/agent"],
  ])("opens %s at %s", (surface, route) => {
    expect(planSurface(surface, undefined).route).toBe(route);
  });

  it("opens the local tab or session each surface pins", () => {
    expect(
      planSurface("studio-administration-invitations-form", undefined)
        .workspaceQuery,
    ).toBe("&tab=invitations");
    expect(
      planSurface("studio-administration-audit", undefined).workspaceQuery,
    ).toBe("&tab=audit");
    expect(planSurface("studio-chat", undefined).workspaceQuery).toBe(
      "&session=responsive",
    );
    expect(planSurface("studio-chat", "busy").workspaceQuery).toBe(
      "&session=responsive",
    );
    expect(planSurface("studio-chat", "empty").workspaceQuery).toBe("");
    expect(planSurface("studio-library", undefined).workspaceQuery).toBe("");
    // An open Inbox item beside the queue, and a keyboard-focused control on
    // the board: the states the open-row marker and focus rings show in.
    expect(planSurface("studio-inbox-open", undefined)).toMatchObject({
      route: "/studio/workspaces/unified-inbox%3Ainbox",
      workspaceQuery: "&selected=email%3Afield-notes",
    });
    expect(planSurface("studio-board-focus", undefined)).toMatchObject({
      route: "/studio/workspaces/action-board%3Aboard",
      workspaceQuery: "",
    });
    // The board with a card open, so the open row's marker is captured.
    expect(planSurface("studio-board-open", undefined)).toMatchObject({
      route: "/studio/workspaces/action-board%3Aboard",
      workspaceQuery: "&card=partner-update",
    });
  });

  it("opens Memory on a brain that keeps decisions and insights, and no other surface", () => {
    expect(planSurface("studio-memory", undefined)).toMatchObject({
      route: "/studio/workspaces/conversation-memory%3Amemory",
      workspaceQuery: "",
      remembering: true,
    });
    // With an entry open, so what it replaced is captured.
    expect(planSurface("studio-memory-open", undefined)).toMatchObject({
      workspaceQuery: "&selected=visual-product-decision-42-1",
      remembering: true,
    });
    // After a search, so what holds is captured ahead of what no longer does.
    expect(planSurface("studio-memory-search", undefined)).toMatchObject({
      workspaceQuery: "&q=company+field",
      remembering: true,
    });
    expect(planSurface("studio-board", undefined).remembering).toBe(false);
  });

  it("names the reviewed System type, single document or collection", () => {
    expect(planSurface("studio-system", undefined)).toMatchObject({
      reviewingSystem: true,
      systemCollection: false,
      systemType: "style-guide",
      isStudioEditor: true,
    });
    expect(
      planSurface("studio-system-agent-collection", undefined),
    ).toMatchObject({
      reviewingSystem: true,
      systemCollection: true,
      systemType: "agent",
      isStudioEditor: false,
    });
    expect(planSurface("studio-library", undefined)).toMatchObject({
      reviewingSystem: false,
      systemCollection: false,
      isStudioEditor: false,
    });
  });

  it("offers Refine on the fixture collection only on the refine surfaces", () => {
    expect(
      consoleSurfaces().filter(
        (surface) => planSurface(surface, undefined).refining,
      ),
    ).toEqual(["studio-refine", "studio-refine-confirm"]);
  });

  it("marks only the states of one open entry as secondary", () => {
    expect(
      consoleSurfaces().filter(
        (surface) => planSurface(surface, undefined).isStudioSecondary,
      ),
    ).toEqual([
      "studio-delete",
      "studio-conflict",
      "studio-invalid",
      "studio-upload",
      "studio-other-brains",
    ]);
  });
});

describe("isStudioAppShellSurface", () => {
  it("holds the editors, System documents, and secondary states as app shells", () => {
    expect(
      consoleSurfaces().filter((surface) => isStudioAppShellSurface(surface)),
    ).toEqual([
      "studio-series-open",
      "studio-editor",
      "studio-ask",
      "studio-palette",
      "studio-system",
      ...[...systemFixtures.keys()]
        .filter((key) => key !== "style-guide")
        .map((key) => `studio-system-${key}`),
      "studio-delete",
      "studio-conflict",
      "studio-invalid",
      "studio-upload",
      "studio-other-brains",
    ]);
  });
});

describe("viewportCapturesSurface", () => {
  it("captures workspaces, not the library or editor, beside the section nav at 1024", () => {
    const narrowDesktop = { width: 1024, height: 900 };
    expect(viewportCapturesSurface("studio-board", narrowDesktop)).toBe(true);
    expect(
      viewportCapturesSurface(
        "studio-administration-invitations",
        narrowDesktop,
      ),
    ).toBe(true);
    expect(viewportCapturesSurface("studio-editor", narrowDesktop)).toBe(false);
    expect(viewportCapturesSurface("dashboard", narrowDesktop)).toBe(false);
  });

  it("skips the secondary editor states at tablet width", () => {
    expect(viewportCapturesSurface("studio-delete", { width: 768 })).toBe(
      false,
    );
    expect(viewportCapturesSurface("studio-delete", { width: 390 })).toBe(true);
  });
});
