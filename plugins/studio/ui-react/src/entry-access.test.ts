import { describe, expect, it } from "bun:test";
import type { FieldDescriptor, TypeSchema } from "./api";
import { withEntryAccess } from "./entry-access";

const field = (name: string): FieldDescriptor => ({
  name,
  label: name,
  widget: "select",
});
const schema: TypeSchema = {
  entityType: "note",
  format: "frontmatter",
  isSingleton: false,
  hasBody: true,
  fields: [field("title"), field("forGroup"), field("visibility")],
};

describe("an open entry's Access fields", () => {
  it("are the entry's own where it has any, and its type's otherwise", () => {
    const own = [{ ...field("visibility"), options: ["restricted", "shared"] }];
    expect(withEntryAccess(schema, own)?.fields).toEqual([
      field("title"),
      ...own,
    ]);
    expect(withEntryAccess(schema, undefined)).toBe(schema);
    expect(withEntryAccess(null, own)).toBeNull();
  });
});
