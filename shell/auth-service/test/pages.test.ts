import { describe, expect, it } from "bun:test";
import {
  inlineScriptValue,
  renderLoginPage,
  renderSetupPage,
  unauthorizedHtmlResponse,
} from "../src/pages";

const MARKUP = `/</script><script>alert(1)</script><!--\u2028\u2029&`;

function scriptOpenings(html: string): number {
  return html.match(/<script/gi)?.length ?? 0;
}

function scriptClosings(html: string): number {
  return html.match(/<\/script/gi)?.length ?? 0;
}

describe("inlineScriptValue", () => {
  it("round-trips the value as a JavaScript string literal", () => {
    const literal = inlineScriptValue(MARKUP);

    expect(JSON.parse(literal)).toBe(MARKUP);
  });

  it("leaves no markup or line separators in the literal", () => {
    const literal = inlineScriptValue(MARKUP);

    expect(literal).not.toMatch(/[<>&\u2028\u2029]/);
  });

  it("keeps ordinary paths readable", () => {
    expect(inlineScriptValue("/studio?x=1#y")).toBe('"/studio?x=1#y"');
  });
});

describe("auth page inline scripts", () => {
  it("keeps the login page to its own script element", () => {
    const baseline = renderLoginPage("/", "nonce");
    const html = renderLoginPage(MARKUP, "nonce");

    expect(scriptOpenings(baseline)).toBe(1);
    expect(scriptOpenings(html)).toBe(1);
    expect(scriptClosings(html)).toBe(1);
    expect(html).not.toContain("</script><script>");
    expect(html).not.toContain("<!--");
  });

  it("keeps the setup page to its own script element", () => {
    const html = renderSetupPage(MARKUP, "nonce", MARKUP);

    expect(scriptOpenings(html)).toBe(1);
    expect(scriptClosings(html)).toBe(1);
    expect(html).not.toContain("</script><script>");
  });

  it("returns to the requested path after an unauthorized page request", async () => {
    const response = unauthorizedHtmlResponse(
      new Request("https://brain.example.com/studio?x=1"),
    );

    expect(response.status).toBe(401);
    expect(response.headers.get("x-content-type-options")).toBe("nosniff");
    expect(await response.text()).toContain('location.href = "/studio?x=1";');
  });

  it("does not return to another host after an unauthorized page request", async () => {
    const response = unauthorizedHtmlResponse(
      new Request("https://brain.example.com//evil.example/path"),
    );

    const html = await response.text();
    expect(html).not.toContain("evil.example");
    expect(html).toContain('location.href = "/";');
  });
});
