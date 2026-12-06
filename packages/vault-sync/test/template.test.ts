import { describe, it, expect } from "bun:test";
import { filledTemplate, generateTemplate } from "../src/template";
import type { FieldInfo, VaultShape } from "../src/shapes";

describe("generateTemplate", () => {
  it("should generate frontmatter with title using Obsidian variable", () => {
    const fields: FieldInfo[] = [
      { name: "title", type: "string", required: true },
    ];
    const result = generateTemplate("post", fields);
    expect(result).toContain('title: "{{title}}"');
  });

  it("should set entityType to the literal entity type name", () => {
    const fields: FieldInfo[] = [
      {
        name: "entityType",
        type: "string",
        required: true,
        defaultValue: "post",
      },
    ];
    const result = generateTemplate("post", fields);
    expect(result).toContain("entityType: post");
  });

  it("should set status enum to first value (draft)", () => {
    const fields: FieldInfo[] = [
      {
        name: "status",
        type: "enum",
        required: true,
        enumValues: ["draft", "queued", "published"],
      },
    ];
    const result = generateTemplate("post", fields);
    expect(result).toContain("status: draft");
  });

  it("leaves out an optional choice with no default, so the type's own default applies", () => {
    // A note's status is set only while the AI writes it; a post's status
    // falls back to a draft. Neither is the first value of its list.
    const fields: FieldInfo[] = [
      { name: "title", type: "string", required: true },
      {
        name: "status",
        type: "enum",
        required: false,
        enumValues: ["generating", "failed"],
      },
    ];
    const result = generateTemplate("note", fields);
    expect(result).not.toContain("status");
    expect(result).toContain('title: "{{title}}"');
  });

  it("never starts a required status in a state only the brain sets", () => {
    const fields: FieldInfo[] = [
      {
        name: "status",
        type: "enum",
        required: true,
        enumValues: ["generating", "draft", "queued", "published", "failed"],
      },
    ];
    expect(generateTemplate("post", fields)).toContain("status: draft");
    expect(
      generateTemplate("deck", [
        {
          name: "status",
          type: "enum",
          required: true,
          enumValues: ["generating", "failed", "ready"],
        },
      ]),
    ).toContain("status: ready");
  });

  it("keeps an optional choice that has a default, at its default", () => {
    const fields: FieldInfo[] = [
      {
        name: "status",
        type: "enum",
        required: false,
        defaultValue: "draft",
        enumValues: ["generating", "draft", "published"],
      },
    ];
    expect(generateTemplate("post", fields)).toContain("status: draft");
  });

  it("should set created/updated dates to Obsidian date variable", () => {
    const fields: FieldInfo[] = [
      { name: "created", type: "date", required: false },
      { name: "updated", type: "date", required: false },
    ];
    const result = generateTemplate("post", fields);
    expect(result).toContain('created: "{{date}}"');
    expect(result).toContain('updated: "{{date}}"');
  });

  it("should set arrays to empty array", () => {
    const fields: FieldInfo[] = [
      { name: "tags", type: "array", required: false, defaultValue: [] },
    ];
    const result = generateTemplate("post", fields);
    expect(result).toContain("tags: []");
  });

  it("should set booleans to their default or false", () => {
    const fields: FieldInfo[] = [
      {
        name: "embeddable",
        type: "boolean",
        required: false,
        defaultValue: true,
      },
    ];
    const result = generateTemplate("post", fields);
    expect(result).toContain("embeddable: true");
  });

  it("should set optional strings to empty string", () => {
    const fields: FieldInfo[] = [
      { name: "slug", type: "string", required: false },
    ];
    const result = generateTemplate("post", fields);
    expect(result).toContain('slug: ""');
  });

  it("should leave optional numbers empty", () => {
    const fields: FieldInfo[] = [
      { name: "seriesOrder", type: "number", required: false },
    ];
    const result = generateTemplate("post", fields);
    expect(result).toContain("seriesOrder:");
    // Should not have a value after the colon (just empty)
    const line = result.split("\n").find((l) => l.includes("seriesOrder"));
    expect(line?.trim()).toBe("seriesOrder:");
  });

  it("should produce valid YAML frontmatter delimiters", () => {
    const fields: FieldInfo[] = [
      { name: "title", type: "string", required: true },
    ];
    const result = generateTemplate("post", fields);
    expect(result.startsWith("---\n")).toBe(true);
    expect(result).toContain("\n---\n");
  });

  it("should include placeholder for free-form entities", () => {
    const fields: FieldInfo[] = [];
    const result = generateTemplate("post", fields);
    expect(result).toContain("<!-- Write your content here -->");
  });

  it("should include body template when provided", () => {
    const fields: FieldInfo[] = [
      { name: "title", type: "string", required: true },
    ];
    const bodyTemplate = "## Context\n\n## Problem\n\n## Solution\n";
    const result = generateTemplate("project", fields, bodyTemplate);
    expect(result).toContain("## Context");
    expect(result).toContain("## Problem");
    expect(result).toContain("## Solution");
  });

  it("should handle a full blog post schema", () => {
    const fields: FieldInfo[] = [
      { name: "title", type: "string", required: true },
      { name: "slug", type: "string", required: false },
      {
        name: "status",
        type: "enum",
        required: true,
        enumValues: ["draft", "queued", "published"],
      },
      {
        name: "entityType",
        type: "string",
        required: true,
        defaultValue: "post",
      },
      { name: "tags", type: "array", required: false, defaultValue: [] },
      { name: "coverImage", type: "string", required: false },
      { name: "created", type: "date", required: false },
      { name: "updated", type: "date", required: false },
    ];
    const result = generateTemplate("post", fields);

    expect(result).toContain('title: "{{title}}"');
    expect(result).toContain('slug: ""');
    expect(result).toContain("status: draft");
    expect(result).toContain("entityType: post");
    expect(result).toContain("tags: []");
    expect(result).toContain('coverImage: ""');
    expect(result).toContain('created: "{{date}}"');
    expect(result).toContain('updated: "{{date}}"');
  });

  it("should use non-draft enum first value for non-status fields", () => {
    const fields: FieldInfo[] = [
      {
        name: "platform",
        type: "enum",
        required: true,
        enumValues: ["linkedin", "twitter"],
      },
    ];
    const result = generateTemplate("social-post", fields);
    expect(result).toContain("platform: linkedin");
  });
});

describe("filledTemplate", () => {
  const post: VaultShape = {
    entityType: "post",
    singleton: false,
    bodyTemplate: "## Summary\n",
    fields: [
      { name: "title", type: "string", required: true },
      { name: "created", type: "date", required: false },
      {
        name: "status",
        type: "enum",
        required: true,
        enumValues: ["draft", "published"],
      },
    ],
  };

  it("fills in the title, quoted for YAML, and the date", () => {
    const filled = filledTemplate([post], "post", {
      title: 'Tea: a "short" history',
      date: "2026-12-06",
    });

    expect(filled).toEqual({
      status: "ok",
      content: [
        "---",
        'title: "Tea: a \\"short\\" history"',
        'created: "2026-12-06"',
        "status: draft",
        "---",
        "",
        "## Summary\n",
      ].join("\n"),
    });
  });

  it("says so for a type the brain has no shape for, or one there is only one of", () => {
    const profile: VaultShape = {
      ...post,
      entityType: "profile",
      singleton: true,
    };

    expect(
      filledTemplate([post], "deck", { title: "x", date: "2026-12-06" }),
    ).toEqual({
      status: "unknown-type",
    });
    expect(
      filledTemplate([post, profile], "profile", {
        title: "x",
        date: "2026-12-06",
      }),
    ).toEqual({ status: "singleton" });
  });
});

describe("filledTemplate with a title holding $", () => {
  it("writes the title as it is, whatever it holds", () => {
    const shape: VaultShape = {
      entityType: "post",
      singleton: false,
      bodyTemplate: "## Body\n",
      fields: [{ name: "title", type: "string", required: true }],
    };
    for (const title of [
      "Earn $$ fast",
      "Tips $& tricks",
      "What's $' next",
      "$` back",
    ]) {
      const filled = filledTemplate([shape], "post", {
        title,
        date: "2026-12-06",
      });
      expect(filled).toEqual({
        status: "ok",
        content: `---\ntitle: ${JSON.stringify(title)}\n---\n\n## Body\n`,
      });
    }
  });
});
