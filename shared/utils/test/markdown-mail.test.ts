import { describe, expect, it } from "bun:test";
import { markdownToText, readdressMarkdown } from "../src/markdown-mail";

describe("readdressMarkdown", () => {
  const known: Record<string, string> = {
    "entry post/slow-tools": "https://brain.test/posts/slow-tools",
    "link /about": "https://brain.test/about",
    "picture entity://image/workshop": "https://brain.test/p/workshop",
  };
  const readdressed = (markdown: string): Promise<string> =>
    readdressMarkdown(markdown, async (address, kind) =>
      address.startsWith("https:") ? address : known[`${kind} ${address}`],
    );

  it.each([
    [
      "a link to an entry",
      "Read [[post/slow-tools|the *slow* piece]] first",
      String.raw`Read [the \*slow\* piece](<https://brain.test/posts/slow-tools>) first`,
    ],
    [
      "a link within the site",
      'On [the **about** page](/about "About us").',
      'On [the **about** page](<https://brain.test/about> "About us").',
    ],
    [
      "a picture",
      "![The workshop](entity://image/workshop)",
      "![The workshop](<https://brain.test/p/workshop>)",
    ],
    [
      "a picture that is a link",
      "[![The workshop](entity://image/workshop)](/about)",
      "[![The workshop](<https://brain.test/p/workshop>)](<https://brain.test/about>)",
    ],
    [
      "addresses set apart",
      "[About][a] ![The workshop][w]\n\n[a]: /about\n[w]: entity://image/workshop",
      "[About](<https://brain.test/about>) ![The workshop](<https://brain.test/p/workshop>)\n\n[a]: /about\n[w]: entity://image/workshop",
    ],
    [
      "a table",
      "| Page |\n| --- |\n| [About](/about) |",
      "| Page |\n| --- |\n| [About](<https://brain.test/about>) |",
    ],
  ])("gives %s its address", async (_what, markdown, expected) => {
    expect(await readdressed(markdown)).toBe(expected);
  });

  it.each([
    ["[[post/draft|the draft]] and [[pier]]", "the draft and pier"],
    ["See [the **old** page](/gone).", "See the **old** page."],
    ["![A letter](entity://image/letter)", "A letter"],
    ["[![A letter](entity://image/letter)](/gone)", "A letter"],
  ])("keeps the words of what has none: %s", async (markdown, expected) => {
    expect(await readdressed(markdown)).toBe(expected);
  });

  it.each([
    "# Title\n\n* one\n* [two](https://example.org/x)\n\n![x](https://example.org/x.png)",
    "`[[post/slow-tools]]` and `[a](/about)`",
    "```\n[a](/about)\n![w](entity://image/workshop)\n```",
    "<https://example.org> and https://example.org/y",
  ])("leaves the rest as written: %s", async (markdown) => {
    expect(await readdressed(markdown)).toBe(markdown);
  });
});

describe("markdownToText", () => {
  it.each([
    ["# Hello\n\nThis is **new**.", "Hello\n\nThis is new."],
    [
      "Read [the piece](https://example.org/x).",
      "Read the piece (https://example.org/x).",
    ],
    ["<https://example.org>", "https://example.org"],
    ["Write to <us@example.org>", "Write to us@example.org"],
    ["[Here][a]\n\n[a]: https://example.org", "Here (https://example.org)"],
    ["- one\n- two\n  - three", "- one\n- two\n  - three"],
    ["3. one\n4. two\n\n   more", "3. one\n4. two\n   more"],
    ["> Well said\n>\n> — Ada", "> Well said\n> \n> — Ada"],
    ["| A | B |\n| - | - |\n| 1 | 2 |", "A | B\n1 | 2"],
    ["![The workshop](https://example.org/w.png)", "The workshop"],
    ["Ada \\*stars\\*  \nnext line", "Ada *stars*\nnext line"],
  ])("shows %j", (markdown, text) => {
    expect(markdownToText(markdown)).toBe(text);
  });
});
