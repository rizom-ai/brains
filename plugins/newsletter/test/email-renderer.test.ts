import { describe, expect, it } from "bun:test";
import { renderNewsletterEmail } from "../src/provider/email-renderer";

describe("renderNewsletterEmail", () => {
  it("renders one safe HTML document and plain-text fallback", () => {
    const result = renderNewsletterEmail({
      subject: "Weekly <Update>",
      content:
        "# Hello\n\nRead the **latest** [post](https://example.com).\n\n<script>alert('no')</script>",
      previewText: "This week's update",
    });

    expect(result.html).toContain("<!doctype html>");
    expect(result.html).toContain("<title>Weekly &lt;Update&gt;</title>");
    expect(result.html).toContain("<h1>Hello</h1>");
    expect(result.html).toContain("<strong>latest</strong>");
    expect(result.html).not.toContain("<script>alert");
    expect(result.html).toContain("This week&#39;s update");
    expect(result.text).toBe(
      "Hello\n\nRead the latest post (https://example.com).",
    );
  });
});

describe("the unsubscribe link", () => {
  it("closes the email with a link to unsubscribe, in HTML and plain text", () => {
    const result = renderNewsletterEmail({
      subject: "Monthly",
      content: "Hello",
      unsubscribeUrl: "{{{RESEND_UNSUBSCRIBE_URL}}}",
    });

    expect(result.html).toMatch(
      /<footer class="footer">[^]*<a href="\{\{\{RESEND_UNSUBSCRIBE_URL\}\}\}">Unsubscribe<\/a>[^]*<\/footer>/,
    );
    expect(result.html.indexOf("Hello")).toBeLessThan(
      result.html.indexOf('class="footer"'),
    );
    expect(result.text.trimEnd()).toEndWith(
      "Unsubscribe: {{{RESEND_UNSUBSCRIBE_URL}}}",
    );
  });

  it("is left out when the provider adds its own", () => {
    const result = renderNewsletterEmail({
      subject: "Monthly",
      content: "Hello",
    });

    expect(result.html).not.toContain("Unsubscribe");
    expect(result.text).not.toContain("Unsubscribe");
  });
});
