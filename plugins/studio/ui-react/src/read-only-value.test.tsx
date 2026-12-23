import { describe, expect, it } from "bun:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { SystemReadOnlyValue } from "./read-only-value";
import { formatDay } from "./ui-utils";

const text = (props: Parameters<typeof SystemReadOnlyValue>[0]): string =>
  renderToStaticMarkup(createElement(SystemReadOnlyValue, props));

describe("a stored value as a reader takes it in", () => {
  it("shows a stored day as a day, not as its ISO form", () => {
    const html = text({ value: "2026-11-20" });
    expect(html).toContain(formatDay("2026-11-20"));
    expect(html).not.toContain("2026-11-20");
  });

  it("shows a stored moment as its day and time", () => {
    const html = text({ value: "2026-11-20T09:30:00.000Z" });
    expect(html).toContain(formatDay("2026-11-20T09:30:00.000Z"));
    expect(html).not.toContain("T09:30");
  });

  it("shows a choice in words, not as its stored token", () => {
    const html = text({
      value: { status: "in_progress" },
      fields: [
        {
          name: "status",
          label: "Status",
          widget: "select",
          options: ["todo", "in_progress", "done"],
        },
      ],
    });
    expect(html).toContain("In progress");
    expect(html).not.toContain("in_progress");
  });

  it("reads a choice as words when its schema has it shown as a fact", () => {
    const html = text({
      value: "organization",
      field: {
        name: "kind",
        label: "Kind",
        widget: "provenance",
        options: ["person", "organization"],
      },
    });
    expect(html).toContain("Organization");
  });

  it("names a field it has no label for in words, but leaves a map's keys as they are", () => {
    expect(text({ value: { amsterdam: 40 } })).toContain("amsterdam");
    expect(text({ value: { discoveredAt: "x" }, fields: [] })).toContain(
      "Discovered at",
    );
  });

  it("leaves other text as it is", () => {
    expect(text({ value: "field-notes" })).toContain("field-notes");
  });
});
