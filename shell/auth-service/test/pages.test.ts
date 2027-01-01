import { describe, expect, it } from "bun:test";
import {
  inlineScriptValue,
  renderAuthorizePage,
  renderBrainSignInFailurePage,
  renderInactiveSetupPage,
  renderLoginPage,
  renderPreviewAdminsOnlyPage,
  renderSetupPage,
  renderSetupSessionConflictPage,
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

    expect(scriptOpenings(baseline)).toBe(2);
    expect(scriptOpenings(html)).toBe(2);
    expect(scriptClosings(html)).toBe(2);
    expect(html).not.toContain("</script><script>");
    expect(html).not.toContain("<!--");
  });

  it("keeps the setup page to its own script element", () => {
    const html = renderSetupPage(MARKUP, "nonce", MARKUP);

    expect(scriptOpenings(html)).toBe(2);
    expect(scriptClosings(html)).toBe(2);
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

describe("auth page identity", () => {
  const pages: Record<string, string> = {
    login: renderLoginPage("/", "nonce"),
    setup: renderSetupPage("token", "nonce"),
    inactive: renderInactiveSetupPage("nonce"),
    conflict: renderSetupSessionConflictPage("/setup?x=1", "nonce"),
    admins: renderPreviewAdminsOnlyPage("nonce", "https://brain.example.com"),
    failure: renderBrainSignInFailurePage(
      { message: "No", mode: "sign-in", returnTo: "/" },
      "nonce",
    ),
    authorize: renderAuthorizePage(
      {
        clientId: "client",
        clientName: "Claude Desktop",
        redirectUri: "https://client.example/cb",
        codeChallenge: "challenge",
      },
      "approval",
      "nonce",
    ),
  };

  it.each(Object.entries(pages))(
    "draws the %s page as Studio is drawn",
    (_name, html) => {
      expect(html).toContain('"Bricolage Grotesque"');
      expect(html).toContain("--palette-rizom-chalk");
      expect(html).toContain('aria-label="Rizom"');
      expect(html).toContain("data-climate-follow-system");
      expect(html.match(/<main/g)).toHaveLength(1);
      expect(html.match(/<h1/g)).toHaveLength(1);
    },
  );

  it.each(Object.entries(pages))(
    "asks no other site for anything on the %s page",
    (_name, html) => {
      expect(html).not.toContain("fonts.googleapis.com");
      expect(html).not.toContain("fonts.gstatic.com");
      expect(html).not.toContain("Fraunces");
      expect(html).not.toMatch(/\sstyle="/);
    },
  );

  it("names who meets the brain in the drawing, as text", () => {
    const html = renderAuthorizePage(
      {
        clientId: "client",
        clientName: "<b>Client</b>",
        redirectUri: "https://client.example/cb",
        codeChallenge: "challenge",
      },
      "approval",
      "nonce",
    );

    expect(html).not.toContain("<b>Client</b>");
    expect(html).toContain("&lt;b&gt;Client&lt;/b&gt;");
  });
});
