/** @jsxImportSource react */
import { describe, expect, test } from "bun:test";
import { renderToStaticMarkup as render } from "react-dom/server";
import site from "../src";
import { privacyContent, privacySection } from "../src/privacy";
import { PricingWaitlist, waitlistContent } from "../src/pricing";
import type { SiteLayoutProps } from "@rizom/site";

const Privacy = privacySection.component;

describe("the privacy page", () => {
  test("is at /privacy, its words kept in the brain", () => {
    const route = site.routes.find((r) => r.id === "privacy");
    expect(route).toMatchObject({
      path: "/privacy",
      title: "Privacy — Paperstage",
      navigation: { show: false },
      sections: [
        {
          id: "privacy",
          template: "paperstage-site:privacy",
          content: privacyContent,
        },
      ],
    });
  });

  test("says who runs Paperstage, what it keeps and who else handles it", () => {
    const html = render(<Privacy {...privacyContent} />);
    expect(html).toContain("<h1>Privacy at Paperstage</h1>");
    expect(html).toContain("Yeehaa Holding B.V., Noordvest 30 B");
    expect(html).toContain(
      '<a href="mailto:hello@paperstage.tech">hello@paperstage.tech</a>',
    );
    for (const heading of [
      "What we keep, and why",
      "Who else handles it",
      "Your rights",
    ])
      expect(html).toContain(`<h2>${heading}</h2>`);
    expect(html).toContain("A talk nobody claims is deleted after 30 days.");
    expect(html).toContain("Fonts are served by paperstage.tech itself.");
  });

  test("is linked in the small print under the footer's newsletter signup", () => {
    const Layout = site.layouts["default"];
    if (!Layout) throw new Error("no default layout");
    const slots: SiteLayoutProps["slots"] = {
      getSlot: (name) =>
        name === "footer-top"
          ? [{ pluginId: "newsletter", render: () => <form>Sign up</form> }]
          : [],
      hasSlot: (name) => name === "footer-top",
    };
    const html = render(
      <Layout
        sections={[]}
        title="About"
        description=""
        path="/about"
        siteInfo={{
          title: "Paperstage",
          description: "",
          copyright: "",
          navigation: { primary: [], secondary: [] },
        }}
        slots={slots}
      />,
    );
    const news = /paperstage-foot__news[\s\S]*?<\/div>/.exec(html)?.[0] ?? "";
    expect(news).toMatch(/<a href="\/privacy">[^<]+<\/a>/);
  });

  test("is linked in the small print under the paid waitlist", () => {
    const html = render(<PricingWaitlist {...waitlistContent} />);
    expect(html).toMatch(
      /<p class="ps-pricing__fine">[^<]*<a href="\/privacy">[^<]+<\/a>/,
    );
  });
});
