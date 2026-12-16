import { describe, expect, test } from "bun:test";
import { Window } from "happy-dom";
import { createElement as h } from "react";
import { renderToStaticMarkup as render } from "react-dom/server";
import site from "../src";
import { Contents, startingContents } from "../src/reader";

function handbook(html: string, path = "/docs"): Window {
  const window = new Window({ url: `https://docs.example${path}` });
  const { document } = window;
  document.body.innerHTML = html;
  // happy-dom doesn't implement native popovers. Exercise the list builder,
  // leaving opening, dismissal and focus restoration to the browser.
  const menu = document.getElementById("ds-contents");
  if (menu) Object.assign(menu, { showPopover: () => undefined });
  const script = site.staticAssets?.["/scripts/docs-home.js"];
  if (!script) throw new Error("Missing docs script");
  new Function("document", "window", "getComputedStyle", script)(
    document,
    window,
    window.getComputedStyle.bind(window),
  );
  document.dispatchEvent(new window.Event("DOMContentLoaded"));
  return window;
}

describe("handbook navigation", () => {
  test("filters both collections and restores a query on Back", () => {
    const window = handbook(`<main>
      <div class="ds-directory"><div class="ds-filter" hidden><input><button>Clear</button><p role="status" data-empty="Try again"></p></div></div>
      <div id="sections"><article><ol><li><a href="/docs/drive">The Drive and Obsidian</a></li></ol></article></div>
      <div class="guide-home"><a class="guide-card" href="/guides/obsidian">Writing in Obsidian</a></div>
    </main>`);
    const { document } = window;
    const input = document.querySelector("input");
    if (!input) throw new Error("Missing filter");
    input.value = "  obsidian DRIVE  ";
    window.dispatchEvent(new window.Event("pageshow"));
    expect(document.querySelector("article[hidden]")).toBeNull();
    expect(document.querySelector(".guide-home[hidden]")).not.toBeNull();
    input.value = "absent";
    input.dispatchEvent(new window.Event("input"));
    expect(document.querySelector("[role=status]")?.textContent).toBe(
      "Try again",
    );
    document.querySelector("button")?.click();
    expect(
      document.querySelectorAll(
        "article[hidden], .guide-home[hidden], li[hidden], a[hidden]",
      ),
    ).toHaveLength(0);
    expect(document.activeElement).toBe(input);
  });

  test("ranks a procedure before a reset command and links headings and guide stages", () => {
    const window = handbook(`<main>
      <div class="ds-directory"><div class="ds-filter" hidden><input><button>Clear</button><p role="status" data-empty="Try again"></p></div></div>
      <div id="sections"><article><ol>
        <li data-sections='[["brain auth reset-passkeys", ""]]'><a href="/docs/cli-reference">CLI</a></li>
        <li data-sections='[["Lost passkey or device?", "Try another device"],["Help", "First"],["Help", "Review permissions"]]'><a href="/docs/access">Access recovery</a></li>
      </ol></article></div>
      <div class="guide-home"><a class="guide-card" href="/guides/local" data-sections='[["Back up and recover", "", "local-backup"]]'>Local</a></div>
    </main>`);
    const { document } = window;
    const input = document.querySelector("input");
    if (!input) throw new Error("Missing filter");
    function search(value: string): string | null | undefined {
      if (!input) throw new Error("Missing filter");
      input.value = value;
      input.dispatchEvent(new window.Event("input"));
      return document.querySelector(".ds-results a")?.getAttribute("href");
    }
    expect(search("passkey")).toBe("/docs/access#lost-passkey-or-device");
    expect(search("permissions")).toBe("/docs/access#help-1");
    expect(search("restore BACKUP")).toBe("/guides/local#local-backup");
    expect(search("...")).toBeUndefined();
    expect(search("")).toBeUndefined();
    expect(document.querySelector(".is-filtering")).toBeNull();
  });

  test("an opening section about audiences beats incidental mentions of Public and Shared", () => {
    const window = handbook(`<main>
      <div class="ds-directory"><div class="ds-filter" hidden><input><button>Clear</button><p role="status"></p></div></div>
      <div id="sections"><article><ol>
        <li data-sections='[["Signing in and roles", ""], ["The public dashboard", ""], ["Shared setup", ""]]'><a href="/docs/studio">Studio</a></li>
        <li data-sections='[["Public, Shared or Restricted?", ""]]'><a href="/docs/visibility">Who can read this?</a></li>
      </ol></article></div>
    </main>`);
    const { document } = window;
    const input = document.querySelector("input");
    if (!input) throw new Error("Missing filter");
    for (const term of ["public", "shared", "restricted"]) {
      input.value = term;
      input.dispatchEvent(new window.Event("input"));
      expect(
        document.querySelector(".ds-results a")?.getAttribute("href"),
      ).toBe("/docs/visibility#public-shared-or-restricted");
    }
  });

  test("a repository fragment and handbook fragment land at the same heading", () => {
    const { document } = handbook(
      `<section class="docs-article__body"><h2><code>add</code> / <code>remove</code></h2></section>`,
    );
    expect(document.getElementById("add--remove")?.parentElement).toBe(
      document.getElementById("add-remove"),
    );
    expect(document.getElementById("add-remove")?.textContent).toBe(
      "add / remove",
    );
  });

  test("keeps content links and headers when repeating labels for narrow tables", () => {
    const { document } =
      handbook(`<div class="guide-prose"><table><thead><tr><th>Tool</th><th>Use</th></tr></thead>
      <tbody><tr><td>Editor</td><td><a href="/docs/studio">Write</a></td></tr></tbody></table></div>`);
    expect(document.querySelectorAll("th")).toHaveLength(2);
    expect(
      document.querySelector("td:last-child [aria-hidden=true]")?.textContent,
    ).toBe("Use");
    expect(document.querySelector("td a")?.getAttribute("href")).toBe(
      "/docs/studio",
    );
  });

  test("links to headings, not markup, and filters a long contents list", () => {
    const html = render(h(Contents, { copy: startingContents }));
    const window = handbook(`${html}<div class="docs-article__body">
      <h2>Setup</h2><h3><code>Slack</code> adapter</h3>${"<h3>Example</h3>".repeat(8)}
    </div>`);
    const { document } = window;
    const field = document.querySelector("input");
    if (!field) throw new Error("Missing filter");
    field.value = "slack";
    field.dispatchEvent(new window.Event("input"));
    const matches = document.querySelectorAll(
      "#ds-contents li:not([hidden]) a",
    );
    expect(matches).toHaveLength(1);
    expect(matches[0]?.getAttribute("href")).toBe("#slack-adapter");
    expect(matches[0]?.innerHTML).toBe("Slack adapter");
    expect(document.querySelector(".ds-contents-toggle[hidden]")).toBeNull();
  });

  test("only a handbook path can start an editable question, without focus or submission", () => {
    const desk = `<div class="da-desk" data-about="Reading"><a class="da-back" hidden></a><textarea></textarea></div>`;
    const { document } = handbook(desk, "/ask-docs?page=/guides/team");
    expect(document.querySelector("textarea")?.value).toContain(
      "Reading “team”",
    );
    expect(document.activeElement.tagName).not.toBe("TEXTAREA");
    expect(document.querySelector("a")?.getAttribute("href")).toBe(
      "/guides/team",
    );
    for (const path of [
      "//evil.example",
      "/docs/../studio",
      "/docs/foo?secret",
      "/chat",
      "/guides/team#anything",
    ]) {
      const page = handbook(desk, `/ask-docs?page=${encodeURIComponent(path)}`);
      expect(page.document.querySelector("a")?.hidden).toBe(true);
      expect(page.document.querySelector("textarea")?.value).toBe("");
    }
  });

  test("links only unlinked local handbook citations, preserving section links", async () => {
    const window = handbook(
      `<div class="da-desk"><div data-ask-box></div></div>`,
      "/ask-docs",
    );
    const box = window.document.querySelector("[data-ask-box]");
    if (!box) throw new Error("Missing question box");
    box.innerHTML = `
      <li data-ask-source="guide:team"><span>Team</span></li>
      <li data-ask-source="doc:studio"><span>Studio</span></li>
      <li data-ask-source="doc:studio"><a href="/docs/studio#home">Home</a></li>
      <li data-ask-source="doc:remote" data-ask-brain="Peer"><span>Remote</span></li>
      <li data-ask-source="doc:../oops"><span>Bad path</span></li>
      <li data-ask-source="post:essay"><span>Post</span></li>`;
    await window.happyDOM.waitUntilComplete();
    expect(
      Array.from(box.querySelectorAll("a"), (a) => a.getAttribute("href")),
    ).toEqual(["/guides/team", "/docs/studio", "/docs/studio#home"]);
  });

  test("the menu uses authored words and stays hidden without enhancement", () => {
    const html = render(
      h(Contents, { copy: { ...startingContents, title: "In this guide" } }),
    );
    expect(html).toContain('aria-label="In this guide"');
    expect(html).toMatch(/<button[^>]+hidden[^>]*><span>In this guide/);
  });
});
