import { describe, expect, it } from "bun:test";
import { formAlertHtml, formAlertText } from "../src";

const inboxUrl = "https://brain.test/studio/workspaces/unified-inbox%3Ainbox";

describe("a form's alert", () => {
  it("carries each answer under its label and the Inbox link", () => {
    expect(
      formAlertText({
        answers: [
          { label: "Name", value: "Ada" },
          { label: "Email", value: "ada@example.com" },
          { label: "Message", value: "Two lines\nof text" },
        ],
        inboxUrl,
        replyable: true,
      }),
    ).toBe(
      [
        "Name: Ada",
        "Email: ada@example.com",
        "Message:",
        "Two lines",
        "of text",
        "",
        "Reply to this email to answer.",
        `Mark it done in your Inbox: ${inboxUrl}`,
      ].join("\n"),
    );
  });

  it("leaves out answers left empty and the reply line when there is no one to answer", () => {
    expect(
      formAlertText({
        answers: [
          { label: "Name", value: "Ada" },
          { label: "Message", value: "" },
        ],
        inboxUrl,
        replyable: false,
      }),
    ).toBe(`Name: Ada\n\nMark it done in your Inbox: ${inboxUrl}`);
  });
});

describe("a scored form's alert", () => {
  it("carries its results after the answers", () => {
    expect(
      formAlertText({
        answers: [{ label: "Name", value: "Ada" }],
        outcomes: [{ label: "Identity", value: "Seeking" }],
        inboxUrl,
        replyable: false,
      }),
    ).toBe(
      `Name: Ada\n\nResults:\nIdentity: Seeking\n\nMark it done in your Inbox: ${inboxUrl}`,
    );
  });
});

describe("a form's alert as HTML", () => {
  it("is the brain's mail frame: the form's title, each answer under its label, the results, and a link to the Inbox", () => {
    const html = formAlertHtml(
      {
        answers: [
          { label: "Name", value: "Ada <Lovelace>" },
          { label: "Message", value: "Two lines\nof text" },
          { label: "Phone", value: "" },
        ],
        outcomes: [{ label: "Identity", value: "Seeking" }],
        inboxUrl,
        replyable: true,
      },
      { brainName: "The Fourth", title: "New brand test result" },
    );
    expect(html).toStartWith('<!doctype html>\n<html lang="en">');
    expect(html).toContain(">The Fourth</p>");
    expect(html).toContain(">New brand test result</h1>");
    expect(html).toContain(">Name</span><br />Ada &lt;Lovelace&gt;</p>");
    expect(html).toContain(">Message</span><br />Two lines<br />of text</p>");
    expect(html).not.toContain("Phone");
    expect(html).toContain(">Results</p>");
    expect(html).toContain(">Identity</span><br />Seeking</p>");
    expect(html).toContain("Reply to this email to answer.");
    expect(html).toContain(`<a href="${inboxUrl}"`);
    expect(html).toContain(">Mark it done in your Inbox</a>");
  });
});
