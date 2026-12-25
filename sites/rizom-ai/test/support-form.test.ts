import { beforeEach, describe, expect, test } from "bun:test";
import type { Window, HTMLElement } from "happy-dom";
import { createElement, type ComponentType } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { z } from "@rizom/site";
import site from "../src";
import { supportSections } from "../src/foundation/support";
import { pageWindow } from "./page-window";

const component = z.custom<ComponentType<Record<string, unknown>>>(
  (value) => typeof value === "function",
);
const pledge = site.routes
  .find((route) => route.path === "/support")
  ?.sections?.find((section) => section.id === "pledge-form");
const definition = supportSections.sections["pledge"];
if (!pledge || !definition) throw new Error("No pledge section");
const html = renderToStaticMarkup(
  createElement(
    component.parse(definition.component),
    z
      .record(z.string(), z.unknown())
      .parse(definition.schema.parse(pledge.content)),
  ),
);

let window: Window;
let requests: URLSearchParams[];
const element = (selector: string): HTMLElement => {
  const found = window.document.querySelector(selector);
  if (!(found instanceof window.HTMLElement))
    throw new Error(`Missing ${selector}`);
  return found;
};

/** Run the page's script against a /contact that answers `status`. */
function enhance(status = 200): void {
  const script = z.string().parse(site.staticAssets?.["/method.js"]);
  new Function(
    "document",
    "matchMedia",
    "addEventListener",
    "innerHeight",
    "fetch",
    "FormData",
    "DOMParser",
    script,
  )(
    window.document,
    window.matchMedia.bind(window),
    window.addEventListener.bind(window),
    900,
    async (url: string, init: RequestInit) => {
      expect(url).toBe("https://rizom.test/contact");
      requests.push(
        init.body instanceof URLSearchParams
          ? init.body
          : new URLSearchParams(),
      );
      if (!init.body)
        return new Response(
          '<form action="/contact"><input name="token" value="test-token"></form>',
        );
      return status === 200
        ? {
            ok: true,
            status,
            redirected: true,
            url: "https://rizom.test/contact/thanks?sent=1",
          }
        : { ok: false, status, redirected: false, url };
    },
    window.FormData,
    window.DOMParser,
  );
}

async function send(values: Record<string, string>): Promise<void> {
  for (const [id, value] of Object.entries(values))
    Object.assign(element(`#pledge-${id}`), { value });
  element("#pledge-form").dispatchEvent(
    new window.Event("submit", { cancelable: true }),
  );
  await window.happyDOM.waitUntilComplete();
}

describe("the pledge form on /support", () => {
  beforeEach(() => {
    window = pageWindow("/support");
    window.document.body.innerHTML = html;
    requests = [];
  });

  test("stays closed until the script it shares with the Method page runs", () => {
    expect(site.staticAssets?.["/support.js"]).toBeUndefined();
    expect(element("#pledge-form").hidden).toBe(true);
    enhance();
    expect(element("#pledge-form").hidden).toBe(false);
    expect(requests).toHaveLength(0);
  });

  test("sends a contact request, who it is for and the organization in the message", async () => {
    enhance();
    await send({
      kind: "An organization",
      name: "Example Person",
      organization: "Example Fund",
      email: "test@example.invalid",
      message: "A first conversation.",
    });
    expect(requests).toHaveLength(2);
    expect(Object.fromEntries(requests[1] ?? [])).toEqual({
      name: "Example Person",
      email: "test@example.invalid",
      message:
        "Founding pledge\nYou are writing for: An organization\nFund or organization: Example Fund\n\nA first conversation.",
      website: "",
      token: "test-token",
    });
    expect(element("#pledge-form").hidden).toBe(true);
    expect(element(".sup-pledge__notice").hidden).toBe(false);
  });

  test("leaves out what was left empty", async () => {
    enhance();
    await send({ name: "Example", email: "test@example.invalid" });
    expect(requests[1]?.get("message")).toBe(
      "Founding pledge\nYou are writing for: A fund",
    );
  });

  test("says so when the request is not confirmed, and keeps the form open", async () => {
    enhance(503);
    await send({ name: "Example", email: "test@example.invalid" });
    expect(element(".sup-pledge__error").hidden).toBe(false);
    expect(element("#pledge-form").hidden).toBe(false);
    expect(element(".sup-pledge__notice").hidden).toBe(true);
    expect(element(".sup-pledge__error a").getAttribute("href")).toBe(
      "/contact?topic=Founding%20pledge",
    );
  });
});
