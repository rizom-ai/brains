import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import type { Window, HTMLElement } from "happy-dom";
import { createElement, type ComponentType } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { z } from "@rizom/site";
import site from "../src";
import { methodSections } from "../src/method/sections";
import { pageWindow } from "./page-window";

const component = z.custom<ComponentType<Record<string, unknown>>>(
  (value) => typeof value === "function",
);
const method = site.routes.find((route) => route.path === "/method");
const html = method?.sections
  ?.map((section) => {
    const name = section.template.split(":")[1] ?? "";
    const definition = methodSections.sections[name];
    if (!definition) throw new Error(`Missing ${section.template}`);
    return renderToStaticMarkup(
      createElement(
        component.parse(definition.component),
        z
          .record(z.string(), z.unknown())
          .parse(definition.schema.parse(section.content)),
      ),
    );
  })
  .join("");

let window: Window;
const element = (selector: string): HTMLElement => {
  const found = window.document.querySelector(selector);
  if (!(found instanceof window.HTMLElement))
    throw new Error(`Missing ${selector}`);
  return found;
};
const click = (selector: string): void => element(selector).click();
const requests: URLSearchParams[] = [];

function enhance(): void {
  // SVG path measurements have no layout engine in happy-dom.
  for (const path of window.document.querySelectorAll(".arm path")) {
    Object.assign(path, {
      getTotalLength: () => 100,
      getPointAtLength: () => ({ x: 5, y: 5 }),
    });
  }
  const script = z.string().parse(site.staticAssets?.["/method.js"]);
  const run = new Function(
    "document",
    "matchMedia",
    "addEventListener",
    "innerHeight",
    "fetch",
    "FormData",
    "DOMParser",
    script,
  );
  run(
    window.document,
    window.matchMedia.bind(window),
    window.addEventListener.bind(window),
    900,
    async (url: string, init: RequestInit) => {
      expect(url).toBe("https://rizom.test/contact");
      requests.push(
        init.body instanceof URLSearchParams
          ? init.body
          : new URLSearchParams(),
      );
      if (!init.body)
        return new Response(
          '<form action="/contact"><input name="token" value="test-token"></form>',
        );
      return {
        ok: true,
        redirected: true,
        url: "https://rizom.test/contact/thanks?sent=1",
      };
    },
    window.FormData,
    window.DOMParser,
  );
}

function complete(): void {
  for (const [i, value] of [
    "partly",
    "no",
    "yes",
    "yes",
    "unsure",
    "yes",
  ].entries()) {
    click(`input[name=q${i + 1}][value=${value}]`);
    if (i % 2)
      element("#test").dispatchEvent(
        new window.Event("submit", { cancelable: true }),
      );
  }
}

beforeEach(() => {
  requests.length = 0;
  window = pageWindow("/method");
  window.document.body.innerHTML = z.string().parse(html);
});
afterEach(() => {
  window.close();
});

describe("The Rizom method", () => {
  test("Ask links to each rendered section, not its storage key", () => {
    const pages = site.entityDisplay["site-content"]?.citationPages;
    expect(pages?.["method:check"]?.title).toBe("Team memory check");
    for (const [key, anchor] of Object.entries({
      research: "science",
      check: "exercise",
      audit: "method",
      memory: "living-memory",
    })) {
      expect(pages?.[`method:${key}`]?.path).toBe(`/method#${anchor}`);
      expect(element(`#${anchor}`).tagName).toBe("SECTION");
    }
  });
  test("the research, audit, and downloadable exercise stand without JavaScript", () => {
    expect(element("h1").textContent).toBe("How teams remember");
    expect(
      window.document.querySelectorAll('.sources a[href^="https://doi.org/"]'),
    ).toHaveLength(2);
    expect(element("#method").textContent).toContain("Rizom Foundation");
    expect(html).not.toMatch(/rizom[. ]work/i);
    expect(
      decodeURIComponent(
        element(".worksheet a[download]").getAttribute("href") ?? "",
      ),
    ).toContain("What did you need to know?");
    expect(element("#check").hidden).toBe(true);
    expect(element("#handoff").hidden).toBe(true);
    expect(site.staticAssets?.["/styles/method.css"]).toContain(
      "prefers-reduced-motion",
    );
  });
  test("readings prioritize a gap, recognize strengths and treat uncertainty as a question", () => {
    enhance();
    click(".lens");
    expect(element("#number").textContent).toBe("FIG. 02");
    click("#prev");
    expect(element("#number").textContent).toBe("FIG. 01");
    complete();
    expect(element("#profile").hidden).toBe(false);
    expect(element(".finding:first-child .advice").textContent).toContain(
      "which tasks depend on one person",
    );
    expect(element(".finding:nth-child(2) .advice").textContent).toContain(
      "You can explain",
    );
    expect(element(".finding:last-child .advice").textContent).toContain(
      "Check how newcomers find help",
    );
    expect(
      window.document.querySelector('.arm[data-choice="unsure"] .symbol')
        ?.textContent,
    ).toBe("?");
    click("#review");
    expect(element("#handoff").hidden).toBe(true);
    expect(element("input[name=q1]:checked").getAttribute("value")).toBe(
      "partly",
    );
    complete();
    click("#restart");
    expect(window.document.querySelector("#test :checked")).toBeNull();
    expect(element(".advice").textContent).toBe("");
    expect(requests).toHaveLength(0);
  });
  test("only an explicit introduction request uses contact, with no answers", async () => {
    enhance();
    complete();
    expect(requests).toHaveLength(0);
    expect(element("#handoff").hidden).toBe(false);
    Object.assign(element("#invite-name"), { value: "Example" });
    Object.assign(element("#invite-email"), { value: "test@example.invalid" });
    element("#introduction").dispatchEvent(
      new window.Event("submit", { cancelable: true }),
    );
    await window.happyDOM.waitUntilComplete();
    expect(requests).toHaveLength(2);
    expect(Object.fromEntries(requests[1] ?? [])).toEqual({
      name: "Example",
      email: "test@example.invalid",
      message: "Please introduce me to a facilitator for a Knowledge Audit.",
      token: "test-token",
      website: "",
    });
    expect(element(".form__notice").hidden).toBe(false);
  });
});
