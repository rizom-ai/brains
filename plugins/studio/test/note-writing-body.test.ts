import { describe, expect, test } from "bun:test";
import { noteWritingBody } from "../src/note-draft-contract";

const source = "## Source\n\n[Open the Inbox item](entity://inbox-item/mail-1)";

describe("noteWritingBody", () => {
  test("cuts the header where the brain reads it, including an empty one", () => {
    expect(
      noteWritingBody(
        "---\nvisibility: shared\n---\n# Harbor\n\nNoon.",
        "Harbor",
        "document",
      ),
    ).toBe("Noon.");
    expect(noteWritingBody("---\n---\nAfter", "Harbor", "document")).toBe(
      "After",
    );
    expect(
      noteWritingBody(
        "---\n{}\n---\n---\nA rule opens it",
        "Harbor",
        "document",
      ),
    ).toBe("---\nA rule opens it");
  });

  test("keeps prose or a list between rules, which states no field", () => {
    for (const text of [
      "---\nA paragraph between rules\n---\nAfter",
      "---\n- list\n---\nAfter",
    ])
      expect(noteWritingBody(text, "Harbor", "document")).toBe(text);
  });

  test("refuses an unfinished or unreadable header instead of copying it", () => {
    for (const text of [
      "---\nprivate: unfinished",
      "---\nvisibility: restricted\n",
      "---\nbroken: [values\n---\nAfter",
      "---toml\nkey = 1\n---\nAfter",
    ])
      expect(noteWritingBody(text, "Harbor", "document")).toBeUndefined();
  });

  test("drops Studio's Inbox link but keeps other sections", () => {
    expect(noteWritingBody(`Noon.\n\n${source}`, "Harbor", "document")).toBe(
      "Noon.",
    );
    expect(noteWritingBody(`${source}\n\nNoon.`, "Harbor", "document")).toBe(
      "Noon.",
    );
    expect(
      noteWritingBody("Noon.\n\n## Source\n\nA book", "Harbor", "document"),
    ).toBe("Noon.\n\n## Source\n\nA book");
  });

  test("drops only an opening H1 that repeats the title", () => {
    expect(
      noteWritingBody("\n\n# Harbor\r\n\r\nNoon.", "Harbor", "document"),
    ).toBe("Noon.");
    expect(
      noteWritingBody("# The *old* harbor\n\nNoon.", "The old harbor", "body"),
    ).toBe("Noon.");
    expect(noteWritingBody("# Harbor", "Harbor", "document")).toBe("");
    expect(noteWritingBody("# Other\n\nText", "Harbor", "document")).toBe(
      "# Other\n\nText",
    );
    expect(noteWritingBody("## Harbor\n\nText", "Harbor", "document")).toBe(
      "## Harbor\n\nText",
    );
    expect(noteWritingBody("#Harbor\n\nText", "Harbor", "document")).toBe(
      "#Harbor\n\nText",
    );
  });

  test("ignores a byte order mark and keeps CRLF prose intact", () => {
    const prose = "## Keep this\r\n" + "word ".repeat(1500) + "end";
    expect(
      noteWritingBody(
        "\uFEFF---\r\ntitle: Friday\r\n---\r\n# Friday\r\n\r\n" + prose,
        "Friday",
        "document",
      ),
    ).toBe(prose);
  });
});
