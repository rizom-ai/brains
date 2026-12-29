import { describe, expect, it } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";
import { FooterContent } from "../src/FooterContent";

describe("FooterContent", () => {
  // The labels are 11px text: a faded accent falls under 4.5:1 on paper, and
  // a light accent such as rizom.ai's brass does too, so they take the
  // accent as text.
  it("sets the column labels in the full accent text", () => {
    const markup = renderToStaticMarkup(
      <FooterContent
        primaryNav={[{ label: "About", href: "/about", priority: 1 }]}
        secondaryNav={[{ label: "Home", href: "/", priority: 1 }]}
      />,
    );

    expect(markup).toContain("text-accent-text mb-5");
    expect(markup).not.toContain("text-accent-text/");
    expect(markup).toContain("hover:text-accent-text text-sm");
  });
});
