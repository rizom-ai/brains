/** @jsxImportSource react */
import { beforeEach, describe, expect, test } from "bun:test";
import { Window, type HTMLElement } from "happy-dom";
import { createElement, type ComponentType } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { z, type SiteSectionGroup } from "@rizom/site";
import site from "../src";
import { activitiesSections, labSections } from "../src/activities/sections";
import {
  ActivitiesWriting,
  activitiesWritingSchema,
} from "../src/activities/writing";
import { supportSections } from "../src/foundation/support";

const component = z.custom<ComponentType<Record<string, unknown>>>(
  (value) => typeof value === "function",
);
const groups: Record<string, SiteSectionGroup> = {
  activities: activitiesSections,
  lab: labSections,
  support: supportSections,
};
const reference = (
  slug: string,
  publishedAt: string,
): Record<string, unknown> => ({
  id: slug,
  title: `Title ${slug}`,
  summary: `Summary ${slug}`,
  author: "Yeehaa",
  url: `https://yeehaa.io/essays/${slug}`,
  publishedAt,
  kicker: "New Institutions",
});
const writing = (references: unknown[] = []): string =>
  renderToStaticMarkup(
    <ActivitiesWriting {...activitiesWritingSchema.parse({ references })} />,
  );
const render = (path: string): string => {
  const route = site.routes.find((candidate) => candidate.path === path);
  if (!route?.sections) throw new Error(`Missing ${path}`);
  return route.sections
    .map((section) => {
      if (section.template === "rizom:activities-writing") return writing();
      const [namespace = "", name = ""] = section.template.split(":");
      const definition = groups[namespace]?.sections[name];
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
};

let window: Window;
const element = (selector: string): HTMLElement => {
  const found = window.document.querySelector(selector);
  if (!(found instanceof window.HTMLElement))
    throw new Error(`Missing ${selector}`);
  return found;
};
const all = (selector: string): string[] =>
  [...window.document.querySelectorAll(selector)].map(
    (node) => node.textContent,
  );
const open = (path: string): void => {
  window = new Window({ url: `https://rizom.test${path}` });
  window.document.body.innerHTML = render(path);
};

describe("the activities page", () => {
  beforeEach(() => open("/activities"));

  test("opens with the way to its labs, its events and its writing", () => {
    expect(element("h1").textContent).toBe("Activities");
    const targets = [...window.document.querySelectorAll(".act-index a")].map(
      (link) => link.getAttribute("href"),
    );
    expect(targets).toEqual(["#labs", "#events", "#writing"]);
    for (const target of targets) element(target ?? "");
  });

  test("lists the lab, and leads to its page and its form", () => {
    expect(all("#labs h3")).toEqual(["Digital Autonomy →"]);
    expect(element("#labs h3 a").getAttribute("href")).toBe(
      "/labs/digital-autonomy",
    );
    expect(element("#labs a.sup-button").getAttribute("href")).toBe(
      "/labs/digital-autonomy#challenge",
    );
  });

  test("sets upcoming events above previous ones, and names only planned ones", () => {
    expect(all("#events .act-label")).toEqual(["Upcoming", "Previous"]);
    expect(all("#events .act-when")).toEqual([
      "Early February 2027",
      "From April 2027",
      "11 February 2026",
      "22 January 2026",
      "28 October 2025",
    ]);
    expect(element("#events").textContent).not.toContain("Date to come");
    expect(element("#events .act-group--past h3 a").getAttribute("href")).toBe(
      "https://luma.com/ja4kpqnn",
    );
  });

  test("a part with nothing previous shows no empty list", () => {
    expect(all("#labs .act-label")).toEqual(["Upcoming"]);
  });

  test("the copy is in American spelling", () => {
    expect(
      render("/activities") + render("/labs/digital-autonomy"),
    ).not.toMatch(/organis(?!m)|programme|licence|centre\b/i);
  });

  test("shows the three newest pieces and the way to the archive", () => {
    const html = writing([
      reference("a", "2026-05-17"),
      reference("b", "2026-11-10"),
      reference("c", "2026-10-05"),
      reference("d", "2026-10-09"),
    ]);
    expect([...html.matchAll(/>Title (\w)/g)].map((m) => m[1])).toEqual([
      "b",
      "d",
      "c",
    ]);
    expect(html).toContain("10 November 2026");
    expect(html).toContain('href="/writing">All writing →</a>');
    expect(writing()).not.toContain('<ul class="act-list">');
  });
});

describe("the Digital Autonomy lab", () => {
  beforeEach(() => open("/labs/digital-autonomy"));

  test("leads with the kick-off and tells the way to the lab in four steps", () => {
    expect(element("h1").textContent).toBe("Digital Autonomy");
    expect(element(".lab-date").textContent).toBe("Early February 2027");
    expect(all(".sup-goal .lab-when")).toEqual([
      "Early February 2027",
      "April to August 2027",
      "End of June 2027",
      "From October 2027",
    ]);
    expect(window.document.body.textContent).not.toContain("Microlab");
  });

  test("the form stays closed until its script runs, and links the contact form", () => {
    expect(all("#challenge label")).toEqual([
      "Organization",
      "Your name",
      "Email address",
      "The challenge",
    ]);
    expect(element("#challenge-form").hidden).toBe(true);
    expect(render("/labs/digital-autonomy")).toContain(
      '<noscript><a class="sup-button" href="/contact?topic=',
    );
  });

  test("sends a contact request, the lab and the organization at the head of the message", async () => {
    const requests: URLSearchParams[] = [];
    new Function(
      "document",
      "matchMedia",
      "addEventListener",
      "innerHeight",
      "fetch",
      "FormData",
      "DOMParser",
      z.string().parse(site.staticAssets?.["/method.js"]),
    )(
      window.document,
      window.matchMedia.bind(window),
      window.addEventListener.bind(window),
      900,
      async (_url: string, init: RequestInit) => {
        if (!(init.body instanceof URLSearchParams))
          return new Response(
            '<form action="/contact"><input name="token" value="test-token"></form>',
          );
        requests.push(init.body);
        return {
          ok: true,
          status: 200,
          redirected: true,
          url: "https://rizom.test/contact/thanks?sent=1",
        };
      },
      window.FormData,
      window.DOMParser,
    );
    expect(element("#challenge-form").hidden).toBe(false);
    for (const [id, value] of Object.entries({
      organization: "Example Cooperative",
      name: "Example",
      email: "test@example.invalid",
      message: "We cannot move our member records.",
    }))
      Object.assign(element(`#challenge-${id}`), { value });
    element("#challenge-form").dispatchEvent(
      new window.Event("submit", { cancelable: true }),
    );
    await window.happyDOM.waitUntilComplete();
    expect(Object.fromEntries(requests[0] ?? [])).toEqual({
      name: "Example",
      email: "test@example.invalid",
      message:
        "Digital Autonomy lab: a challenge\nOrganization: Example Cooperative\n\nWe cannot move our member records.",
      token: "test-token",
      website: "",
    });
    expect(element("#challenge-form").hidden).toBe(true);
    expect(element(".form__notice").hidden).toBe(false);
  });
});

describe("addresses that moved", () => {
  test("send a visitor on, and no page still answers there", () => {
    const paths = site.routes.map((route) => route.path);
    for (const [from, to] of [
      ["/events", "/activities#events"],
      ["/challenge", "/labs/digital-autonomy#challenge"],
      ["/foundation", "/"],
    ]) {
      const page = site.staticAssets?.[`${from}/index.html`] ?? "";
      expect(page).toContain(`content="0; url=${to}"`);
      expect(page).toContain(
        `<link rel="canonical" href="https://rizom.ai${to?.replace(/#.*/, "")}">`,
      );
      expect(paths).not.toContain(from ?? "");
    }
  });
});
