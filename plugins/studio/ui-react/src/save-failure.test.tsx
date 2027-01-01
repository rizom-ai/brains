import { describe, expect, it } from "bun:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { SaveStateNotice } from "./editor-status";
import { FieldIssueSource } from "./field-issue-source";
import { HeadingTitle } from "./heading-title";

const issue = (
  field: string,
  message: string,
): { path: string[]; message: string } => ({
  path: [field],
  message,
});

describe("a refused save says so in plain words", () => {
  it("names the save failure once and counts multiple errors", () => {
    const text = (count: number): string =>
      renderToStaticMarkup(
        createElement(SaveStateNotice, {
          state: {
            kind: "error",
            message: "Validation failed",
            issues: Array.from({ length: count }, (_, index) =>
              issue(`f${index}`, "Fix this"),
            ),
          },
        }),
      );
    expect(text(1)).toContain("Not saved. Your edits are still here.");
    expect(text(2)).toContain(
      "Not saved. Review 2 errors. Your edits are still here.",
    );
    // The server's generic label is not glued to it.
    expect(text(1)).not.toContain("Validation failed");
  });

  it("marks the title's issue as from the last save, as the fields do", () => {
    const html = renderToStaticMarkup(
      createElement(FieldIssueSource, {
        value: "save",
        children: createElement(HeadingTitle, {
          descriptor: { name: "title", label: "Title", widget: "string" },
          value: "Notes!!",
          placeholder: "Untitled",
          issues: [issue("title", "Title may not contain '!!'.")],
          onChange: () => {},
        }),
      }),
    );
    expect(html).toContain("Last save: Title may not contain");
  });
});
