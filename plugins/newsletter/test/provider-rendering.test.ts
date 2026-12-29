import { describe, expect, it } from "bun:test";
import { createSilentLogger } from "@brains/test-utils";
import { z } from "@brains/utils/zod";
import { ButtondownNewsletterProvider } from "../src/provider/buttondown-provider";
import type { ButtondownFetch } from "../src/provider/lib/buttondown-client";
import { ResendNewsletterProvider } from "../src/provider/resend/resend-provider";

const logger = createSilentLogger("newsletter-provider-rendering-test");
const requestBodySchema = z.record(z.string(), z.unknown());

describe("newsletter provider rendering", () => {
  it("sends the same issue through both providers, with Resend's unsubscribe link", async () => {
    const requests: Array<{ url: string; body: Record<string, unknown> }> = [];
    const fetchFn: ButtondownFetch = (url, options) => {
      requests.push({
        url: String(url),
        body: requestBodySchema.parse(JSON.parse(String(options.body))),
      });
      if (String(url).includes("buttondown")) {
        return Promise.resolve({
          ok: true,
          status: 200,
          json: () =>
            Promise.resolve({
              id: "buttondown-1",
              subject: "Weekly update",
              status: "sent",
            }),
        });
      }
      return Promise.resolve({
        ok: true,
        status: 200,
        json: () => Promise.resolve({ id: "resend-1" }),
      });
    };

    const content = "# Hello\n\nThis is the **same** newsletter.";
    await new ButtondownNewsletterProvider(
      { apiKey: "buttondown-key", doubleOptIn: true },
      logger,
      { fetch: fetchFn },
    ).publish(content, { subject: "Weekly update" });
    await new ResendNewsletterProvider(
      {
        apiKey: "resend-key",
        segmentId: "segment-1",
        from: "Rizom <newsletter@example.com>",
      },
      logger,
      { fetch: fetchFn },
    ).publish(content, { subject: "Weekly update" });

    const buttondownBody = String(requests[0]?.body["body"]);
    const buttondownHtml = buttondownBody.slice(
      buttondownBody.indexOf("<!doctype html>"),
    );
    const resendHtml = String(requests[1]?.body["html"]);
    const issue = (html: string): string =>
      html.slice(html.indexOf("<main"), html.indexOf("</main>"));
    expect(issue(buttondownHtml)).toBe(issue(resendHtml));
    expect(issue(buttondownHtml)).toContain("<strong>same</strong>");
    // Resend fills its placeholder with each reader's own unsubscribe link;
    // Buttondown adds its own footer, so its email carries none of ours.
    expect(resendHtml).toContain('<a href="{{{RESEND_UNSUBSCRIBE_URL}}}">');
    expect(String(requests[1]?.body["text"])).toContain(
      "Unsubscribe: {{{RESEND_UNSUBSCRIBE_URL}}}",
    );
    expect(buttondownHtml).not.toContain("Unsubscribe");
  });

  it("rejects Buttondown-only tags for Resend", async () => {
    const provider = new ResendNewsletterProvider(
      {
        apiKey: "resend-key",
        segmentId: "segment-1",
        from: "Rizom <newsletter@example.com>",
      },
      logger,
    );

    await expect(
      provider.createSubscriber({
        email: "reader@example.com",
        tags: ["paid"],
      }),
    ).rejects.toThrow("not supported");
  });
});
