/** @jsxImportSource react */
import { describe, expect, it } from "bun:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { mobileEditorEntry } from "./app-view";
import { typeHasPublicationField } from "./field-visibility";
import { BodyEditor, createBodyEditorState } from "./body-editor";
import { emptyDraft, entityPublicationState, entityTitle } from "./ui-utils";
import {
  DeleteDialog,
  derivePipeline,
  PipelineStations,
  SaveStateNotice,
} from "./editor-status";
import { type SaveState } from "./editor-workflow";
import type { FieldDescriptor, GitSyncState } from "./api";
import { stringField, booleanField, selectField } from "./app-view-fixture";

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
