import { describe, it, expect } from "bun:test";
import { z } from "@brains/utils/zod";
import {
  entityTypeLabels,
  type EntityDisplayLabel,
  studioTypeHierarchy,
  zodFieldToStudioWidget,
} from "../src/config";

describe("what a new entry's field starts as", () => {
  it("is nothing for a fixed value the type can do without", () => {
    expect(
      zodFieldToStudioWidget("featured", z.literal(true).optional()),
    ).toEqual({
      name: "featured",
      label: "Featured",
      widget: "string",
      required: false,
    });
    // One it cannot do without is the only value it takes.
    expect(zodFieldToStudioWidget("version", z.literal(1))).toMatchObject({
      default: 1,
    });
  });

  it("is an empty list where the type asks for a list and takes an empty one", () => {
    expect(zodFieldToStudioWidget("tags", z.array(z.string()))).toMatchObject({
      widget: "list",
      default: [],
    });
    expect(
      zodFieldToStudioWidget("tags", z.array(z.string()).min(1)),
    ).not.toHaveProperty("default");
    expect(
      zodFieldToStudioWidget("tags", z.array(z.string()).optional()),
    ).not.toHaveProperty("default");
  });
});

describe("a map of values by key", () => {
  it("is each key with its value, edited as that value's own kind", () => {
    expect(
      zodFieldToStudioWidget(
        "sections",
        z.record(z.string(), z.object({ blurb: z.string() })),
      ),
    ).toEqual({
      name: "sections",
      label: "Sections",
      widget: "map",
      field: {
        name: "value",
        label: "Value",
        widget: "object",
        fields: [{ name: "blurb", label: "Blurb", widget: "string" }],
      },
    });
    expect(
      zodFieldToStudioWidget("options", z.record(z.string(), z.string())),
    ).toMatchObject({ widget: "map", field: { widget: "string" } });
  });

  it("names its keys when they are a fixed set", () => {
    expect(
      zodFieldToStudioWidget(
        "outcomes",
        z.record(z.enum(["seeking", "play"]), z.string()),
      ),
    ).toMatchObject({ widget: "map", keys: ["seeking", "play"] });
  });

  it("stays read-only when its values are of no shape Studio edits", () => {
    expect(
      zodFieldToStudioWidget("payload", z.record(z.string(), z.unknown())),
    ).toEqual({ name: "payload", label: "Payload", widget: "object" });
  });
});

describe("a map of maps", () => {
  it("is a grid: a row for each outer key, a column for each inner key", () => {
    expect(
      zodFieldToStudioWidget(
        "distances",
        z.record(z.string(), z.record(z.string(), z.number())),
      ),
    ).toEqual({
      name: "distances",
      label: "Distances",
      widget: "grid",
      field: { name: "value", label: "Value", widget: "number" },
    });
  });

  it("names its rows and columns when they are fixed sets", () => {
    const types = z.enum(["seeking", "play"]);
    expect(
      zodFieldToStudioWidget(
        "fit",
        z.record(
          types,
          z.record(
            z.enum(["care", "fear"]),
            z.object({ fit: z.enum(["strong", "weak"]), line: z.string() }),
          ),
        ),
      ),
    ).toEqual({
      name: "fit",
      label: "Fit",
      widget: "grid",
      rows: ["seeking", "play"],
      columns: ["care", "fear"],
      field: {
        name: "value",
        label: "Value",
        widget: "object",
        fields: [
          {
            name: "fit",
            label: "Fit",
            widget: "select",
            options: ["strong", "weak"],
          },
          { name: "line", label: "Line", widget: "string" },
        ],
      },
    });
  });

  it("stays read-only when its cells are of no shape Studio edits", () => {
    expect(
      zodFieldToStudioWidget(
        "plugins",
        z.record(z.string(), z.record(z.string(), z.unknown())),
      ),
    ).toEqual({ name: "plugins", label: "Plugins", widget: "object" });
  });
});

describe("values Studio cannot edit as text", () => {
  it("become read-only structure instead of a blank text box", () => {
    expect(zodFieldToStudioWidget("payload", z.unknown())).toMatchObject({
      widget: "object",
    });
  });

  it("include a union whose options no key tells apart, alone or in a list", () => {
    const either = z.union([z.string(), z.number()]);
    const alone = zodFieldToStudioWidget("value", either);
    expect(alone).toMatchObject({ widget: "object" });
    expect(alone).not.toHaveProperty("fields");
    // Never a list of text, which would drop every value on save.
    expect(zodFieldToStudioWidget("values", z.array(either))).toMatchObject({
      widget: "list",
      field: { widget: "object" },
    });
  });
});

describe("a value that is one of several kinds", () => {
  const question = z.discriminatedUnion("kind", [
    z.object({
      kind: z.literal("text"),
      label: z.string(),
      required: z.boolean().default(false),
    }),
    z.object({
      kind: z.literal("longText"),
      label: z.string(),
    }),
    z.object({
      kind: z.literal("choice"),
      label: z.string(),
      options: z.array(z.object({ value: z.string(), label: z.string() })),
    }),
  ]);

  it("is a choice of kind, each kind with its own fields", () => {
    expect(zodFieldToStudioWidget("question", question)).toEqual({
      name: "question",
      label: "Question",
      widget: "variant",
      discriminator: "kind",
      variants: [
        {
          value: "text",
          label: "Text",
          fields: [
            { name: "label", label: "Label", widget: "string" },
            {
              name: "required",
              label: "Required",
              widget: "boolean",
              required: false,
              default: false,
            },
          ],
        },
        {
          value: "longText",
          label: "Long text",
          fields: [{ name: "label", label: "Label", widget: "string" }],
        },
        {
          value: "choice",
          label: "Choice",
          fields: [
            { name: "label", label: "Label", widget: "string" },
            {
              name: "options",
              label: "Options",
              widget: "list",
              default: [],
              fields: [
                { name: "value", label: "Value", widget: "string" },
                { name: "label", label: "Label", widget: "string" },
              ],
            },
          ],
        },
      ],
    });
  });

  it("in a list, is each item's kind", () => {
    expect(zodFieldToStudioWidget("fields", z.array(question))).toMatchObject({
      widget: "list",
      field: { widget: "variant", discriminator: "kind" },
    });
  });
});

describe("people fields", () => {
  const people = z.array(
    z.object({ name: z.string(), id: z.string().optional() }),
  );

  it("become a members widget when the schema assigns from members", () => {
    expect(
      zodFieldToStudioWidget(
        "assignedTo",
        people.optional().meta({ studioWidget: "members" }),
      ),
    ).toMatchObject({ name: "assignedTo", widget: "members", required: false });
  });

  it("become read-only facts or disappear as the schema marks them", () => {
    expect(
      zodFieldToStudioWidget(
        "origin",
        z.enum(["conversation", "board"]).optional().meta({
          studioWidget: "provenance",
        }),
      ),
    ).toMatchObject({
      name: "origin",
      widget: "provenance",
      options: ["conversation", "board"],
    });
    expect(
      zodFieldToStudioWidget(
        "projectedBodyHash",
        z.string().optional().meta({ studioWidget: "hidden" }),
      ),
    ).toMatchObject({ widget: "hidden" });
  });

  it("become a people widget when the schema only names people", () => {
    expect(
      zodFieldToStudioWidget(
        "requestedBy",
        people.optional().meta({ studioWidget: "people" }),
      ),
    ).toMatchObject({ name: "requestedBy", widget: "people" });
  });
});

describe("zodFieldToStudioWidget", () => {
  it("should map z.string() to string widget", () => {
    const result = zodFieldToStudioWidget("title", z.string());
    expect(result.widget).toBe("string");
    expect(result.name).toBe("title");
    expect(result.label).toBe("Title");
  });

  it("maps an ISO date to the date widget", () => {
    expect(
      zodFieldToStudioWidget("dueDate", z.iso.date().optional()).widget,
    ).toBe("date");
  });

  it("should map z.string().datetime() to datetime widget", () => {
    const result = zodFieldToStudioWidget("publishedAt", z.string().datetime());
    expect(result.widget).toBe("datetime");
    expect(result.label).toBe("Published at");
  });

  it("should map z.number() to number widget", () => {
    const result = zodFieldToStudioWidget("year", z.number());
    expect(result.widget).toBe("number");
  });

  it("should map z.boolean() to boolean widget", () => {
    const result = zodFieldToStudioWidget("featured", z.boolean());
    expect(result.widget).toBe("boolean");
  });

  it("should map z.enum() to select widget with options", () => {
    const result = zodFieldToStudioWidget(
      "status",
      z.enum(["draft", "published"]),
    );
    expect(result.widget).toBe("select");
    expect(result.options).toEqual(["draft", "published"]);
  });

  it("should unwrap a preprocess/pipe around an enum to a select widget", () => {
    const result = zodFieldToStudioWidget(
      "kind",
      z.preprocess(
        (value) => value,
        z.enum(["person", "team", "organization"]),
      ),
    );
    expect(result.widget).toBe("select");
    expect(result.options).toEqual(["person", "team", "organization"]);
  });

  it("should unwrap .optional() and set required: false", () => {
    const result = zodFieldToStudioWidget("slug", z.string().optional());
    expect(result.widget).toBe("string");
    expect(result.required).toBe(false);
  });

  it("should preserve Studio field conditions from schema metadata", () => {
    const result = zodFieldToStudioWidget(
      "role",
      z
        .string()
        .optional()
        .meta({ studioCondition: { field: "kind", value: "person" } }),
    );

    expect(result.condition).toEqual({ field: "kind", value: "person" });
  });

  it("should map image-entity reference fields to the image widget", () => {
    // Image references are string ids into the image entity type, named by
    // the <role>ImageId convention (coverImageId, ogImageId, ...).
    expect(
      zodFieldToStudioWidget("coverImageId", z.string().optional()).widget,
    ).toBe("image");
    expect(
      zodFieldToStudioWidget("ogImageId", z.string().optional()).widget,
    ).toBe("image");
    expect(zodFieldToStudioWidget("imageId", z.string()).widget).toBe("image");
    // Not references: no ImageId suffix.
    expect(zodFieldToStudioWidget("imageIdea", z.string()).widget).toBe(
      "string",
    );
  });
});

describe("studioTypeHierarchy", () => {
  it("nests entries in folders by default", () => {
    expect(studioTypeHierarchy("post")).toEqual({
      kind: "folder",
      nested: true,
    });
  });

  it("presents site content as pages", () => {
    expect(studioTypeHierarchy("site-content")).toEqual({
      kind: "page",
      nested: true,
    });
  });

  it("keeps new notes at the root, where directory-sync exports them", () => {
    expect(studioTypeHierarchy("note")).toEqual({
      kind: "folder",
      nested: false,
    });
  });
});

describe("entityTypeLabels", () => {
  // Display entries as sites declare them: pluralName is the path pages live under.
  const sections = { label: "Section", pluralName: "books" };
  const books = { label: "Book", pluralName: "books" };
  const socialPosts: EntityDisplayLabel & { pluralName: string } = {
    pluralName: "social-posts",
  };

  it("names a type by its label, not by the path its pages live under", () => {
    expect(entityTypeLabels("book-section", sections)).toEqual({
      label: "Section",
      pluralLabel: "Sections",
    });
    expect(entityTypeLabels("book", books)).toEqual({
      label: "Book",
      pluralLabel: "Books",
    });
  });

  it("names a type without a label after the type itself", () => {
    expect(entityTypeLabels("social-post", socialPosts)).toEqual({
      label: "Social post",
      pluralLabel: "Social posts",
    });
  });

  it("distinguishes case studies from work projects even on sites that call them Projects", () => {
    expect(entityTypeLabels("case-study", { label: "Project" })).toEqual({
      label: "Case study",
      pluralLabel: "Case studies",
    });
    expect(entityTypeLabels("project")).toEqual({
      label: "Project",
      pluralLabel: "Projects",
    });
  });

  it("does not pluralize mass nouns, invariant words or acronyms wrongly", () => {
    expect(entityTypeLabels("ask-content")).toEqual({
      label: "Ask content",
      pluralLabel: "Ask content",
    });
    expect(entityTypeLabels("site-info")).toEqual({
      label: "Site info",
      pluralLabel: "Site info",
    });
    expect(entityTypeLabels("series")).toEqual({
      label: "Series",
      pluralLabel: "Series",
    });
    expect(entityTypeLabels("faq")).toEqual({
      label: "FAQ",
      pluralLabel: "FAQs",
    });
  });
});

describe("secret fields", () => {
  it("marks a field that holds a credential, so drafts never keep it", () => {
    expect(
      zodFieldToStudioWidget(
        "token",
        z.string().optional().meta({ studioSecret: true }),
      ),
    ).toMatchObject({ name: "token", secret: true });
    expect(zodFieldToStudioWidget("title", z.string())).not.toHaveProperty(
      "secret",
    );
  });
});

describe("row columns", () => {
  it("marks the field a Library row shows in a column", () => {
    expect(
      zodFieldToStudioWidget(
        "publishedAt",
        z.string().datetime().optional().meta({ studioColumn: "date" }),
      ),
    ).toMatchObject({
      name: "publishedAt",
      widget: "datetime",
      column: "date",
    });
    expect(
      zodFieldToStudioWidget("publishedAt", z.string().datetime()),
    ).not.toHaveProperty("column");
  });
});

describe("translatable texts", () => {
  const text = z.string().meta({ translatable: true });
  const option = z.object({ value: z.string(), label: text });
  const question = z.discriminatedUnion("kind", [
    z.object({
      kind: z.literal("choice"),
      id: z.string(),
      label: text,
      options: z.array(option).meta({ translationKey: "value" }),
    }),
    z.object({ kind: z.literal("text"), id: z.string(), label: text }),
  ]);

  it("marks a text the schema marks, through its wrappers and widgets", () => {
    expect(zodFieldToStudioWidget("title", text.optional())).toMatchObject({
      widget: "string",
      translatable: true,
    });
    expect(zodFieldToStudioWidget("description", text)).toMatchObject({
      widget: "text",
      translatable: true,
    });
    expect(
      zodFieldToStudioWidget("body", text.meta({ studioWidget: "text" })),
    ).toMatchObject({ widget: "text", translatable: true });
    expect(zodFieldToStudioWidget("path", z.string())).not.toHaveProperty(
      "translatable",
    );
  });

  it("names the key a list's items are matched by, through items of several kinds", () => {
    const fields = zodFieldToStudioWidget(
      "fields",
      z.array(question).meta({ translationKey: "id" }).optional(),
    );
    expect(fields).toMatchObject({ widget: "list", translationKey: "id" });
    const choice = fields.field?.variants?.find(
      (variant) => variant.value === "choice",
    );
    expect(
      choice?.fields.find((field) => field.name === "options"),
    ).toMatchObject({
      widget: "list",
      translationKey: "value",
      fields: [
        { name: "value", widget: "string" },
        { name: "label", widget: "string", translatable: true },
      ],
    });
  });

  it("marks the texts of maps and grids", () => {
    expect(
      zodFieldToStudioWidget("bands", z.record(z.string(), text)),
    ).toMatchObject({ widget: "map", field: { translatable: true } });
    expect(
      zodFieldToStudioWidget(
        "lines",
        z.record(z.string(), z.record(z.string(), text)),
      ),
    ).toMatchObject({ widget: "grid", field: { translatable: true } });
  });
});

describe("a site section's text that may be empty", () => {
  const section = z.object({
    headline: z.string(),
    lead: z.string().min(1),
    link: z.object({ label: z.string(), href: z.string() }),
  });

  it("is never asked for, and kept as an empty text", () => {
    const fields = Object.entries(section.shape).map(([name, field]) =>
      zodFieldToStudioWidget(name, field, { emptyTexts: true }),
    );
    expect(fields[0]).toMatchObject({ required: false, empty: true });
    expect(fields[1]?.required).toBeUndefined();
    expect(fields[1]?.empty).toBeUndefined();
    expect(fields[2]?.fields).toEqual([
      {
        name: "label",
        label: "Label",
        widget: "string",
        required: false,
        empty: true,
      },
      {
        name: "href",
        label: "Href",
        widget: "string",
        required: false,
        empty: true,
      },
    ]);
  });

  it("is asked for as before everywhere else", () => {
    expect(zodFieldToStudioWidget("headline", z.string())).toEqual({
      name: "headline",
      label: "Headline",
      widget: "string",
    });
  });
});

describe("a list of sentences", () => {
  it("is a list of texts when its items ask to be written as text", () => {
    expect(
      zodFieldToStudioWidget(
        "examples",
        z.array(z.string().meta({ studioWidget: "text" })),
      ),
    ).toEqual({
      name: "examples",
      label: "Examples",
      widget: "list",
      default: [],
      field: { name: "examples", label: "Examples", widget: "text" },
    });
  });
});

describe("what a field is for", () => {
  it("carries the schema's description, so the form can say it", () => {
    expect(
      zodFieldToStudioWidget(
        "tagline",
        z.string().describe("One line under the name on the card.").optional(),
      ),
    ).toMatchObject({ description: "One line under the name on the card." });
  });
});
