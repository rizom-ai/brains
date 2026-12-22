import { describe, expect, test } from "bun:test";
import site from "../src";
import { rizomRuntimeStaticAssets } from "../src/rizom/runtime/plugin";

describe("@rizom/site-rizom-ai", () => {
  test("exports a Rizom site definition for the AI site", () => {
    expect(site.layouts["default"]).toBeDefined();
    expect(site.routes.map((route) => route.id)).toEqual([
      "foundation",
      "method",
      "hubs",
      "activities",
      "digital-autonomy",
      "public-ask",
      "writing",
      "common-sense",
      "support",
      "subscribe-thanks",
      "subscribe-error",
    ]);
    expect(site.routes[0]?.path).toBe("/");
    // Every page is authored schema-first, so content travels via `sections`.
    const sections = Array.isArray(site.sections)
      ? site.sections
      : site.sections
        ? [site.sections]
        : [];
    expect(sections.map((group) => group.namespace)).toEqual([
      "chrome",
      "living-memory",
      "brain",
      "work",
      "method",
      "hubs",
      "activities",
      "lab",
      "foundation",
      "reading",
      "support",
    ]);
  });

  test("the homepage is the Foundation's home, under the id its words are kept by", () => {
    const home = site.routes.find((route) => route.path === "/");
    expect(home?.id).toBe("foundation");
    expect(site.routes.some((route) => route.id === "brain")).toBe(false);
    expect(site.routes.some((route) => route.path === "/foundation")).toBe(
      false,
    );
    expect(home?.sections?.map((s) => s.template)).toEqual([
      "foundation:opening",
      "foundation:hero",
      "foundation:brain",
      "rizom:foundation-writing",
      "foundation:mission",
      "foundation:events",
      "foundation:why",
      "foundation:support",
      "foundation:board",
    ]);
  });

  test("only maps authored section ids to their own page, never a generated detail page", () => {
    const sections = site.entityDisplay["site-content"];
    expect(sections).toMatchObject({ pages: false, citable: true });
    const pages = Object.entries(sections?.citationPages ?? {});
    expect(pages).toHaveLength(7);
    for (const [key, page] of pages) {
      const [routeId, sectionId] = key.split(":");
      const route = site.routes.find((route) => route.id === routeId);
      expect(
        route?.sections?.some(
          (section) => section.id === sectionId && !!section.content,
        ),
      ).toBe(true);
      expect(page.path.split("#")[0]).toBe(route?.path);
    }
  });

  test("points retired guest links at the published audit, team and setup pages", () => {
    expect(site.guestLinkReplacements).toEqual({
      "https://rizom.ai/workshop": `https://rizom.ai${site.entityDisplay["site-content"]?.citationPages?.["method:audit"]?.path}`,
      "https://rizom.work/teams": "https://rizom.work/#teams",
      "https://rizom.ai/#quickstart":
        "https://docs.rizom.ai/docs/getting-started#prerequisites",
    });
  });

  test("has no Work page", () => {
    expect(site.routes.some((route) => route.id === "work")).toBe(false);
  });

  test("writing is one archive over the essays and presentations; the network page is gone", () => {
    const byId = (id: string): (typeof site.routes)[number] | undefined =>
      site.routes.find((route) => route.id === id);

    expect(byId("writing")?.sections).toEqual([
      { id: "archive", template: "rizom:writing", dataQuery: {} },
    ]);
    expect(byId("network")).toBeUndefined();
  });

  test("labels entity-backed lists via entityDisplay", () => {
    expect(site.entityDisplay["post"]?.label).toBe("Essay");
    expect(site.entityDisplay["deck"]?.label).toBe("Talk");
    expect(site.entityDisplay["agent"]?.label).toBe("Agent");
  });

  test("ships boot.js exactly once, no theme-profile canvas", () => {
    const head = site.headScripts?.join("\n") ?? "";
    // boot.js drives the reveal/growth animations and must load — once.
    // A second copy double-binds #themeToggle and the theme toggle becomes
    // a per-click no-op (each click flips dark→light→dark).
    expect(head).toContain("/boot.js");
    expect(head.split("/boot.js").length - 1).toBe(1);
    // The rev-5 design draws its own motifs (mycelium rail, growth diagram);
    // no background canvas or profile attribute may ship in the head.
    expect(head).not.toContain("data-theme-profile");
    expect(head).not.toContain("canvas");
  });

  test("tells the Ask room on /ask: the box beside the live network, then what was asked before", () => {
    const ask = site.routes.find((route) => route.path === "/ask");
    expect(
      ask?.sections?.map((section) => [section.id, section.template]),
    ).toEqual([
      ["ask", "rizom:ask-room"],
      ["asked", "rizom:asked"],
    ]);
    expect(ask?.layout).toBe("default");
    expect(ask?.sections?.every((section) => section.dataQuery)).toBe(true);
  });
});

describe("the site's icon", () => {
  test("is the shared open joint on a carbon tile, at the existing favicon URL", () => {
    const icon = rizomRuntimeStaticAssets["/favicon.svg"];
    expect(icon).toStartWith("<svg");
    expect(icon).toContain('fill="#20231f"');
    expect(icon).toContain('stroke="#ef4627"');
    expect(icon).toContain('stroke="#daed73"');
  });
});

describe("what a visitor's answer may cite", () => {
  test("opts the site's own pieces in", () => {
    for (const type of ["post", "deck", "agent"]) {
      expect(site.entityDisplay[type]?.citable).toBe(true);
    }
  });
});

describe("the newsletter signup's pages", () => {
  const byId = (id: string): (typeof site.routes)[number] | undefined =>
    site.routes.find((route) => route.id === id);

  test("a signup without the form's script lands on a page saying how it went", () => {
    for (const [id, path] of [
      ["subscribe-thanks", "/subscribe/thanks"],
      ["subscribe-error", "/subscribe/error"],
    ] as const) {
      const route = byId(id);
      expect(route?.path).toBe(path);
      expect(route?.navigation).toEqual({ show: false });
      expect(route?.sections?.map((section) => section.template)).toEqual([
        "reading:head",
        "reading:close",
      ]);
    }
  });

  test("they speak of the monthly newsletter, not of essays", () => {
    const words = JSON.stringify([
      byId("subscribe-thanks"),
      byId("subscribe-error"),
    ]);
    expect(words).toContain("once a month");
    expect(words).toContain("the newsletter");
    expect(words).not.toMatch(/essay/i);
  });

  test("serves the signup's stylesheet", () => {
    expect(rizomRuntimeStaticAssets["/styles/signup.css"]).toContain(".signup");
  });
});
