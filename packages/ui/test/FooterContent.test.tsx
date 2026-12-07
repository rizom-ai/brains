import { describe, expect, it } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";
import { FooterContent } from "../src/FooterContent";

describe("FooterContent", () => {
  // The labels are 11px text: a faded accent falls under 4.5:1 on paper.
  it("sets the column labels in the full accent", () => {
    const markup = renderToStaticMarkup(
      <FooterContent
        primaryNav={[{ label: "About", href: "/about", priority: 1 }]}
        secondaryNav={[{ label: "Home", href: "/", priority: 1 }]}
      />,
    );

    expect(markup).toContain("text-accent mb-5");
    expect(markup).not.toContain("text-accent/");
  });
});
