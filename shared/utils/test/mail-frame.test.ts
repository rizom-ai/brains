import { describe, expect, it } from "bun:test";
import {
  mailHeaderRow,
  mailTextRows,
  renderMailFrame,
} from "../src/mail-frame";

describe("the brain's mail frame", () => {
  it("sets the rows on a white card, with the footer beneath them", () => {
    const html = renderMailFrame({
      title: "Your <report>",
      rows: ["<tr><td>one</td></tr>", "<tr><td>two</td></tr>"],
      footer: "Sent by The Fourth",
    });
    expect(html).toStartWith('<!doctype html>\n<html lang="en">\n<head>');
    expect(html).toContain("<title>Your &lt;report&gt;</title>");
    expect(html).toContain("<tr><td>one</td></tr>\n<tr><td>two</td></tr>");
    expect(html).toContain(">Sent by The Fourth</td></tr>");
    expect(html.indexOf("two")).toBeLessThan(html.indexOf("Sent by"));
    expect(html).not.toContain("<style>");
  });

  it("is written in the reader's language, and styles markdown only when asked", () => {
    const html = renderMailFrame({
      lang: "zh-TW",
      title: "品牌報告",
      rows: [],
      footer: "",
      markdown: true,
    });
    expect(html).toContain('<html lang="zh-TW">');
    expect(html).toContain("<style>");
    expect(html).toContain(".mail-markdown h2");
  });

  it("refuses a language that is not a language tag", () => {
    expect(() =>
      renderMailFrame({
        lang: 'en" onload="x',
        title: "t",
        rows: [],
        footer: "",
      }),
    ).toThrow();
  });

  it("heads a mail with the brain's name above its heading, both escaped", () => {
    const row = mailHeaderRow({
      eyebrow: "Sam & Becca",
      heading: "A <new> result",
    });
    expect(row).toContain(">Sam &amp; Becca</p>");
    expect(row).toContain(">A &lt;new&gt; result</h1>");
  });

  it("sets plain text as paragraphs, a line each, escaped", () => {
    expect(mailTextRows("Name: Ada\n\nNote: <b>hi</b>\nsecond")).toBe(
      mailTextRows("Name: Ada\n\nNote: <b>hi</b>\nsecond"),
    );
    const rows = mailTextRows("Name: Ada\n\nNote: <b>hi</b>\nsecond");
    expect(rows).toContain(">Name: Ada</p>");
    expect(rows).toContain(">Note: &lt;b&gt;hi&lt;/b&gt;<br />second</p>");
  });
});
