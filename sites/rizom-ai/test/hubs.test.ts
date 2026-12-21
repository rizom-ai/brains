import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { Window, type HTMLElement } from "happy-dom";
import { createElement, type ComponentType } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { z } from "@rizom/site";
import site from "../src";
import { homeCopy } from "../src/foundation/home-copy";
import { hubsSections } from "../src/hubs/sections";

const component = z.custom<ComponentType<Record<string, unknown>>>(
  (value) => typeof value === "function",
);
const render = (path: string): string => {
  const route = site.routes.find((candidate) => candidate.path === path);
  if (!route?.sections) throw new Error(`Missing ${path}`);
  return route.sections
    .map((section) => {
      const [namespace, name = ""] = section.template.split(":");
      const definition = hubsSections.sections[name];
      if (namespace !== "hubs" || !definition)
        throw new Error(`Missing ${section.template}`);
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
const pages = { "/hubs": render("/hubs"), "/challenge": render("/challenge") };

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
const click = (selector: string): void => element(selector).click();
const requests: URLSearchParams[] = [];

function open(path: keyof typeof pages): void {
  window = new Window({ url: `https://rizom.test${path}` });
  window.document.body.innerHTML = pages[path];
}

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

function complete(answers: string[]): void {
  for (const [i, value] of answers.entries()) {
    click(`input[name=q${i + 1}][value=${value}]`);
    if (i % 2)
      element("#test").dispatchEvent(
        new window.Event("submit", { cancelable: true }),
      );
  }
}

beforeEach(() => {
  requests.length = 0;
  open("/hubs");
});
afterEach(() => {
  window.close();
});

describe("the hubs page", () => {
  test("tells its five chapters in order, without JavaScript", () => {
    expect(element("h1").textContent).toBe("How hubs remember");
    expect(all(".caption")).toEqual([
      "For hubs and networks",
      "01 / What a hub holds",
      "02 / Two-minute check",
      "03 / A Knowledge Audit for your hub",
      "04 / A lab at your hub",
      "05 / Living memory",
    ]);
    expect(all("h2")).toEqual([
      "Between the members",
      "Hub memory",
      "From one seat to a shared map.",
      "One challenge, and the people around the hub.",
      "Keeping the map current",
    ]);
    expect(all(".lens strong")).toEqual([
      "Through the desk",
      "When the desk is empty",
      "Member to member",
    ]);
    expect(element(".sources a").getAttribute("href")).toBe("/method#science");
    expect(element(".sources a").textContent).toBe("How the method works →");
    expect(all(".stages h3")).toEqual([
      "Who the introductions run through",
      "Which expertise goes unused",
      "Where members and staff see it differently",
    ]);
    expect(element("#check").hidden).toBe(true);
    expect(element("#handoff").hidden).toBe(true);
    expect(pages["/hubs"]).not.toMatch(/rizom[. ]work/i);
    expect(pages["/hubs"]).not.toMatch(/\b(your team|new colleague)\b/);
  });

  test("the hub is drawn as a floor of members around a staff desk, in four views", () => {
    const views = [...window.document.querySelectorAll("#figure [data-view]")];
    expect(views.map((view) => view.getAttribute("data-view"))).toEqual([
      "A hub: members around a staff desk.",
      "Every introduction runs through the staff.",
      "When that person is away, the question waits.",
      "After one introduction, two members ask each other directly.",
    ]);
    // One view more than the chapter's stops: a stop shows the view after it.
    expect(views).toHaveLength(all(".study .lens").length + 1);
    expect(element("#figure").getAttribute("aria-label")).toBe(
      "Illustrative hub map",
    );
    // Eight members around one person, each a brand pictogram in two inks.
    expect(
      window.document.querySelectorAll(
        "#figure .map > g:not([data-view]) .glyph",
      ),
    ).toHaveLength(9);
    expect(window.document.querySelectorAll("#figure .hub-frame")).toHaveLength(
      2,
    );
    expect(window.document.querySelectorAll("#figure .dotted")).toHaveLength(8);
    expect(
      [...(views[1]?.querySelectorAll(".annotation") ?? [])].map(
        (label) => label.textContent,
      ),
    ).toEqual(["Question", "Staff", "Answer"]);
    expect(
      window.document.querySelectorAll("#figure .glyph.away"),
    ).toHaveLength(1);
    expect(window.document.querySelectorAll("#figure .queued")).toHaveLength(3);
    expect(
      window.document.querySelectorAll('[data-route="direct"] .web .grow'),
    ).toHaveLength(6);
    // The check's small map has six plain arms and no floor behind them.
    expect(window.document.querySelector(".answer-map use")).toBeNull();
    expect(window.document.querySelectorAll(".answer-map .arm")).toHaveLength(
      6,
    );
    const styles = z.string().parse(site.staticAssets?.["/styles/method.css"]);
    expect(styles).toContain(".hub-frame");
    expect(styles).toContain("hub-queue");
  });

  test("each stop of the chapter shows the next view of the hub", () => {
    expect(element("#description").textContent).toBe(
      "A hub: members around a staff desk.",
    );
    enhance();
    for (const [i, caption] of [
      "Every introduction runs through the staff.",
      "When that person is away, the question waits.",
      "After one introduction, two members ask each other directly.",
    ].entries()) {
      click(`.lens:nth-child(${i + 1})`);
      expect(element("#number").textContent).toBe(`FIG. 0${i + 2}`);
      expect(element("#description").textContent).toBe(caption);
      expect(
        window.document
          .querySelector("#figure [data-view].active")
          ?.getAttribute("data-view"),
      ).toBe(caption);
    }
    click("#next");
    expect(element("#number").textContent).toBe("FIG. 01");
  });

  test("the check reads a hub: its six questions, a gap first, strengths recognized", () => {
    expect(all("#test legend")).toEqual([
      "01Do you know what each member is good at, beyond their line in the directory?",
      "02Could a member find the right other member without asking hub staff?",
      "03Do members act on advice from members they didn’t already know?",
      "04After you introduce two members, do you hear whether anything came of it?",
      "05If the person who makes most introductions left, would introductions continue?",
      "06Does a question from outside the hub reach the member who can answer it?",
    ]);
    enhance();
    expect(element("#check").hidden).toBe(false);
    complete(["partly", "no", "yes", "yes", "unsure", "yes"]);
    expect(element("#profile").hidden).toBe(false);
    expect(element("#check-title").textContent).toBe("Your perspective");
    expect(element("#context").textContent).toContain(
      "not a validated assessment of your hub.",
    );
    expect(all(".finding .advice")).toEqual([
      "Members may depend on staff to find each other. Pick three recent introductions. For each, ask how the member could have found the other without you.",
      "You see advice travel between members and know what came of it. Check whether a member would describe the same routes.",
      "Check who the introductions run through. Trace a recent request for help. If the same person keeps passing questions on, try a direct introduction between members.",
    ]);
    expect(all(".finding:first-child .reading span")).toEqual([
      "1. Finding expertise: Partly",
      "2. Without staff: No",
    ]);
    expect(requests).toHaveLength(0);
  });

  test("the hub exercise downloads as its own worksheet", () => {
    expect(element(".worksheet summary").textContent).toBe(
      "Hub exercise: trace one introduction",
    );
    const download = element(".worksheet a[download]");
    expect(download.getAttribute("download")).toBe(
      "rizom-trace-one-introduction.md",
    );
    expect(download.textContent).toBe("Download the exercise (.md)");
    const sheet = decodeURIComponent(download.getAttribute("href") ?? "");
    expect(sheet).toContain("# Hub exercise: trace one introduction");
    expect(sheet).toContain(
      "## Who made the introduction, and why that member?",
    );
    expect(all(".worksheet .prompts li")).toHaveLength(4);
  });

  test("an audit is asked for through the contact form, by the check or by its chapter", async () => {
    const request =
      "Please introduce me to a facilitator for a Knowledge Audit of our hub.";
    const ask = element("#method .actions a.action");
    expect(ask.textContent).toBe("Ask for a Knowledge Audit");
    expect(ask.getAttribute("href")).toBe(
      `/contact?topic=${encodeURIComponent(request)}`,
    );
    enhance();
    complete(["yes", "yes", "yes", "yes", "yes", "yes"]);
    expect(element("#invite-title").textContent).toBe(
      "How do your members see it?",
    );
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
      message: request,
      token: "test-token",
      website: "",
    });
    expect(element("#handoff .form__notice").hidden).toBe(false);
  });

  test("the lab chapter names its meetings once and leads to the challenge form", () => {
    expect(element("#lab").textContent).toContain(
      "The meetings start in April 2027, some at Microlab Eindhoven and some online, and the first lab follows from them.",
    );
    expect(pages["/hubs"].split("Microlab Eindhoven")).toHaveLength(2);
    expect(element("#lab").textContent).toContain(
      "Does your organization depend on platforms it has no say over? Bring that challenge to a meeting.",
    );
    const door = element("#lab .actions a.action");
    expect(door.textContent).toBe("Bring a challenge");
    expect(door.getAttribute("href")).toBe("/challenge");
    expect(element("#living-memory h2").textContent).toBe(
      "Keeping the map current",
    );
    expect(window.document.querySelector("#living-memory .note")).toBeNull();
  });
});

describe("the challenge form", () => {
  beforeEach(() => {
    window.close();
    open("/challenge");
  });

  test("asks an organization, a name, an address and the challenge", () => {
    expect(element(".caption").textContent).toBe("Rizom Lab");
    expect(element("h1").textContent).toBe("Bring a challenge");
    expect(all("#challenge label")).toEqual([
      "Organization",
      "Your name",
      "Email address",
      "The challenge",
    ]);
    expect(element("#challenge textarea").getAttribute("name")).toBe("message");
    expect(element("#challenge button").textContent).toBe("Send the challenge");
    expect(element(".privacy").textContent).toBe(
      "The people who run the Rizom Foundation’s Brain can read what you send. We reply by email.",
    );
    // Sending needs the script's token: without it, the page links the contact form.
    expect(element("#challenge").hidden).toBe(true);
    expect(pages["/challenge"]).toContain(
      '<noscript><a class="action" href="/contact?topic=',
    );
  });

  test("sends a contact request, the organization at the head of the message", async () => {
    enhance();
    expect(element("#challenge").hidden).toBe(false);
    expect(requests).toHaveLength(0);
    Object.assign(element("#challenge-organization"), {
      value: "Example Cooperative",
    });
    Object.assign(element("#challenge-name"), { value: "Example" });
    Object.assign(element("#challenge-email"), {
      value: "test@example.invalid",
    });
    Object.assign(element("#challenge-message"), {
      value: "We cannot move our member records.",
    });
    element("#challenge").dispatchEvent(
      new window.Event("submit", { cancelable: true }),
    );
    await window.happyDOM.waitUntilComplete();
    expect(requests).toHaveLength(2);
    expect(Object.fromEntries(requests[1] ?? [])).toEqual({
      name: "Example",
      email: "test@example.invalid",
      message:
        "Organization: Example Cooperative\n\nWe cannot move our member records.",
      token: "test-token",
      website: "",
    });
    expect(element("#challenge").hidden).toBe(true);
    expect(element(".form__notice").hidden).toBe(false);
  });
});

describe("the ways to the hubs page", () => {
  test("the homepage's case opens a door to it, after Common Sense", () => {
    expect(
      z
        .object({
          doors: z.array(z.object({ label: z.string(), href: z.string() })),
        })
        .parse(homeCopy["hero"]).doors,
    ).toEqual([
      { label: "Read Common Sense →", href: "/common-sense" },
      { label: "For hubs and networks →", href: "/hubs" },
      { label: "Become a founding supporter", href: "#support" },
    ]);
  });
});
