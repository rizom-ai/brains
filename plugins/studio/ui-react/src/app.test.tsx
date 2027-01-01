/** @jsxImportSource react */
import { describe, expect, it } from "bun:test";
import { QueryClientProvider } from "@tanstack/react-query";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import documentStyles from "./studio-document.css" with { type: "text" };
import { readStudioStylesheet } from "../../test/ui-asset-fixture";
import { StudioChrome } from "./studio-chrome";
import {
  applyFieldAssistSuggestion,
  Field,
  FieldAssistControls,
  fieldAssistVariant,
  listItemNoun,
} from "./entity-fields";
import { applyFieldChange } from "./editor-workflow";
import { createStudioQueryClient } from "./query-client";
import type { FieldDescriptor } from "./api";
import {
  stringField,
  textField,
  booleanField,
  numberField,
  selectField,
} from "./app-view-fixture";

const compiledStyles = await readStudioStylesheet();

describe("Studio shell chrome", () => {
  it("renders one contextual header without cross-product navigation", () => {
    const html = renderToStaticMarkup(<StudioChrome contextLabel="Overview" />);

    expect(html).toMatch(/class="studio-chrome x[^"]+"/);
    expect(html).toContain("Overview");
    expect(html).toContain("Search or run a command");
    expect(html).toContain("Your account account menu");
    expect(html).not.toContain("surface-nav");
    expect(html).not.toContain(">Dashboard<");
  });
});

describe("compiled editor surface contracts", () => {
  it("removes retired presentation selectors without changing console tokens", () => {
    for (const selector of [
      ".body-preview",
      ".row .title",
      ".field-label",
      ".pipeline .reload",
      ".status-error",
      ".chip.published",
      ".studio-chrome{",
      ".mail-triage-",
      ".publishing-workspace",
      ".site-workspace",
      ".directory-sync-workspace",
      ".unified-inbox-workspace",
    ])
      expect(compiledStyles).not.toContain(selector);
    expect(compiledStyles).not.toContain("--console-mono:");
  });
  it("ships responsive breakpoints and safe-area rules", () => {
    expect(compiledStyles).toMatch(/@media\s*\(max-width:\s*900px\)/);
    expect(compiledStyles).toMatch(/@media\s*\(max-width:\s*640px\)/);
    expect(compiledStyles).toContain("env(safe-area-inset-bottom)");
  });
  it("keeps native Chat bounded without a second dock", () => {
    expect(compiledStyles).toContain("grid-template-columns:minmax(0,1fr)");
    expect(compiledStyles).not.toContain(
      "grid-template-columns:180px minmax(0,1fr)",
    );
    expect(compiledStyles).toContain("height:100dvh");
    expect(compiledStyles).not.toContain("--studio-chat-columns");
    expect(compiledStyles).not.toContain(".studio-chat-mobile-destinations");
  });
  it("keeps the floating command bar, aligned to both sidebar widths", () => {
    for (const columns of [
      "232px minmax(0,1fr)",
      "68px minmax(0,1fr)",
      // The bar's brain cell matches the sidebar, open or folded.
      "232px minmax(0,1fr) clamp(236px,55vw - 260px,420px) auto",
      "44px minmax(0,1fr) clamp(158px,50vw - 158px,286px) auto",
      "68px minmax(0,1fr) clamp(240px,54vw - 238px,var(--studio-editor-search,420px)) auto",
    ])
      expect(compiledStyles).toContain(`grid-template-columns:${columns}`);
    expect(compiledStyles).toContain(
      "min-height:calc(60px + env(safe-area-inset-top))",
    );
    expect(compiledStyles).not.toContain("crumbbar");
  });
  it("locks editor routes while reading surfaces retain document scrolling", () => {
    const selectors = documentStyles
      .replace(/\s+/g, " ")
      .replace(/\(\s+/g, "(")
      .replace(/\s+\)/g, ")");
    expect(selectors).toContain(
      'html:has(body[data-console-host="studio"] [data-studio-shell][data-view="editor"])',
    );
    expect(selectors).toContain(
      'body[data-console-host="studio"]:has([data-studio-shell][data-view="editor"])',
    );
    expect(selectors).toMatch(
      /\[data-view="editor"\]\) \{ height: 100%; overflow: hidden;/,
    );
    expect(selectors).toContain(
      'body[data-console-host="studio"]:not(:has([data-studio-shell][data-view="editor"]))',
    );
    expect(documentStyles).toContain("min-height: 100%");
  });
  it("keeps reading surfaces document-scrolling and save diagnostics bounded", () => {
    expect(compiledStyles).toContain("align-content:start");
    expect(compiledStyles).toContain("overflow:visible");
    expect(compiledStyles).toContain("position:sticky");
    expect(compiledStyles).toContain("overflow-wrap:anywhere");
    // Recovery instructions must scroll, not disappear behind a line clamp.
    expect(compiledStyles).toContain("max-height:35dvh");
    expect(compiledStyles).toContain("max-height:24dvh");
    expect(compiledStyles).toContain("overflow-y:auto");
  });
});

function renderField(descriptor: FieldDescriptor, value: unknown): string {
  const client = createStudioQueryClient();
  return renderToStaticMarkup(
    createElement(
      QueryClientProvider,
      { client },
      createElement(Field, { descriptor, value, onChange: () => {} }),
    ),
  );
}

describe("Field", () => {
  it("says in plain words what publishing, the web address and a summary are", () => {
    const published = (value: boolean): string =>
      renderField(
        { name: "published", label: "Published", widget: "boolean" },
        value,
      );
    expect(published(false)).toContain("On the site");
    expect(published(false)).toContain("Draft: only you and your team see it.");
    expect(published(true)).toContain(
      "Published: anyone can read it on the site.",
    );
    expect(published(true)).not.toContain(">Published<");

    const slug = renderField(
      { name: "slug", label: "Slug", widget: "string" },
      "notes",
    );
    expect(slug).toContain("Web address");
    expect(slug).toContain(
      "The last part of its address on the site. Changing it changes the address once it is published.",
    );
    expect(slug).not.toContain(">Slug<");

    expect(
      renderField({ name: "excerpt", label: "Excerpt", widget: "text" }, ""),
    ).toContain("One or two lines that show in lists and when shared.");
  });

  it("renders a labelled text input for string fields", () => {
    const html = renderField(stringField, "Hello World");
    expect(html).toContain("Title");
    expect(html).toContain('value="Hello World"');
    expect(html).toContain('type="text"');
  });

  it("renders a textarea for long-text fields", () => {
    const html = renderField(textField, "A summary");
    expect(html).toContain("<textarea");
    expect(html).toContain("A summary");
  });

  it("renders a checkbox for boolean fields", () => {
    const html = renderField(booleanField, true);
    expect(html).toContain('type="checkbox"');
    expect(html).toContain("checked");
  });

  it("renders a number input for number fields", () => {
    const html = renderField(numberField, 3);
    expect(html).toContain('type="number"');
    expect(html).toContain('value="3"');
  });

  it("renders a select with the descriptor options", () => {
    const html = renderField(selectField, "draft");
    expect(html).toContain("<select");
    expect(html).toContain('value="draft"');
    expect(html).toContain('<option value="published">Published</option>');
  });

  it("renders ISO datetimes with a native local date-time control", () => {
    const html = renderField(
      { name: "publishedAt", label: "Published", widget: "datetime" },
      "2026-07-11T14:30:00.000Z",
    );
    expect(html).toContain('type="datetime-local"');
    expect(html).toContain('value="2026-07-11T14:30"');
  });

  it("renders ISO dates with a native date control", () => {
    const html = renderField(
      { name: "dueDate", label: "Due date", widget: "date" },
      "2026-10-30",
    );
    expect(html).toContain('type="date"');
    expect(html).toContain('value="2026-10-30"');
  });

  it("renders primitive string lists as removable tags", () => {
    const html = renderField(
      {
        name: "tags",
        label: "Tags",
        widget: "list",
        field: { name: "tags", label: "Tags", widget: "string" },
      },
      ["console", "responsive"],
    );
    expect(html).toContain("console");
    expect(html).toContain('aria-label="Remove responsive"');
    // The adder names one of what the list holds; no "tags" marker.
    expect(html).toContain('placeholder="Add a tag"');
    expect(html).not.toContain(">tags<");
    const topics = renderField(
      {
        name: "topics",
        label: "Topics",
        widget: "list",
        field: { name: "topics", label: "Topics", widget: "string" },
      },
      [],
    );
    expect(topics).toContain('placeholder="Add a topic"');
    // The field names what is typed; the + what it does.
    expect(topics).toContain('aria-label="New topic"');
    expect(topics).toContain('aria-label="Add a topic"');
    expect(
      [
        "Categories",
        "Addresses",
        "Courses",
        "Boxes",
        "Series",
        "Items",
        "Data",
      ].map(listItemNoun),
    ).toEqual([
      "a category",
      "an address",
      "a course",
      "a box",
      "an entry in series",
      "an item",
      "an entry in data",
    ]);
  });

  it("marks required fields", () => {
    const html = renderField(stringField, "");
    expect(html).toContain("required");
  });

  it("renders an upload control for image-reference fields", () => {
    const imageField: FieldDescriptor = {
      name: "coverImageId",
      label: "Cover Image",
      widget: "image",
      required: false,
    };
    // A chosen image is one group: the picture, then Change and Remove, in
    // words, not its id.
    const html = renderField(imageField, "image-7");
    expect(html).toContain("Cover Image");
    expect(html).toContain('type="file"');
    expect(html).toContain(">Change<");
    expect(html).toContain(">Remove<");
    expect(html).not.toContain("<code");
    expect(html).not.toContain("image entity");
    expect(html).not.toContain("Choose an image");

    const empty = renderField(imageField, undefined);
    expect(empty).toContain('type="file"');
    expect(empty).toContain("Choose an image");
    expect(empty).not.toContain(">Remove<");
  });
});

describe("field assists", () => {
  const tagsField: FieldDescriptor = {
    name: "tags",
    label: "Tags",
    widget: "list",
    required: false,
    field: { name: "tags", label: "Tags", widget: "string" },
  };

  it("maps long text and string-list fields to prompt variants", () => {
    expect(fieldAssistVariant(textField)).toBe("summarize");
    expect(fieldAssistVariant(tagsField)).toBe("tag-suggest");
    expect(fieldAssistVariant(stringField)).toBeNull();
    expect(fieldAssistVariant(booleanField)).toBeNull();
  });

  it("patches only the targeted frontmatter draft field", () => {
    const draft = { title: "Keep", summary: "Old" };
    expect(
      applyFieldAssistSuggestion(draft, "summary", "Concise summary"),
    ).toEqual({ title: "Keep", summary: "Concise summary" });
    expect(draft).toEqual({ title: "Keep", summary: "Old" });
    expect(applyFieldAssistSuggestion(draft, "tags", ["studio", "ai"])).toEqual(
      {
        title: "Keep",
        summary: "Old",
        tags: ["studio", "ai"],
      },
    );
  });

  it("renders run controls and reviewable suggestions", () => {
    const summaryIdle = renderToStaticMarkup(
      createElement(FieldAssistControls, {
        descriptor: textField,
        state: { kind: "idle" },
        onRun: () => {},
        onApply: () => {},
        onDiscard: () => {},
      }),
    );
    // It says what it does for the person, whatever the body is called.
    expect(summaryIdle).toContain("Write one for me");

    const tagsIdle = renderToStaticMarkup(
      createElement(FieldAssistControls, {
        descriptor: tagsField,
        state: { kind: "idle" },
        onRun: () => {},
        onApply: () => {},
        onDiscard: () => {},
      }),
    );
    expect(tagsIdle).toContain("Suggest tags");

    const suggested = renderToStaticMarkup(
      createElement(FieldAssistControls, {
        descriptor: tagsField,
        state: {
          kind: "suggested",
          suggestion: ["studio", "authoring"],
        },
        onRun: () => {},
        onApply: () => {},
        onDiscard: () => {},
      }),
    );
    expect(suggested).toContain("studio");
    expect(suggested).toContain("authoring");
    expect(suggested).toContain("Apply");
    expect(suggested).toContain("Discard");
  });
});

describe("applyFieldChange", () => {
  it("sets string values verbatim", () => {
    expect(applyFieldChange({}, stringField, "New title")).toEqual({
      title: "New title",
    });
  });

  it("drops keys when the value is emptied", () => {
    expect(applyFieldChange({ title: "Old" }, stringField, "")).toEqual({});
  });

  it("coerces number widget values to numbers", () => {
    expect(applyFieldChange({}, numberField, "42")).toEqual({ weight: 42 });
  });

  it("stores booleans as booleans", () => {
    expect(applyFieldChange({}, booleanField, true)).toEqual({
      published: true,
    });
  });

  it("stores tag-list arrays without string coercion", () => {
    const descriptor: FieldDescriptor = {
      name: "tags",
      label: "Tags",
      widget: "list",
    };
    expect(applyFieldChange({}, descriptor, ["studio", "editorial"])).toEqual({
      tags: ["studio", "editorial"],
    });
  });

  it("preserves untouched keys", () => {
    expect(applyFieldChange({ title: "Keep me" }, booleanField, true)).toEqual({
      title: "Keep me",
      published: true,
    });
  });
});
