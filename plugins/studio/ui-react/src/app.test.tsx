/** @jsxImportSource react */
import { describe, expect, it } from "bun:test";
import { Window } from "happy-dom";
import * as stylex from "@stylexjs/stylex";
import { StudioCreationLayout, StudioFolderTrail } from "./studio-hierarchy";
import { hierarchyStyles } from "./studio-hierarchy.styles";
import { styleGuideFrontmatterSchema } from "@brains/contracts";
import { zodFieldToStudioWidget } from "../../src/config";
import { QueryClientProvider } from "@tanstack/react-query";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import documentStyles from "./studio-document.css" with { type: "text" };
import { readStudioStylesheet } from "../../test/ui-asset-fixture";
const compiledStyles = await readStudioStylesheet();
import {
  StudioAppView,
  mobileEditorEntry,
  type StudioAppViewProps,
} from "./app-view";
import { StudioChrome } from "./studio-chrome";
import { BodyEditor, createBodyEditorState } from "./body-editor";
import { StudioChatDraftStore } from "./studio-chat-drafts";
import {
  applyFieldAssistSuggestion,
  Field,
  FieldAssistControls,
  fieldAssistVariant,
  typeHasPublicationField,
  listItemNoun,
} from "./entity-fields";
import { emptyDraft, entityPublicationState, entityTitle } from "./ui-utils";
import {
  studioCollectionQuerySchema,
  type StudioCollectionQuery,
} from "../../src/collection-query";
import {
  DeleteDialog,
  derivePipeline,
  PipelineStations,
  SaveStateNotice,
} from "./editor-status";
import { applyFieldChange, type SaveState } from "./editor-workflow";
import { createStudioQueryClient } from "./query-client";
import type {
  StudioWorkspaceInfo,
  EntityDetail,
  EntityTypeInfo,
  FieldDescriptor,
  GitSyncState,
  LifecycleStepResult,
  TypeSchema,
} from "./api";
import { studioTypeHierarchy } from "../../src/config";
import { studioMobileSelection } from "./studio-navigation-parts";
import { TypeSwitcher } from "./studio-type-navigation";

async function successfulLifecycleStep(): Promise<LifecycleStepResult> {
  return { success: true };
}

const stringField: FieldDescriptor = {
  name: "title",
  label: "Title",
  widget: "string",
};
const textField: FieldDescriptor = {
  name: "summary",
  label: "Summary",
  widget: "text",
  required: false,
};
const booleanField: FieldDescriptor = {
  name: "published",
  label: "Published",
  widget: "boolean",
  required: false,
};
const numberField: FieldDescriptor = {
  name: "weight",
  label: "Weight",
  widget: "number",
  required: false,
};
const selectField: FieldDescriptor = {
  name: "status",
  label: "Status",
  widget: "select",
  options: ["draft", "published"],
};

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
    expect(compiledStyles).toContain("margin-left:14px");
    expect(compiledStyles).toContain(
      "[data-studio-save-bar]:has(> [data-studio-status])",
    );
    expect(compiledStyles).toContain("-webkit-line-clamp:2");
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
          field: "tags",
          variant: "tag-suggest",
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

describe("TypeSwitcher", () => {
  const allCapabilities: EntityTypeInfo["capabilities"] = {
    canRead: true,
    canCreate: true,
    canUpdate: true,
    canDelete: true,
    canExtract: true,
    canPublish: true,
    canAssist: true,
  };
  const types: EntityTypeInfo[] = [
    {
      entityType: "post",
      classification: "content",
      label: "Posts",
      singularLabel: "Post",
      isSingleton: false,
      hasBody: true,
      count: 12,
      hierarchy: studioTypeHierarchy("post"),
      capabilities: allCapabilities,
    },
    {
      entityType: "site-info",
      classification: "system",
      label: "Site Info",
      singularLabel: "Site Info",
      isSingleton: true,
      hasBody: false,
      count: 1,
      hierarchy: studioTypeHierarchy("site-info"),
      capabilities: allCapabilities,
    },
  ];

  it("renders one entry per type and marks the active one", () => {
    const html = renderToStaticMarkup(
      createElement(TypeSwitcher, {
        types,
        active: "post",
        onSelect: () => {},
      }),
    );
    expect(html).toContain("Library");
    expect(html).not.toContain("Content");
    expect(html).toContain("Posts");
    expect(html).toContain("Brain");
    // The section and its active destination both carry location state.
    expect(html.match(/class="[^"]*active/g)).toHaveLength(2);
  });

  it("validates phone context-picker values before navigation", () => {
    expect(studioMobileSelection("type:post")).toEqual({
      kind: "type",
      id: "post",
    });
    expect(studioMobileSelection("workspace:admin:administration")).toEqual({
      kind: "workspace",
      id: "admin:administration",
    });
    expect(studioMobileSelection("workspace:")).toBeNull();
    expect(studioMobileSelection("https://example.com")).toBeNull();
  });

  it("puts the sections in a phone tab bar, marking and lighting the current one", () => {
    const administration: StudioWorkspaceInfo = {
      id: "admin:administration",
      section: "brain",
      pluginId: "admin",
      label: "Administration",
      rendererName: "DeclarativeOperatorWorkspace",
      priority: 10,
      permission: "admin",
      entityTypes: [],
    };
    const html = renderToStaticMarkup(
      createElement(TypeSwitcher, {
        types,
        active: null,
        onSelect: () => {},
        workspaces: [administration],
        activeWorkspace: administration.id,
        workspaceBadges: { [administration.id]: 2 },
        onSelectWorkspace: () => {},
      }),
    );

    expect(html).toContain('aria-label="Studio sections"');
    expect(html).not.toContain('aria-label="Browse Studio"');
    // Brain holds the open page, lit by what needs the person in it.
    expect(html).toMatch(/aria-current="page"[^>]*data-studio-tab="brain"/);
    expect(html).toContain('aria-label="Brain, 2 need you"');
    expect(html).not.toContain('<select aria-hidden="true"');
  });

  it("keeps Account out of the rail even while its workspace is active", () => {
    const accountWorkspace: StudioWorkspaceInfo = {
      id: "studio:account",
      section: "brain",
      pluginId: "studio",
      label: "Account",
      rendererName: "StudioAccountWorkspace",
      priority: 0,
      permission: "public",
      entityTypes: [],
    };
    const html = renderToStaticMarkup(
      createElement(TypeSwitcher, {
        types: [],
        active: null,
        onSelect: () => {},
        workspaces: [accountWorkspace],
        activeWorkspace: accountWorkspace.id,
        onSelectWorkspace: () => {},
      }),
    );

    expect(html).not.toContain("Account");
    expect(html).not.toContain("Access");
    expect(html).toContain('data-leaf-open="false"');
    expect(html).not.toContain('aria-pressed="true"');
    expect(html).not.toContain("studio-leaf-rail");
  });

  it("opens Home at its page, listing Home's other pages under it", () => {
    const overview: StudioWorkspaceInfo = {
      id: "studio:overview",
      section: "home",
      pluginId: "studio",
      label: "Overview",
      rendererName: "DeclarativeOperatorWorkspace",
      priority: 100,
      permission: "trusted",
      entityTypes: [],
    };
    const administration: StudioWorkspaceInfo = {
      id: "admin:administration",
      section: "brain",
      pluginId: "admin",
      label: "Administration",
      rendererName: "DeclarativeOperatorWorkspace",
      priority: 10,
      permission: "admin",
      entityTypes: [],
    };
    const html = renderToStaticMarkup(
      createElement(TypeSwitcher, {
        types: [],
        active: null,
        onSelect: () => {},
        workspaces: [administration, overview],
        activeWorkspace: overview.id,
        onSelectWorkspace: () => {},
      }),
    );

    expect(html).toContain('aria-label="Home"');
    // Home has no other page here, so nothing is listed under it.
    expect(html).not.toContain(">Overview<");
    expect(html).not.toContain("00 / operator home");
    expect(html.indexOf('aria-label="Home"')).toBeLessThan(
      html.indexOf('aria-label="Brain"'),
    );
    // Administration is a page in Brain, not a section of its own.
    expect(html).not.toContain('aria-label="Administration"');
  });

  it("shows registered workflow destinations and their attention badges", () => {
    const workspace: StudioWorkspaceInfo = {
      id: "publishing",
      section: "publish",
      pluginId: "content-pipeline",
      label: "Publishing",
      rendererName: "DeclarativeOperatorWorkspace",
      priority: 40,
      permission: "trusted",
      entityTypes: ["post"],
    };
    const withWorkspace = renderToStaticMarkup(
      createElement(TypeSwitcher, {
        types,
        active: null,
        onSelect: () => {},
        workspaces: [workspace],
        activeWorkspace: "publishing",
        workspaceBadges: { publishing: 2 },
        onSelectWorkspace: () => {},
      }),
    );
    const withoutWorkspace = renderToStaticMarkup(
      createElement(TypeSwitcher, {
        types,
        active: "post",
        onSelect: () => {},
      }),
    );

    expect(withWorkspace).toContain('aria-label="Publish"');
    expect(withWorkspace).toContain('aria-label="Publish destinations"');
    expect(withWorkspace).toContain("Publishing");
    expect(withWorkspace).toContain(">2<");
    expect(withoutWorkspace).not.toContain('aria-label="Publish"');
    expect(withoutWorkspace).not.toContain("Account");
    expect(withoutWorkspace).not.toContain("Publishing");
  });

  it("groups brain machinery under Brain instead of flooding Content", () => {
    const machinery: EntityTypeInfo[] = [
      {
        entityType: "prompt",
        classification: "system",
        label: "Prompts",
        singularLabel: "Prompt",
        isSingleton: false,
        hasBody: true,
        count: 16,
        hierarchy: studioTypeHierarchy("prompt"),
        capabilities: allCapabilities,
      },
      {
        entityType: "agent",
        classification: "system",
        label: "Agents",
        singularLabel: "Agent",
        isSingleton: false,
        hasBody: false,
        count: 2,
        hierarchy: studioTypeHierarchy("agent"),
        capabilities: allCapabilities,
      },
      {
        entityType: "brain-character",
        classification: "system",
        label: "Brain Characters",
        singularLabel: "Brain Character",
        isSingleton: true,
        hasBody: true,
        count: 1,
        hierarchy: studioTypeHierarchy("brain-character"),
        capabilities: allCapabilities,
      },
      {
        entityType: "style-guide",
        classification: "system",
        label: "Style Guide",
        singularLabel: "Style Guide",
        isSingleton: true,
        hasBody: true,
        count: 1,
        hierarchy: studioTypeHierarchy("style-guide"),
        capabilities: allCapabilities,
      },
    ];
    const html = renderToStaticMarkup(
      createElement(TypeSwitcher, {
        types: [...types, ...machinery],
        active: "prompt",
        onSelect: () => {},
      }),
    );

    expect(html).toContain('aria-label="Brain destinations"');
    expect(html).not.toContain("03 / machinery");
    for (const label of ["Site Info", "Prompts", "Agents", "Style Guide"]) {
      expect(html.lastIndexOf(label)).toBeGreaterThan(
        html.indexOf('aria-label="Brain destinations"'),
      );
    }
  });
});

function renderCapabilityView(
  capabilities: EntityTypeInfo["capabilities"],
  mode: "browse" | "edit" | "create",
  page: {
    offset?: number;
    limit?: number;
    total?: number;
    readError?: string;
    query?: Partial<StudioCollectionQuery>;
    dirty?: boolean;
    hasBody?: boolean;
    entityType?: string;
    entity?: Partial<EntityDetail>;
    format?: TypeSchema["format"];
    folders?: StudioAppViewProps["folders"];
    singleton?: boolean;
    fields?: FieldDescriptor[];
    frontmatter?: Record<string, unknown>;
    groupings?: StudioAppViewProps["groupings"];
    askOpen?: boolean;
    segment?: string;
    mobilePane?: StudioAppViewProps["mobilePane"];
    site?: boolean;
  } = {},
): string {
  const entityType = page.entityType ?? "post";
  const entity: EntityDetail = {
    id: "post-1",
    entityType,
    frontmatter: page.frontmatter ?? { title: "Post one", status: "draft" },
    body: "Post body",
    contentHash: "post-1-hash",
    created: "2026-07-01T00:00:00.000Z",
    updated: "2026-07-01T00:00:00.000Z",
    ...page.entity,
  };
  const schema: TypeSchema = {
    entityType,
    format: page.format ?? "frontmatter",
    isSingleton: page.singleton ?? false,
    hasBody: page.hasBody ?? true,
    fields: page.fields ?? [stringField],
  };
  const type: EntityTypeInfo = {
    entityType,
    classification: "content",
    label: entityType === "site-content" ? "Site content" : "Posts",
    singularLabel: entityType === "site-content" ? "Site content" : "Post",
    isSingleton: page.singleton ?? false,
    hasBody: page.hasBody ?? true,
    count: page.total ?? 1,
    hierarchy: studioTypeHierarchy(entityType),
    capabilities,
  };
  const props: StudioAppViewProps = {
    ...(page.groupings && { groupings: page.groupings }),
    activeWorkspaceId: null,
    readError: page.readError ?? null,
    onRetryRead: () => {},
    types: [type],
    workspaces: [
      ...(page.site
        ? [
            {
              id: "site-builder:site",
              label: "Site",
              section: "publish",
              pluginId: "site-builder",
              rendererName: "DeclarativeOperatorWorkspace",
              priority: 50,
              permission: "trusted",
              entityTypes: [],
            } satisfies StudioAppViewProps["workspaces"][number],
          ]
        : []),
      {
        id: "publishing",
        section: "publish",
        pluginId: "content-pipeline",
        label: "Publishing",
        rendererName: "DeclarativeOperatorWorkspace",
        priority: 40,
        permission: "trusted",
        entityTypes: ["post"],
        lifecycle: {
          field: "status",
          initial: "draft",
          states: [
            { id: "draft", label: "Draft" },
            { id: "published", label: "Published" },
          ],
          steps: [
            {
              action: "queue",
              label: "Add to queue",
              from: ["draft"],
              to: "draft",
            },
            {
              action: "publish",
              label: "Publish now",
              from: ["draft"],
              to: "published",
            },
          ],
        },
      },
    ],
    workspaceError: null,
    declarativeWorkspaceData: null,
    workspaceQuery: { offset: 0, limit: 50 },
    entityType,
    entities: page.total === 0 ? [] : [entity],
    folders: page.folders ?? [],
    collectionPath: "/studio/entities/post",
    selectFolder: () => {},
    creationDestination: { data: null, pending: false, error: null },
    entityOffset: page.offset ?? 0,
    entityLimit: page.limit ?? 10,
    entityTotal: page.total ?? 1,
    collectionQuery: studioCollectionQuerySchema.parse({
      offset: page.offset,
      limit: page.limit,
      ...page.query,
    }),
    onCollectionQueryChange: () => {},
    entityListLoading: false,
    schema,
    editor: {
      mode:
        mode === "edit"
          ? { kind: "edit", entity }
          : mode === "create" && page.segment !== undefined
            ? { kind: mode, segment: page.segment }
            : { kind: mode },
      draft: entity.frontmatter,
      body: entity.body,
      save: { kind: "idle" },
      deleteOpen: false,
    },
    fieldAssistState: { kind: "idle" },
    bodyMode: "write",
    mobilePane: page.mobilePane ?? "details",
    syncStatus: null,
    baselineCommit: null,
    agentTargets: [],
    ask: {
      chatApiPath: "/api/chat",
      draftStore: new StudioChatDraftStore(),
      open: page.askOpen ?? false,
      setOpen: () => {},
      selection: null,
      setSelection: () => {},
      setRecord: () => {},
      openInChat: () => {},
    },
    deleting: false,
    hasUnsavedChanges: page.dirty ?? false,
    navigationBlocked: false,
    dispatchEditor: () => {},
    setFieldAssistState: () => {},
    setBodyMode: () => {},
    setMobilePane: () => {},
    backToList: () => {},
    selectEntityType: () => {},
    selectWorkspace: () => {},
    changeEntityPage: () => {},
    openWorkspaceEntity: () => {},
    openWorkspaceLaunch: () => {},
    performLifecycleStep: successfulLifecycleStep,
    performDeclarativeAction: async () => ({}),
    onWorkspaceQueryChange: () => {},
    startCreate: () => {},
    openEntity: () => {},
    runFieldAssist: () => {},
    applyFieldAssist: () => {},
    save: () => {},
    remove: () => {},
    onNavigationReset: () => {},
    onNavigationProceed: () => {},
  };
  return renderToStaticMarkup(createElement(StudioAppView, props));
}

it("blocks pristine singleton creation, not existing document no-op saves", () => {
  for (const mode of ["create", "edit"] as const) {
    for (const singleton of [true, false]) {
      for (const dirty of [true, false]) {
        const browser = new Window();
        browser.document.body.innerHTML = renderCapabilityView(
          {
            canRead: true,
            canCreate: true,
            canUpdate: true,
            canDelete: true,
            canExtract: false,
            canPublish: false,
            canAssist: false,
          },
          mode,
          { singleton, dirty, hasBody: false },
        );
        const save = browser.document.querySelector(".studio-editor-head-save");
        expect(save).not.toBeNull();
        expect(save?.hasAttribute("disabled")).toBe(
          mode === "create" && singleton && !dirty,
        );
        browser.close();
      }
    }
  }
});

it("offers AI suggestions only for groups editors may type into", () => {
  const list = (name: string, label: string): FieldDescriptor => ({
    name,
    label,
    widget: "list",
    required: false,
    field: { name: "value", label: "Value", widget: "string" },
  });
  const html = renderCapabilityView(
    {
      canRead: true,
      canCreate: true,
      canUpdate: true,
      canDelete: true,
      canExtract: false,
      canPublish: false,
      canAssist: true,
    },
    "edit",
    {
      fields: [list("clients", "Clients"), list("areas", "Areas")],
      frontmatter: { clients: ["Acme"], areas: ["Field notes"] },
      groupings: {
        items: [
          {
            key: "clients",
            label: "Clients",
            field: "clients",
            types: ["post"],
            rules: { multiple: false, values: ["Acme", "Beta"] },
          },
          { key: "areas", label: "Areas", field: "areas", types: ["post"] },
        ],
        active: null,
        onSelect: () => {},
      },
    },
  );
  // A model never sees the closed list, so it could only propose values
  // the save would refuse.
  expect(html).not.toContain("Suggest clients");
  expect(html).toContain("Suggest areas");
});

it("withholds assist from closed lists on system-designed documents too", () => {
  const list = (name: string, label: string): FieldDescriptor => ({
    name,
    label,
    widget: "list",
    required: false,
    field: { name: "value", label: "Value", widget: "string" },
  });
  const html = renderCapabilityView(
    {
      canRead: true,
      canCreate: true,
      canUpdate: true,
      canDelete: true,
      canExtract: false,
      canPublish: false,
      canAssist: true,
    },
    "edit",
    {
      entityType: "playbook",
      fields: [list("clients", "Clients"), list("areas", "Areas")],
      frontmatter: { clients: ["Acme"], areas: ["Field notes"] },
      groupings: {
        items: [
          {
            key: "clients",
            label: "Clients",
            field: "clients",
            types: ["playbook"],
            rules: { multiple: false, values: ["Acme", "Beta"] },
          },
          { key: "areas", label: "Areas", field: "areas", types: ["playbook"] },
        ],
        active: null,
        onSelect: () => {},
      },
    },
  );
  // A model never sees the closed list, so it could only propose values
  // the save would refuse.
  expect(html).not.toContain("Suggest clients");
  expect(html).toContain("Suggest areas");
});

it("uses page terminology throughout site-content collection navigation", () => {
  const window = new Window();
  try {
    window.document.body.innerHTML = renderCapabilityView(
      {
        canRead: true,
        canCreate: false,
        canUpdate: false,
        canDelete: false,
        canExtract: false,
        canPublish: false,
        canAssist: false,
      },
      "browse",
      {
        entityType: "site-content",
        query: { prefix: ["about"] },
        folders: [
          { name: "team", path: ["about", "team"], descendantCount: 3 },
        ],
      },
    );
    expect(
      window.document.querySelector('[aria-label="Pages"]'),
    ).not.toBeNull();
    expect(
      window.document.querySelector('[aria-label="Page trail"]'),
    ).not.toBeNull();
    expect(window.document.body.textContent).toContain("1 page");
    expect(window.document.body.textContent).toContain("This page");
    expect(window.document.body.textContent.toLowerCase()).not.toContain(
      "folder",
    );
  } finally {
    window.close();
  }
});

it("offers an explicit editor-header return control, including read-only records, but not singletons", () => {
  const window = new Window();
  try {
    for (const singleton of [false, true]) {
      window.document.body.innerHTML = renderCapabilityView(
        {
          canRead: true,
          canCreate: false,
          canUpdate: false,
          canDelete: false,
          canExtract: false,
          canPublish: false,
          canAssist: false,
        },
        "edit",
        { entityType: "site-content", singleton },
      );
      const back = window.document.querySelector(
        '[data-studio-page-head] button[aria-label="Back to Site content"]',
      );
      expect(back !== null).toBe(!singleton);
      if (back) {
        expect(back.textContent).toContain("Back to Site content");
        expect(back.getAttribute("type")).toBe("button");
      }
    }
  } finally {
    window.close();
  }
});

it("uses the structured leaf as a folder row fallback without changing titles or identity", () => {
  const cases: Array<{ entity: Partial<EntityDetail>; label: string }> = [
    { entity: {}, label: "highlights" },
    {
      entity: { displayTitle: "Projected highlights" },
      label: "Projected highlights",
    },
    {
      entity: { frontmatter: { title: "Authored highlights" } },
      label: "Authored highlights",
    },
    {
      entity: { id: "about:high%3Alights", path: ["about", "high:lights"] },
      label: "high:lights",
    },
    { entity: { id: "about:", path: ["about", ""] }, label: "about:" },
  ];
  const window = new Window();
  try {
    for (const { entity: overrides, label } of cases) {
      const entity: Partial<EntityDetail> = {
        id: "about:highlights",
        path: ["about", "highlights"],
        frontmatter: {},
        ...overrides,
      };
      window.document.body.innerHTML = renderCapabilityView(
        {
          canRead: true,
          canCreate: false,
          canUpdate: false,
          canDelete: false,
          canExtract: false,
          canPublish: false,
          canAssist: false,
        },
        "browse",
        { entityType: "site-content", query: { prefix: ["about"] }, entity },
      );
      const title = window.document.querySelector(
        "[data-studio-record] [title]",
      );
      expect(title?.textContent).toBe(label);
      expect(title?.getAttribute("title")).toBe(entity.id);
    }
  } finally {
    window.close();
  }
});

it("offers note creation only at the collection root, not in historical folders", () => {
  const window = new Window();
  try {
    for (const nested of [false, true]) {
      window.document.body.innerHTML = renderCapabilityView(
        {
          canRead: true,
          canCreate: true,
          canUpdate: true,
          canDelete: false,
          canExtract: false,
          canPublish: false,
          canAssist: false,
        },
        "browse",
        { entityType: "note", query: { prefix: nested ? ["book"] : null } },
      );
      const action = window.document.querySelector("[data-studio-library-new]");
      expect(action).not.toBeNull();
      expect(action?.hasAttribute("disabled")).toBe(nested);
    }
  } finally {
    window.close();
  }
});

it("labels a folder's direct count as entries here, not a collection total", () => {
  const html = renderCapabilityView(
    {
      canRead: true,
      canCreate: false,
      canUpdate: false,
      canDelete: false,
      canExtract: false,
      canPublish: false,
      canAssist: false,
    },
    "browse",
    { query: { prefix: ["book"] } },
  );
  expect(html).toContain("1 entry here");
});

it("keeps the collection row's bottom rule after StyleX composition", async () => {
  const window = new Window();
  try {
    const doc = window.document;
    doc.head.innerHTML = `<style>:root{--console-rule-strong:black}${compiledStyles}</style>`;
    doc.body.innerHTML = renderCapabilityView(
      {
        canRead: true,
        canCreate: false,
        canUpdate: false,
        canDelete: false,
        canExtract: false,
        canPublish: false,
        canAssist: false,
      },
      "browse",
    );
    const row = doc.querySelector("[data-studio-record]");
    if (!row) throw new Error("Missing collection entry");
    expect(window.getComputedStyle(row).borderBottomWidth).toBe("1px");
    expect(window.getComputedStyle(row).borderBottomStyle).toBe("solid");
  } finally {
    await window.happyDOM.close();
  }
});

it.each([1440, 390])(
  "puts creation destination before editor panes at %spx",
  async (width) => {
    const window = new Window({ width });
    try {
      const doc = window.document;
      doc.head.innerHTML = `<style>${compiledStyles}</style>`;
      doc.body.innerHTML = renderToStaticMarkup(
        <StudioCreationLayout active>
          <div {...stylex.props(hierarchyStyles.destinationFrame)}>
            <StudioFolderTrail
              collectionLabel="Notes"
              collectionPath="/studio/entities/note"
              query={studioCollectionQuerySchema.parse({ prefix: ["book"] })}
              onNavigate={() => {}}
            />
          </div>
        </StudioCreationLayout>,
      );
      const layout = doc.querySelector("[data-studio-creation-layout]");
      const destination = layout?.firstElementChild;
      if (!layout || !destination) throw new Error("Missing creation layout");
      expect(window.getComputedStyle(layout).gridRow).toBe("2");
      expect(window.getComputedStyle(destination).gridRow).toBe("1");
      const crumb = destination.querySelector('[aria-current="page"]');
      if (!crumb) throw new Error("Missing folder chip");
      if (width === 390)
        expect(window.getComputedStyle(crumb).borderTopWidth).toBe("1px");
      expect(
        renderToStaticMarkup(
          <StudioCreationLayout active={false}>
            <span>Body</span>
          </StudioCreationLayout>,
        ),
      ).toBe("<span>Body</span>");
      doc.body.innerHTML = renderCapabilityView(
        {
          canRead: true,
          canCreate: true,
          canUpdate: true,
          canDelete: false,
          canExtract: false,
          canPublish: false,
          canAssist: false,
        },
        "browse",
      );
      // On a phone the action moves to the top bar; the head drops its own.
      const headAction = doc
        .querySelector("[data-studio-library-new]")
        ?.closest("[data-studio-primary-action]");
      if (!headAction) throw new Error("Missing collection head action");
      expect(window.getComputedStyle(headAction).display === "none").toBe(
        width === 390,
      );
    } finally {
      await window.happyDOM.close();
    }
  },
);

describe("bodyless entity editor layout", () => {
  for (const width of [1440, 768, 390]) {
    for (const hasBody of [false, true]) {
      it(`uses the available form width at ${width}px with hasBody=${hasBody}`, async () => {
        const window = new Window({ width });
        try {
          const doc = window.document;
          doc.head.innerHTML = `<style>:root{--console-rule-strong:black}${compiledStyles}</style>`;
          doc.body.innerHTML = renderCapabilityView(
            {
              canRead: true,
              canCreate: false,
              canUpdate: false,
              canDelete: false,
              canExtract: false,
              canPublish: false,
              canAssist: false,
            },
            "edit",
            // Beside a body the title is the heading; Summary stays a field.
            { hasBody, fields: [stringField, textField] },
          );
          const properties = doc.querySelector(
            "[data-studio-editor] [data-studio-properties]",
          );
          if (!properties) throw new Error("Missing Properties form");
          // Beside a document Properties are its inspector, on the right; a
          // phone stacks them; a bodyless record uses the whole width.
          expect(window.getComputedStyle(properties).gridColumn).toBe(
            !hasBody ? "1 / -1" : width <= 640 ? "1" : "2",
          );
          expect(properties.querySelector("fieldset")?.disabled).toBe(true);
          expect(properties.querySelector("input, textarea")).not.toBeNull();
          expect(
            doc.querySelector("[data-studio-editor] section") !== null,
          ).toBe(hasBody);
          if (!hasBody) {
            expect(window.getComputedStyle(properties).borderLeftWidth).toBe(
              "0px",
            );
            expect(doc.body.textContent).not.toContain("This type has no body");
          }
          expect(doc.querySelector(".studio-editor-head-save") !== null).toBe(
            hasBody,
          );
        } finally {
          await window.happyDOM.close();
        }
      });
    }
  }
});

describe("System editor presentation", () => {
  const readonlyCapabilities = {
    canRead: true,
    canCreate: false,
    canUpdate: false,
    canDelete: false,
    canExtract: false,
    canPublish: false,
    canAssist: false,
  };
  for (const width of [1440, 768, 390]) {
    for (const [entityType, presentation] of [
      ["anchor-profile", "form"],
      ["brain-character", "form"],
      ["style-guide", "form"],
      ["site-info", "form"],
      ["agent", "form"],
      ["prompt", "document"],
      ["skill", "document"],
      ["playbook", "document"],
      ["swot", "document"],
      ["post", "split"],
    ] satisfies Array<[string, string]>) {
      it(`renders ${entityType} as ${presentation} at ${width}px without dropping body or permissions`, async () => {
        const window = new Window({ width });
        try {
          const doc = window.document;
          doc.head.innerHTML = `<style>${compiledStyles}</style>`;
          doc.body.innerHTML = renderCapabilityView(
            readonlyCapabilities,
            "edit",
            { entityType, hasBody: true },
          );
          const editor = doc.querySelector("[data-studio-editor]");
          expect(editor?.getAttribute("data-editor-presentation")).toBe(
            presentation,
          );
          expect(editor?.querySelector("fieldset")?.disabled).toBe(true);
          expect(editor?.textContent).toContain("Post body");
          if (presentation !== "split") {
            expect(doc.querySelector(".studio-mobile-tabs")).toBeNull();
            expect(doc.querySelector(".studio-editor-head-save")).toBeNull();
            const content = editor?.querySelector(
              "[data-studio-editor-content]",
            );
            if (!content) throw new Error("Missing scroll owner");
            expect(window.getComputedStyle(content).overflowY).toBe("auto");
            expect(window.getComputedStyle(content).gridRow).toBe("2");
            // The plain Markdown is one quiet step away at every width.
            const toggle = editor?.querySelector("[data-markdown-toggle]");
            if (!toggle) throw new Error("Missing Markdown toggle");
            expect(window.getComputedStyle(toggle).display).not.toBe("none");
          }
          const disclosure = editor?.querySelector(
            "details[data-studio-properties]",
          );
          expect(!!disclosure).toBe(presentation === "document");
          if (disclosure) expect(disclosure.hasAttribute("open")).toBe(false);
        } finally {
          await window.happyDOM.close();
        }
      });
    }
  }
});

it("keeps exact timestamps in semantic Library and System collection metadata", async () => {
  const window = new Window();
  try {
    for (const entityType of ["post", "prompt"]) {
      window.document.body.innerHTML = renderCapabilityView(
        {
          canRead: true,
          canCreate: false,
          canUpdate: false,
          canDelete: false,
          canPublish: false,
          canExtract: false,
          canAssist: false,
        },
        "browse",
        { entityType },
      );
      const time = window.document.querySelector("[data-studio-record] time");
      expect(time?.getAttribute("datetime")).toBe("2026-07-01T00:00:00.000Z");
      expect(time?.getAttribute("title")).toBe("2026-07-01T00:00:00.000Z");
      expect(time?.textContent).toBeTruthy();
    }
  } finally {
    await window.happyDOM.close();
  }
});

describe("System mockup alignment", () => {
  const capabilities = {
    canRead: true,
    canCreate: true,
    canUpdate: true,
    canDelete: false,
    canExtract: false,
    canPublish: false,
    canAssist: false,
  };
  for (const [entityType, heading] of [
    ["anchor-profile", "Story"],
    ["style-guide", "Guidance"],
    ["prompt", "Instructions"],
    ["skill", "Capability notes"],
    ["playbook", "Procedure"],
    ["swot", "Analysis"],
    ["agent", "Profile and capabilities"],
  ] satisfies Array<[string, string]>) {
    it(`names the supported ${entityType} body and explains its purpose`, () => {
      const html = renderCapabilityView(capabilities, "edit", { entityType });
      expect(html).toContain(`>${heading}</h2>`);
      expect(html).toContain("data-studio-system-intro");
      expect(html).toContain('data-editor="codemirror6"');
    });
  }
  for (const width of [1440, 768, 390]) {
    it(`renders real Style guide schema groups and usable fields at ${width}px`, async () => {
      const window = new Window({ width });
      try {
        const fields = Object.entries(styleGuideFrontmatterSchema.shape).map(
          ([name, schema]) => zodFieldToStudioWidget(name, schema),
        );
        window.document.head.innerHTML = `<style>${compiledStyles}</style>`;
        window.document.body.innerHTML = renderCapabilityView(
          capabilities,
          "edit",
          {
            entityType: "style-guide",
            fields,
            frontmatter: {
              name: "Editorial style",
              messaging: { positioning: "Evidence first" },
              voice: { summary: "Clear and candid", traits: ["Precise"] },
              visual: { artDirection: "Editorial" },
            },
          },
        );
        const form = window.document.querySelector(
          "[data-studio-system-fields]",
        );
        expect(form).not.toBeNull();
        for (const name of ["Messaging", "Voice", "Visual"])
          expect(form?.textContent).toContain(name);
        expect(
          form?.querySelector('[data-studio-field="structured"]'),
        ).toBeNull();
        expect(
          [...window.document.querySelectorAll("textarea")].some(
            (input) => input.value === "Clear and candid" && !input.disabled,
          ),
        ).toBe(true);
        const grid = form?.querySelector("[data-studio-system-grid]");
        if (!grid) throw new Error("Missing field grid");
        expect(window.getComputedStyle(grid).gridTemplateColumns).toBe(
          width > 1000 ? "minmax(0,1fr) minmax(0,1fr)" : "minmax(0,1fr)",
        );
      } finally {
        await window.happyDOM.close();
      }
    });
  }
  it("keeps System collections contextual and does not advertise denied creation", () => {
    const html = renderCapabilityView(
      { ...capabilities, canCreate: false },
      "browse",
      { entityType: "agent" },
    );
    expect(html).toContain("data-studio-system-intro");
    expect(html).toContain("Post one");
    expect(html).not.toContain("New agent");
    // One page of agents: the heading counts them, so there is no pager.
    expect(html).not.toContain("pagination");
  });
  it("presents a list of groups as items to open and edit, not disabled JSON", () => {
    const html = renderCapabilityView(capabilities, "edit", {
      entityType: "anchor-profile",
      fields: [
        {
          name: "socialLinks",
          label: "Social links",
          widget: "list",
          required: false,
          fields: [{ name: "url", label: "URL", widget: "string" }],
        },
      ],
      frontmatter: { socialLinks: [{ url: "https://example.org" }] },
    });
    // Each item titled by what it holds, closed until opened; never raw
    // JSON and no longer read-only.
    expect(html).toContain("https://example.org");
    expect(html).toContain('aria-expanded="false"');
    expect(html).toContain("Add a social link");
    expect(html).not.toContain("Read-only structured field");
    expect(html).not.toContain("&quot;url&quot;");
  });
  it("omits unset optional profile fields without hiding required values or zero counts", () => {
    const html = renderCapabilityView(
      { ...capabilities, canUpdate: false },
      "edit",
      {
        entityType: "agent",
        fields: [
          { name: "name", label: "Name", widget: "text", required: true },
          {
            name: "cardUri",
            label: "Card URI",
            widget: "text",
            required: false,
          },
          {
            name: "cardFailureCount",
            label: "Failures",
            widget: "number",
            required: false,
          },
        ],
        frontmatter: { name: "Network peer", cardFailureCount: 0 },
      },
    );
    expect(html).not.toContain("Card URI");
    expect(html).toContain("Network peer");
    expect(html).toContain("Failures");
  });
  it("renders a read-only Agent as a readable profile rather than disabled inputs", () => {
    const html = renderCapabilityView(
      { ...capabilities, canUpdate: false },
      "edit",
      { entityType: "agent" },
    );
    const window = new Window();
    window.document.body.innerHTML = html;
    const properties = window.document.querySelector(
      "[data-studio-properties]",
    );
    expect(properties?.querySelector("dl")).not.toBeNull();
    expect(properties?.querySelector("input, textarea, select")).toBeNull();
    expect(properties?.textContent).toContain("Post one");
    expect(html).not.toContain("Save changes");
    window.close();
  });
});

describe("document action emphasis", () => {
  it.each([false, true])(
    "keeps clean saves available and emphasizes dirty=%s",
    (dirty) => {
      const html = renderCapabilityView(
        {
          canRead: true,
          canCreate: true,
          canUpdate: true,
          canDelete: true,
          canExtract: true,
          canPublish: true,
          canAssist: true,
        },
        "edit",
        { dirty },
      );
      const save = html.match(/<button[^>]*studio-editor-head-save[^>]*>/)?.[0];
      expect(save).toContain(`data-variant="${dirty ? "default" : "outline"}"`);
      expect(save).not.toContain("disabled");
    },
  );
});

describe("saving drafts and published entries", () => {
  const all = {
    canRead: true,
    canCreate: true,
    canUpdate: true,
    canDelete: true,
    canExtract: true,
    canPublish: true,
    canAssist: true,
  };
  const status: FieldDescriptor = {
    name: "status",
    label: "Status",
    widget: "select",
    options: ["draft", "published"],
  };
  const render = (
    state: "draft" | "published",
    dirty: boolean,
    site = false,
  ): string =>
    renderCapabilityView(all, "edit", {
      dirty,
      site,
      fields: [stringField, status],
      frontmatter: { title: "Post one", status: state },
    });

  it("shows a draft's save state where other entries have Save changes", () => {
    const clean = render("draft", false);
    expect(clean).toContain("studio-editor-head-save-status");
    expect(clean).toContain(">Saved<");
    expect(clean).not.toMatch(/<button[^>]*studio-editor-head-save[ "]/);
    expect(render("draft", true)).toContain(">Unsaved changes<");
  });

  it("offers a separate website step only for a saved published post with Site access", () => {
    const published = render("published", false, true);
    expect(published).toContain("The website updates separately.");
    expect(published).toContain(">Open Site</button>");
    expect(render("draft", false, true)).not.toContain(">Open Site</button>");
    expect(render("published", true, true)).not.toContain(
      ">Open Site</button>",
    );
    expect(render("published", false)).not.toContain(">Open Site</button>");
  });

  it("names a published entry's save for what it does", () => {
    const html = render("published", true);
    expect(html.replace(/<[^>]+>/g, "")).toContain("Publish changes");
    expect(html).not.toContain("studio-editor-head-save-status");
  });
});

describe("capability-aware Studio controls", () => {
  const deniedCapabilities: EntityTypeInfo["capabilities"] = {
    canRead: true,
    canCreate: false,
    canUpdate: false,
    canDelete: false,
    canExtract: false,
    canPublish: false,
    canAssist: false,
  };
  it.each(["note", "post"])(
    "leaves the new %s writing area clear until Details opens",
    async (entityType) => {
      const browser = new Window({ width: 390 });
      try {
        const doc = browser.document;
        doc.head.innerHTML = `<style>${compiledStyles}</style>`;
        for (const mobilePane of ["write", "details"] as const) {
          doc.body.innerHTML = renderCapabilityView(
            allowedCapabilities,
            "create",
            {
              entityType,
              segment: "",
              mobilePane,
            },
          );
          const inspector = doc.querySelector(
            "[data-studio-creation-layout] [data-studio-properties]",
          );
          if (!inspector) throw new Error("Missing new-entry inspector");
          expect(browser.getComputedStyle(inspector).display === "none").toBe(
            mobilePane !== "details",
          );
        }
      } finally {
        await browser.happyDOM.close();
      }
    },
  );

  const allowedCapabilities: EntityTypeInfo["capabilities"] = {
    canRead: true,
    canCreate: true,
    canUpdate: true,
    canDelete: true,
    canExtract: true,
    canPublish: true,
    canAssist: true,
  };

  it("disables creation and suppresses denied edit capabilities", () => {
    const browse = renderCapabilityView(deniedCapabilities, "browse");
    const edit = renderCapabilityView(deniedCapabilities, "edit");

    expect(browse).toContain('data-studio-page-head="true"');
    expect(browse).toContain("1 entry");
    expect(edit).toContain('data-studio-page-head="true"');
    expect(edit).toContain("Post one");
    expect(browse).toMatch(
      /<button(?=[^>]*aria-label="New post")[^>]*disabled=""[^>]*>/,
    );
    expect(edit).toMatch(/<fieldset[^>]*disabled=""/);
    expect(edit).toMatch(
      /<button[^>]*(?:studio-editor-head-save[^>]*disabled|disabled[^>]*studio-editor-head-save)/,
    );
    expect(edit).not.toContain("studio-editor-phone-save");
    expect(edit).not.toContain(">Delete<");
    // Reading it is enough to talk about it.
    expect(edit).toContain('data-studio-ask-toggle="head"');
    expect(edit).not.toContain("Add to queue");
  });

  it("keeps a raw note's audience visible and counts the writing, not YAML", () => {
    const window = new Window();
    try {
      const doc = window.document;
      const note = {
        entityType: "note",
        format: "raw" as const,
        fields: [],
        frontmatter: { visibility: "restricted" },
        entity: {
          displayTitle: "Harbor",
          body: "---\nvisibility: restricted\n---\n# Harbor\n\nMeet at noon.",
        },
      };
      doc.body.innerHTML = renderCapabilityView(
        allowedCapabilities,
        "edit",
        note,
      );
      expect(
        doc.querySelector("[data-studio-page-head]")?.textContent,
      ).toContain("Restricted · Admins only");
      expect(doc.querySelector("[data-body-mode]")?.textContent).toContain(
        "4 words",
      );
      doc.body.innerHTML = renderCapabilityView(
        { ...allowedCapabilities, canUpdate: false },
        "edit",
        note,
      );
      const preview = doc.querySelector("[data-studio-preview]");
      expect(preview?.textContent).toBe("Meet at noon.");
      expect(doc.querySelector("[data-studio-page-head] h1")?.textContent).toBe(
        "Harbor",
      );
    } finally {
      void window.happyDOM.close();
    }
  });

  it("edits a document's title as its heading, not as a Properties field", () => {
    const window = new Window();
    try {
      const doc = window.document;
      doc.body.innerHTML = renderCapabilityView(allowedCapabilities, "edit");
      const heading = doc.querySelector("[data-studio-page-head] h1");
      const title = heading?.querySelector('textarea[name="title"]');
      expect(title?.getAttribute("aria-label")).toBe("Title");
      expect(title?.textContent).toBe("Post one");
      expect(
        doc.querySelector('[data-studio-properties] [name="title"]'),
      ).toBeNull();
      // A record that cannot be edited keeps a plain heading.
      doc.body.innerHTML = renderCapabilityView(
        { ...allowedCapabilities, canUpdate: false },
        "edit",
      );
      expect(
        doc.querySelector("[data-studio-page-head] h1 textarea"),
      ).toBeNull();
      expect(doc.querySelector("[data-studio-page-head] h1")?.textContent).toBe(
        "Post one",
      );
    } finally {
      void window.happyDOM.close();
    }
  });

  it("keeps B's single Save action in the document head at every width", () => {
    const edit = renderCapabilityView(allowedCapabilities, "edit");
    expect(edit).toContain("studio-editor-head-save");
    expect(edit).toContain("Save changes");
    expect(edit).not.toContain("studio-editor-phone-save");
    expect(compiledStyles).not.toMatch(
      /\.studio-editor-head-save \{[^}]*display: none/,
    );
    // A phone switches Source and Preview by the body's tabs, and pulls
    // Details up from the bar, rather than choosing panes from a menu.
    expect(edit).not.toContain('aria-label="Editor view"');
    expect(edit).toContain("studio-details-toggle");
    expect(edit).not.toContain('class="studio-mobile-mode"');
  });

  it("puts Details away while Ask is open beside the entry", () => {
    const closed = renderCapabilityView(allowedCapabilities, "edit");
    const asking = renderCapabilityView(allowedCapabilities, "edit", {
      askOpen: true,
    });

    expect(closed).toContain('data-inspector="shown"');
    expect(asking).toContain('data-inspector="hidden"');
    expect(asking).toMatch(/studio-inspector-toggle"[^>]*aria-pressed="false"/);
  });

  it("renders controls granted by the active type capabilities", () => {
    const browse = renderCapabilityView(allowedCapabilities, "browse");
    const edit = renderCapabilityView(allowedCapabilities, "edit");

    expect(browse).not.toMatch(
      /<button(?=[^>]*aria-label="New post")[^>]*disabled=""[^>]*>/,
    );
    expect(edit).not.toContain('class="capability-fields" disabled=""');
    expect(edit).not.toMatch(
      /<button[^>]*(?:studio-editor-head-save[^>]*disabled|disabled[^>]*studio-editor-head-save)/,
    );
    // Deletion is offered beside the save, not in the footer.
    expect(edit).toContain('aria-label="More document actions"');
    expect(edit).not.toMatch(/data-studio-save-bar[^]*>Delete</);
    expect(edit).toContain("data-studio-ask-toggle");
    expect(edit).not.toContain("AI selection rewrite");
    expect(edit).toContain("Add to queue");
  });

  it("lists a system type with the same row as any other", () => {
    const html = renderCapabilityView(allowedCapabilities, "browse", {
      entityType: "prompt",
      frontmatter: { title: "Research synthesis" },
    });
    const row = html.slice(html.indexOf("data-studio-record"));
    expect(row).toMatch(/>01<\/span>/);
    expect(row).toMatch(/>Edited [^<]+<\/time>/);
    expect(row).not.toContain("→");
    expect(row).not.toMatch(/Prompts? ·/);
  });

  it("dates a row by what it means and states its own status", () => {
    const fields: FieldDescriptor[] = [
      stringField,
      {
        name: "status",
        label: "Status",
        widget: "enum",
        options: ["draft", "queued", "published"],
      },
      {
        name: "publishedAt",
        label: "Published At",
        widget: "datetime",
        column: "date",
      },
    ];
    const published = renderCapabilityView(allowedCapabilities, "browse", {
      fields,
      frontmatter: {
        title: "Post one",
        status: "published",
        publishedAt: "2025-11-20T01:00:00.000Z",
      },
    });
    expect(published).toContain(">Published</span>");
    expect(published).toContain('dateTime="2025-11-20T01:00:00.000Z"');
    // The status already says it is published; the date is the day.
    expect(published).toContain(">Nov 20, 2025</time>");
    const queued = renderCapabilityView(allowedCapabilities, "browse", {
      fields,
      frontmatter: { title: "Post one", status: "queued" },
    });
    expect(queued).toContain(">Queued</span>");
    expect(queued).toContain('dateTime="2026-07-01T00:00:00.000Z"');
    expect(queued).toMatch(/Edited [^<]+/);
    const excerpted = renderCapabilityView(allowedCapabilities, "browse", {
      fields: [
        ...fields,
        {
          name: "excerpt",
          label: "Excerpt",
          widget: "text",
          column: "excerpt",
        },
      ],
      frontmatter: {
        title: "Post one",
        status: "draft",
        excerpt: "Every reading kept, every total traceable.",
      },
    });
    // A type with a cover shows each row's thumbnail; it is decorative.
    const covered = renderCapabilityView(allowedCapabilities, "browse", {
      fields: [
        ...fields,
        {
          name: "coverImageId",
          label: "Cover Image ID",
          widget: "image",
          column: "cover",
        },
      ],
      frontmatter: { title: "Post one", coverImageId: "sensor-wall" },
    });
    expect(covered).toMatch(/data-studio-row-cover=""[^>]*aria-hidden="true"/);
    expect(
      renderCapabilityView(allowedCapabilities, "browse", { fields }),
    ).not.toContain("data-studio-row-cover");
    // A page where no entry has a cover keeps no empty thumbnail column.
    expect(
      renderCapabilityView(allowedCapabilities, "browse", {
        fields: [
          ...fields,
          {
            name: "coverImageId",
            label: "Cover Image ID",
            widget: "image",
            column: "cover",
          },
        ],
        frontmatter: { title: "Post one" },
      }),
    ).not.toContain("data-studio-row-cover");
    expect(excerpted).toMatch(
      /data-studio-row-excerpt[^>]*>Every reading kept, every total traceable\.</,
    );
  });

  it("shows how many entries a collection holds on its row", () => {
    expect(
      renderCapabilityView(allowedCapabilities, "browse", {
        entity: { members: { count: 3, label: "3 posts" } },
      }),
    ).toMatch(/data-studio-row-members=""[^>]*>3 posts</);
    expect(renderCapabilityView(allowedCapabilities, "browse")).not.toContain(
      "data-studio-row-members",
    );
  });

  it("retains collection navigation and the open document when a read fails", () => {
    for (const mode of ["browse", "edit"] as const) {
      const html = renderCapabilityView(allowedCapabilities, mode, {
        readError: "Collection unavailable",
      });
      expect(html).toContain("Collection unavailable");
      expect(html).toContain(">Retry</button>");
      expect(html).toContain("Post one");
      expect(html).toContain("Library");
    }
  });

  it("distinguishes an empty filtered collection from an empty writable collection", () => {
    const filtered = renderCapabilityView(allowedCapabilities, "browse", {
      total: 0,
      query: { q: "missing", visibility: "restricted" },
    });
    expect(filtered).toContain("No entries match these filters");
    expect(filtered).toContain("Clear search and filters");
    expect(filtered).not.toContain("start the first entry");
    expect(
      renderCapabilityView(allowedCapabilities, "browse", { total: 0 }),
    ).toContain("start the first entry");
  });

  it("paginates entity collections with the shared previous/next grammar", () => {
    const first = renderCapabilityView(allowedCapabilities, "browse", {
      limit: 1,
      total: 2,
    });
    const second = renderCapabilityView(allowedCapabilities, "browse", {
      offset: 1,
      limit: 1,
      total: 2,
    });

    expect(first).toContain('aria-label="Posts pagination"');
    expect(first.indexOf('aria-label="Posts pagination"')).toBeLessThan(
      first.indexOf('data-studio-record=""'),
    );
    expect(first.replace(/<[^>]+>/g, "")).toContain("1–1 of 2");
    expect(first).toContain(">Previous</button>");
    expect(first).toContain(">Next</button>");
    expect(second.replace(/<[^>]+>/g, "")).toContain("2–2 of 2");
    expect(second).toContain(">02</span>");
  });

  it("leaves a single-page collection without a pager and supports 25-item offsets", () => {
    const single = renderCapabilityView(allowedCapabilities, "browse", {
      limit: 25,
      total: 1,
    });
    expect(single).not.toContain('aria-label="Posts pagination"');
    expect(single).toContain("1 entry");
    const last = renderCapabilityView(allowedCapabilities, "browse", {
      limit: 25,
      total: 26,
      offset: 25,
    });
    expect(last.replace(/<[^>]+>/g, "")).toContain("26–26 of 26");
    expect(last).toContain(">26</span>");
  });
});

describe("typeHasPublicationField", () => {
  it("shows publication chips only for schemas that model publication", () => {
    expect(typeHasPublicationField([stringField, selectField])).toBe(true);
    expect(typeHasPublicationField([stringField, booleanField])).toBe(true);
    // A prompt-like schema (title + target) has no publication lifecycle;
    // rows must not all read "draft".
    expect(
      typeHasPublicationField([
        stringField,
        { name: "target", label: "Target", widget: "string" },
      ]),
    ).toBe(false);
    expect(typeHasPublicationField([])).toBe(false);
  });
  it.each([
    ["discovered", "approved", "archived"],
    ["draft", "active", "archived"],
  ])(
    "does not label relationship or workflow states as publication",
    (first, second, third) => {
      expect(
        typeHasPublicationField([
          {
            name: "status",
            label: "Status",
            widget: "select",
            options: [first, second, third],
          },
        ]),
      ).toBe(false);
    },
  );
});

describe("emptyDraft", () => {
  it("seeds descriptor defaults and leaves other fields absent", () => {
    const fields: FieldDescriptor[] = [
      { name: "title", label: "Title", widget: "string" },
      {
        name: "status",
        label: "Status",
        widget: "select",
        options: ["draft", "published"],
        default: "draft",
      },
      {
        name: "published",
        label: "Published",
        widget: "boolean",
        required: false,
      },
    ];
    expect(emptyDraft(fields)).toEqual({ status: "draft" });
  });
});

describe("BodyEditor", () => {
  function renderBody(mode: "write" | "markdown", readOnly = false): string {
    return renderToStaticMarkup(
      createElement(BodyEditor, {
        value: "# Heading\n\nBody *prose*.",
        mode,
        onChange: () => {},
        onModeChange: () => {},
        readOnly,
      }),
    );
  }

  it("opens on the writing, with a quiet way to its Markdown", () => {
    const html = renderBody("write");
    expect(html).toContain('data-editor="codemirror6"');
    expect(html).not.toContain("<textarea");
    expect(html).not.toContain(">Source<");
    expect(html).not.toContain(">Split<");
    expect(html).toMatch(
      /data-markdown-toggle=""[^>]*>M↓<|aria-pressed="false"[^>]*data-markdown-toggle/,
    );
    expect(html).toContain('title="Show Markdown (Ctrl+/ or ⌘/)"');
    expect(html).toContain(">Markdown</span>");
    expect(html).toContain(">M↓</span>");
  });

  it("says when the plain Markdown is showing", () => {
    const html = renderBody("markdown");
    expect(html).toContain('data-editor="codemirror6"');
    expect(html).toContain('aria-pressed="true"');
    expect(html).toContain('title="Show the writing (Ctrl+/ or ⌘/)"');
  });

  it("reads a read-only entry as the rendered page", () => {
    const html = renderBody("write", true);
    expect(html).toContain("data-studio-preview");
    expect(html).not.toContain('data-editor="codemirror6"');
    expect(html).toContain("<h1");
    expect(html).toMatch(/<em[^>]*>prose<\/em>/);
  });

  it("keeps one styled copy action on fenced code blocks", () => {
    const html = renderToStaticMarkup(
      createElement(BodyEditor, {
        value: "```ts\nconst first = 1;\nconst second = 2;\n```",
        mode: "write",
        readOnly: true,
        onChange: () => {},
        onModeChange: () => {},
      }),
    );

    expect(html).toContain('data-streamdown="code-block-copy-button"');
    expect(html).toContain('data-streamdown="code-block-actions"');
    expect(html).not.toContain('data-streamdown="code-block-download-button"');
    // Token spans may split source text; copy controls still receive the original source.
    const text = html.replace(/<[^>]*>/g, "");
    expect(text).toContain("const first = 1;");
    expect(text).toContain("const second = 2;");
    expect(html).toContain('data-code-token="keyword"');
  });

  it("keeps body content byte-identical in the CM6 state", () => {
    const value = "# Héading\n\nBody *prose*.  \nλ\n";
    const state = createBodyEditorState(value);
    expect(state.doc.toString()).toBe(value);
  });

  it("preserves typing, paste, unicode, and trailing whitespace edits", () => {
    let state = createBodyEditorState("one\n");
    state = state.update({ changes: { from: 4, insert: "two  \n" } }).state;
    state = state.update({ changes: { from: 0, insert: "λ paste\n\n" } }).state;
    expect(state.doc.toString()).toBe("λ paste\n\none\ntwo  \n");
  });

  it("has no rewrite bar: a selection is asked about in Ask", () => {
    const html = renderToStaticMarkup(
      createElement(BodyEditor, {
        value: "Original body",
        mode: "write",
        onChange: () => {},
        onModeChange: () => {},
        onSelectionChange: () => {},
      }),
    );
    expect(html).not.toContain("AI selection rewrite");
    expect(html).not.toContain("Rewrite selection");
  });
});

describe("SaveStateNotice", () => {
  it("renders nothing while idle or saving", () => {
    const hiddenStates: SaveState[] = [{ kind: "idle" }, { kind: "saving" }];
    for (const state of hiddenStates) {
      expect(
        renderToStaticMarkup(
          createElement(SaveStateNotice, {
            state,
          }),
        ),
      ).toBe("");
    }
  });

  it("confirms a save in plain words", () => {
    const html = renderToStaticMarkup(
      createElement(SaveStateNotice, {
        state: { kind: "saved" },
      }),
    );
    expect(html).toContain("Saved.");
    expect(html).not.toContain("entity service");
  });

  it("says so when the save changed nothing", () => {
    const html = renderToStaticMarkup(
      createElement(SaveStateNotice, {
        state: { kind: "saved", noop: true },
      }),
    );
    expect(html).toContain("No changes");
  });

  it("offers rescue actions rather than an immediate reload on conflicts", () => {
    const html = renderToStaticMarkup(
      createElement(SaveStateNotice, {
        state: {
          kind: "conflict",
          message: "This entry changed since it was opened",
        },
        conflictActions: createElement("button", {}, "Compare changes"),
      }),
    );
    expect(html).toContain("changed since it was opened");
    expect(html).toContain("This entry changed elsewhere");
    expect(html).toContain(">Compare changes<");
    expect(html).not.toContain(">Reload latest<");
  });

  it("shows stale capability denials without offering a conflict reload", () => {
    const html = renderToStaticMarkup(
      createElement(SaveStateNotice, {
        state: {
          kind: "error",
          message: "update post requires admin permission",
        },
      }),
    );
    expect(html).toContain("update post requires admin permission");
    expect(html).not.toContain("Reload entry");
  });
});

describe("DeleteDialog", () => {
  it("explains recoverability and exposes explicit keep/delete actions", () => {
    const html = renderToStaticMarkup(
      createElement(DeleteDialog, {
        title: "Field notes",
        onCancel: () => {},
        onConfirm: () => {},
      }),
    );
    expect(html).toContain('role="alertdialog"');
    expect(html).toContain("“Field notes”");
    expect(html).toContain("content history");
    expect(html).not.toContain("git");
    expect(html).toContain("Keep entry");
    expect(html).toContain("Delete entry");
  });
});

describe("derivePipeline", () => {
  const git = (overrides: Partial<GitSyncState> = {}): GitSyncState => ({
    branch: "main",
    hasChanges: false,
    ahead: 0,
    behind: 0,
    lastCommit: "abc1234def5678",
    remote: "origin/main",
    ...overrides,
  });

  it("shows the last write ref while idle", () => {
    const view = derivePipeline({
      save: { kind: "idle" },
      git: git(),
      baselineCommit: "abc1234def5678",
    });
    expect(view).toEqual({
      db: "pending",
      exported: "pending",
      committed: "pending",
      commitRef: "abc1234",
    });
  });

  it("activates the entity-db station while the save is in flight", () => {
    const view = derivePipeline({
      save: { kind: "saving" },
      git: git(),
      baselineCommit: "abc1234def5678",
    });
    expect(view.db).toBe("active");
    expect(view.exported).toBe("pending");
    expect(view.committed).toBe("pending");
  });

  it("marks export done and commit active while the tree is dirty", () => {
    const view = derivePipeline({
      save: { kind: "saved" },
      git: git({ hasChanges: true }),
      baselineCommit: "abc1234def5678",
    });
    expect(view.db).toBe("done");
    expect(view.exported).toBe("done");
    expect(view.committed).toBe("active");
  });

  it("settles once a new commit lands on a clean tree", () => {
    const view = derivePipeline({
      save: { kind: "saved" },
      git: git({ lastCommit: "f00baa1234567" }),
      baselineCommit: "abc1234def5678",
    });
    expect(view).toEqual({
      db: "done",
      exported: "done",
      committed: "done",
      commitRef: "f00baa1",
    });
  });

  it("keeps the export station active until the change reaches git", () => {
    // Clean tree, commit unchanged: the export has not become visible yet.
    const view = derivePipeline({
      save: { kind: "saved" },
      git: git(),
      baselineCommit: "abc1234def5678",
    });
    expect(view.db).toBe("done");
    expect(view.exported).toBe("active");
    expect(view.committed).toBe("pending");
  });

  it("stops at the export station when git is not configured", () => {
    const view = derivePipeline({
      save: { kind: "saved" },
      git: null,
      baselineCommit: null,
    });
    expect(view.db).toBe("done");
    expect(view.exported).toBe("done");
    expect(view.committed).toBe("pending");
    expect(view.commitRef).toBeNull();
  });

  it("settles immediately when the save changed nothing", () => {
    // A no-op save writes nothing and emits no event: there is no export
    // or commit to wait for — everything already reflects the content.
    const view = derivePipeline({
      save: { kind: "saved", noop: true },
      git: git(),
      baselineCommit: "abc1234def5678",
    });
    expect(view).toEqual({
      db: "done",
      exported: "done",
      committed: "done",
      commitRef: "abc1234",
    });
  });

  it("resets to pending after a conflict or error", () => {
    const failedStates: SaveState[] = [
      { kind: "conflict", message: "changed" },
      { kind: "error", message: "nope" },
    ];
    for (const save of failedStates) {
      const view = derivePipeline({
        save,
        git: git(),
        baselineCommit: "abc1234def5678",
      });
      expect(view.db).toBe("pending");
      expect(view.exported).toBe("pending");
      expect(view.committed).toBe("pending");
    }
  });
});

describe("PipelineStations", () => {
  it("renders the three stations with their derived states", () => {
    const html = renderToStaticMarkup(
      createElement(PipelineStations, {
        view: {
          db: "done",
          exported: "done",
          committed: "active",
          commitRef: "abc1234",
        },
        gitConfigured: true,
      }),
    );
    expect(html).toContain("entity db");
    expect(html).toContain("exported to file");
    expect(html).toContain("committed");
    expect(html.match(/data-studio-station="done"/g)).toHaveLength(2);
    expect(html.match(/data-studio-station="active"/g)).toHaveLength(1);
  });

  it("animates the track between a done and an active station", () => {
    const html = renderToStaticMarkup(
      createElement(PipelineStations, {
        view: {
          db: "done",
          exported: "done",
          committed: "active",
          commitRef: null,
        },
        gitConfigured: true,
      }),
    );
    expect(html.match(/data-studio-flowing=""/g)).toHaveLength(1);
  });

  it("shows the last write ref", () => {
    const html = renderToStaticMarkup(
      createElement(PipelineStations, {
        view: {
          db: "pending",
          exported: "pending",
          committed: "pending",
          commitRef: "abc1234",
        },
        gitConfigured: true,
      }),
    );
    expect(html).toContain("last write");
    expect(html).toContain("abc1234");
  });

  it("drops the commit station when git is not configured", () => {
    const html = renderToStaticMarkup(
      createElement(PipelineStations, {
        view: {
          db: "done",
          exported: "done",
          committed: "pending",
          commitRef: null,
        },
        gitConfigured: false,
      }),
    );
    expect(html).toContain("entity db");
    expect(html).toContain("exported to file");
    expect(html).not.toContain(">committed<");
    expect(html).toContain("no git remote");
  });
});

describe("entityPublicationState", () => {
  it("recognizes explicit and boolean publication metadata", () => {
    const base = { id: "abc", entityType: "post", updated: "" };
    expect(
      entityPublicationState({
        ...base,
        frontmatter: { status: "published" },
      }),
    ).toBe("published");
    expect(
      entityPublicationState({
        ...base,
        frontmatter: { published: true },
      }),
    ).toBe("published");
    expect(entityPublicationState({ ...base, frontmatter: {} })).toBe("draft");
  });
});

describe("mobile editor entry", () => {
  it("opens documents on their writing and respects a chosen pane without storing drafts", () => {
    // The writing reads as the page will: an entry opens on it, new or not.
    expect(mobileEditorEntry({ format: "raw", hasBody: true }, null)).toBe(
      "write",
    );
    expect(
      mobileEditorEntry({ format: "frontmatter", hasBody: true }, null),
    ).toBe("write");
    expect(mobileEditorEntry({ format: "raw", hasBody: true }, "details")).toBe(
      "details",
    );
    expect(
      mobileEditorEntry({ format: "frontmatter", hasBody: true }, "write"),
    ).toBe("write");
    expect(
      mobileEditorEntry({ format: "frontmatter", hasBody: false }, "write"),
    ).toBe("details");
  });
});

describe("entityTitle", () => {
  it("prefers the adapter-owned title without changing the durable id or properties", () => {
    const entity = {
      id: "opaque-id",
      entityType: "note",
      frontmatter: { title: " " },
      displayTitle: "Readable heading",
      updated: "2026-09-11",
    };
    expect(entityTitle(entity)).toBe("Readable heading");
    expect(entity.id).toBe("opaque-id");
    expect(entity.frontmatter.title).toBe(" ");
    expect(
      entityTitle({ ...entity, frontmatter: { title: "Authored title" } }),
    ).toBe("Readable heading");
  });

  it("uses the authored frontmatter title when no adapter title is available", () => {
    expect(
      entityTitle({
        id: "abc",
        entityType: "post",
        frontmatter: { title: "Hello" },
        updated: "",
      }),
    ).toBe("Hello");
  });

  it("falls back to the id", () => {
    expect(
      entityTitle({
        id: "abc",
        entityType: "post",
        frontmatter: {},
        updated: "",
      }),
    ).toBe("abc");
  });
});
