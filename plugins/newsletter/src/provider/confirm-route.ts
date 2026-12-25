import { FormHttpError, formPage, readForm } from "@brains/forms";
import type { WebRouteDefinition } from "@brains/sdk/internal/interface-runtime";
import type { ServiceRuntime } from "@brains/sdk/internal/service-runtime";
import { escapeHtml } from "@brains/utils/string-utils";
import { CONFIRM_PATH, type NewsletterSignups } from "./signup";

const TOKEN = "t";
const MAX_BODY_BYTES = 1024;
const READ_TIMEOUT_MS = 10_000;

const HEADERS = {
  "Content-Type": "text/html; charset=utf-8",
  "Cache-Control": "no-store",
  // The token is in the page's address: no other site is told it.
  "Referrer-Policy": "no-referrer",
  "X-Content-Type-Options": "nosniff",
  "Content-Security-Policy":
    "default-src 'none'; style-src 'unsafe-inline' https:; font-src 'self' https: data:; form-action 'self'; base-uri 'none'; frame-ancestors 'none'",
};

/**
 * `/subscribe/confirm`, where the confirmation mail leads. Opening the link
 * shows one button, and only the button subscribes: mail scanners open every
 * link they deliver, and one must not confirm for a person who never asked.
 */
export function confirmRoutes(
  signups: NewsletterSignups,
  runtime: Pick<ServiceRuntime, "themeCSS">,
): WebRouteDefinition[] {
  const page = (
    status: number,
    heading: string,
    text: string,
    form = "",
  ): Response =>
    new Response(
      formPage(
        `<section style="max-width:32rem;margin:0 auto;padding:4rem 1.25rem;text-align:center"><h1 style="font-size:1.75rem;line-height:1.25;margin:0 0 1rem">${escapeHtml(heading)}</h1><p style="margin:0 0 2rem;color:var(--color-text-muted)">${escapeHtml(text)}</p>${form}</section>`,
        { themeCSS: runtime.themeCSS, title: heading, theme: "light" },
      ),
      { status, headers: HEADERS },
    );
  const button = (token: string, label: string): string =>
    `<form method="post" action="${CONFIRM_PATH}"><input type="hidden" name="${TOKEN}" value="${escapeHtml(token)}"><button type="submit" style="font:inherit;font-weight:600;padding:.75rem 1.5rem;border:0;border-radius:.5rem;cursor:pointer;background:var(--color-text);color:var(--color-bg)">${escapeHtml(label)}</button></form>`;
  const expired = (): Response =>
    page(
      410,
      "This link no longer works",
      "It was used already, or it is more than a day old. If you haven't confirmed yet, sign up again for a new one.",
    );
  return [
    {
      path: CONFIRM_PATH,
      method: "GET",
      public: true,
      handler: async (request): Promise<Response> => {
        const token = new URL(request.url).searchParams.get(TOKEN) ?? "";
        if (!(await signups.pending(token))) return expired();
        return page(
          200,
          "Confirm your subscription",
          "One click and the newsletter is on its way to you.",
          button(token, "Confirm subscription"),
        );
      },
    },
    {
      path: CONFIRM_PATH,
      method: "POST",
      public: true,
      handler: async (request): Promise<Response> => {
        try {
          const fields = await readForm(
            request,
            MAX_BODY_BYTES,
            READ_TIMEOUT_MS,
            new Set([TOKEN]),
          );
          const token = fields[TOKEN];
          if (typeof token !== "string") return expired();
          const result = await signups.confirm(token);
          if (result === "expired") return expired();
          if (result === "failed")
            return page(
              503,
              "That didn't go through",
              "The newsletter could not be reached. Your link still works: try again in a moment.",
              button(token, "Try again"),
            );
          return page(
            200,
            "You're subscribed",
            "Your address is confirmed. Every issue has a link to unsubscribe.",
          );
        } catch (error) {
          if (error instanceof FormHttpError)
            return page(error.status, "That didn't go through", error.message);
          throw error;
        }
      },
    },
  ];
}
