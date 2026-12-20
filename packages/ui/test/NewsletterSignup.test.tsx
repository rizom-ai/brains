import { describe, expect, it } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";
import {
  NEWSLETTER_EMAIL_FIELD_ID,
  NewsletterSignup,
} from "../src/NewsletterSignup";

describe("NewsletterSignup", () => {
  const markup = renderToStaticMarkup(
    <NewsletterSignup variant="inline" title="Newsletter" />,
  );

  it("shows one success message regardless of previous membership", () => {
    expect(markup).toContain("Check your email to confirm your subscription.");
    expect(markup).not.toContain("already_subscribed");
    expect(markup).not.toContain("already subscribed");
  });

  // The footer form's label was 10px accent at 60% opacity: under 4.5:1 in
  // every theme. It takes the muted text at the label size, unfaded.
  it("sets the inline label in the muted text at the label size", () => {
    const label = /<span class="([^"]*)">Newsletter<\/span>/.exec(markup)?.[1];

    expect(label).toBeDefined();
    expect(label).toContain("text-theme-muted");
    expect(label).toContain("text-label-sm");
    expect(label).not.toContain("text-[10px]");
    expect(label).not.toMatch(/\bopacity-/);
  });

  // The pale inverse ink read at 3.36:1 on a light accent such as rizom.ai's
  // brass; each theme names the ink that reads on its accent.
  it("sets the button's words in the ink each theme names for its accent", () => {
    const button = /<button[^>]*class="([^"]*)"/.exec(markup)?.[1];

    expect(button).toContain("bg-brand text-on-accent");
    expect(button).not.toContain("text-theme-inverse");
  });

  // A site that names the form in its own words ties its label to the field.
  it("gives the footer form's email field the id a site's label points at", () => {
    expect(NEWSLETTER_EMAIL_FIELD_ID).toBe("newsletter-email");
    expect(markup).toMatch(/<input id="newsletter-email" type="email"/);
  });
});
