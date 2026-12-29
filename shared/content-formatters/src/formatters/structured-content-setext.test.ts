import { describe, expect, it } from "bun:test";
import { z } from "@brains/utils/zod";
import { StructuredContentFormatter } from "./structured-content";
import type { FieldMapping } from "./field-mappings";

/**
 * Only the layout's own headings (`## Label`) open a section. A value may
 * hold lines that markdown reads as a setext heading, a line over a `---`
 * or `===` underline, and lines that open with `#` or escaped hashes; each
 * reads back as written, in both layouts.
 */

const schema = z.object({
  answer: z.string(),
  notes: z.array(z.object({ text: z.string() })).optional(),
});

const mappings: FieldMapping[] = [
  { key: "answer", label: "Answer", type: "string" },
  {
    key: "notes",
    label: "Notes",
    type: "array",
    itemType: "object",
    itemLabel: "Note",
    itemMappings: [{ key: "text", label: "Text", type: "string" }],
  },
];

const VALUES: Record<string, string> = {
  "a block of fields between rules":
    "---\nkey: value\n---\n\nText under an example.",
  "a block labeled js": "---js\nfoo\n---\n\nText under a code label.",
  "a line a rule of equals underlines": "Steeping\n===\n\nThree minutes.",
  "a line of the layout's own heading": "## Notes\n\nText.",
  "a line opening with an escaped hash": "\\# not a heading\n\n\\\\# nor this",
};

for (const layout of ["compact", "sectioned"] as const) {
  describe(`the ${layout} layout`, () => {
    const formatter = new StructuredContentFormatter(schema, {
      title: "Entry",
      mappings,
      ...(layout === "compact" && { layout: "compact" as const }),
    });

    for (const [name, value] of Object.entries(VALUES)) {
      it(`reads back ${name}`, () => {
        const body = {
          answer: value,
          ...(layout === "compact" && { notes: [{ text: value }] }),
        };

        expect(formatter.parse(formatter.format(body))).toEqual(body);
      });
    }
  });
}

/**
 * A hand-edited file may underline the layout's own headings. A line
 * whose text is one of the layout's labels, underlined with dashes at the
 * top level, is that section's heading; an underlined first line is the
 * title. Each is written back in the layout's own `## Label` form.
 */
const fieldsSchema = z.object({
  answer: z.string(),
  notes: z.string().optional(),
});
const fieldMappings: FieldMapping[] = [
  { key: "answer", label: "Answer", type: "string" },
  { key: "notes", label: "Notes", type: "string" },
];
const UNDERLINED: Record<string, string> = {
  "sections underlined":
    "Answer\n------\n\nThree minutes.\n\nNotes\n-----\n\nUse a lid.\n",
  "a title and sections underlined":
    "Entry\n=====\n\nAnswer\n------\n\nThree minutes.\n\nNotes\n-----\n\nUse a lid.\n",
  "a title underlined over headings":
    "Entry\n=====\n\n## Answer\n\nThree minutes.\n\n## Notes\n\nUse a lid.\n",
};

for (const layout of ["compact", "sectioned"] as const) {
  describe(`an underlined heading in the ${layout} layout`, () => {
    const formatter = new StructuredContentFormatter(fieldsSchema, {
      title: "Entry",
      mappings: fieldMappings,
      ...(layout === "compact" && { layout: "compact" as const }),
    });

    for (const [name, markdown] of Object.entries(UNDERLINED)) {
      it(`reads ${name} as the layout's own headings`, () => {
        expect(formatter.parse(markdown)).toEqual({
          answer: "Three minutes.",
          notes: "Use a lid.",
        });
      });
    }

    it("writes them back as the layout writes headings", () => {
      const written = formatter.format(
        formatter.parse(UNDERLINED["sections underlined"] ?? ""),
      );
      expect(written).toContain("## Answer");
      expect(written).toContain("## Notes");
      expect(written).not.toContain("------");
    });

    it("keeps an underlined line that names no field as the field's text", () => {
      const answer = "Steeping\n--------\n\nThree minutes.";
      expect(formatter.parse(formatter.format({ answer }))).toEqual({
        answer,
      });
    });
  });
}
