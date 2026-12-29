/** @jsxImportSource react */
import { describe, expect, test } from "bun:test";
import { renderToStaticMarkup as render } from "react-dom/server";
import site from "../src";
import { barSlot } from "../src/site";
import {
  openSourceContent,
  openSourceSection,
  plansContent,
  plansSection,
  waitlistContent,
  waitlistSection,
} from "../src/pricing";

const pricing = site.routes.find((route) => route.id === "pricing");

describe("pricing", () => {
  test("is at /pricing, in the footer after About, in the brain's words", () => {
    expect(pricing).toMatchObject({
      path: "/pricing",
      navigation: { show: true, slot: "primary", label: "Pricing" },
    });
    const about = site.routes.find((route) => route.id === "about");
    expect(pricing?.navigation?.priority ?? 0).toBeGreaterThan(
      about?.navigation?.priority ?? Infinity,
    );
    expect(pricing?.sections).toEqual([
      { id: "plans", template: "paperstage-site:plans", content: plansContent },
      {
        id: "open-source",
        template: "paperstage-site:open-source",
        content: openSourceContent,
      },
      {
        id: "waitlist",
        template: "paperstage-site:waitlist",
        content: waitlistContent,
      },
    ]);
  });

  test("is linked from About", () => {
    const about = site.routes.find((route) => route.id === "about");
    expect(JSON.stringify(about?.sections?.[0]?.content)).toContain(
      "(/pricing)",
    );
  });

  test("wears the bar with no primary of its own, so its one primary is the waitlist's", () => {
    expect(barSlot("/pricing")).toBe("paperstage-bar:pricing");
  });

  test("shows Free and Paid side by side as cards, the price and the four paid things", () => {
    const Plans = plansSection.component;
    const html = render(<Plans {...plansContent} />);
    expect(html.match(/class="ps-card ps-plan/g)).toHaveLength(2);
    expect(html).toContain("Free");
    expect(html).toContain("$10");
    expect(html).toContain("$96 a year");
    for (const thing of [
      "Private paperstages",
      "Agent access",
      "Your brand",
      "25 drawings a day",
    ])
      expect(html).toContain(thing);
    expect(html).toContain("Not open yet");
    expect(html).toContain("keep working");
    // No primary in the cards: the waitlist's is the page's one.
    expect(html).not.toContain("ps-btn--primary");
  });

  test("says plainly that Paperstage is open source, with the library and Rizom linked", () => {
    const OpenSource = openSourceSection.component;
    const html = render(<OpenSource {...openSourceContent} />);
    expect(html).toContain(
      '<a href="https://github.com/yeehaa123/paperstage">',
    );
    expect(html).toContain('<a href="https://rizom.ai">');
    expect(html).toContain("Apache-2.0");
    expect(html).toContain("how it stays maintained");
  });

  test("asks for an email with Tell me when it opens as the one primary, posting nothing until the notice is shown", () => {
    const Waitlist = waitlistSection.component;
    const html = render(<Waitlist {...waitlistContent} />);
    expect(html.match(/ps-btn--primary/g)).toHaveLength(1);
    expect(html).toContain(">Tell me when it opens</button>");
    expect(html).toMatch(/<input[^>]*class="ps-field"[^>]*type="email"/);
    expect(html).toContain('id="waitlist"');
    // The button waits for the script, which shows the notice first.
    expect(html).toMatch(/<button[^>]*disabled=""/);
    expect(html).toContain("data-waitlist-notice");
    expect(html).toContain('role="status"');
    // Every answer is said inline, in the brain's words.
    for (const message of [
      waitlistContent.joined,
      waitlistContent.invalidEmail,
      waitlistContent.rateLimited,
      waitlistContent.unavailable,
    ])
      expect(html).toContain(message.replace(/'/g, "&#x27;"));
    expect(html).toContain("/paperstage/waitlist");
    // The address never goes into a URL: the form posts, and the script sends JSON.
    expect(html).toMatch(/<form[^>]*method="post"/);
  });
});
