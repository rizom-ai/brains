import { describe, expect, it } from "bun:test";
import type { EntityDetail } from "./api";
import { createEditorDocument } from "./editor-document";
import {
  applyFieldChange,
  changedVersions,
  creationIdPath,
  draftOver,
  editorWorkflowReducer,
  hasUnsavedEditorChanges,
  initialEditorWorkflowState,
  type EditorWorkflowState,
  type SaveOutcome,
  unconfirmedSave,
} from "./editor-workflow";

function entity(contentHash = "hash-1"): EntityDetail {
  return {
    id: "field-notes",
    entityType: "post",
    frontmatter: { title: "Field notes" },
    body: "Original body",
    contentHash,
    created: "2026-07-14T08:00:00.000Z",
    updated: "2026-07-14T09:00:00.000Z",
  };
}

function editingState(): EditorWorkflowState {
  return editorWorkflowReducer(initialEditorWorkflowState, {
    type: "documentOpened",
    document: createEditorDocument(entity()),
  });
}

describe("hasUnsavedEditorChanges", () => {
  it("opens missing singletons clean and tracks edits against their initial draft", () => {
    const initial = editorWorkflowReducer(initialEditorWorkflowState, {
      type: "creationStarted",
      singleton: true,
      draft: { groupings: {} },
    });
    expect(hasUnsavedEditorChanges(initial)).toBe(false);
    const descriptor = {
      name: "groupings",
      label: "Groupings",
      widget: "object",
    };
    const changed = editorWorkflowReducer(initial, {
      type: "fieldChanged",
      descriptor,
      raw: { areas: { label: "Areas", types: ["note"], multiple: false } },
    });
    expect(hasUnsavedEditorChanges(changed)).toBe(true);
    const reverted = editorWorkflowReducer(changed, {
      type: "fieldChanged",
      descriptor,
      raw: {},
    });
    expect(hasUnsavedEditorChanges(reverted)).toBe(false);
    expect(
      hasUnsavedEditorChanges(
        editorWorkflowReducer(initial, {
          type: "bodyChanged",
          body: "new body",
        }),
      ),
    ).toBe(true);
  });

  it("opens a blank new entry clean and counts a name, body or prefill as a change", () => {
    const blank = editorWorkflowReducer(initialEditorWorkflowState, {
      type: "creationStarted",
      draft: {},
      prefix: null,
    });
    expect(hasUnsavedEditorChanges(blank)).toBe(false);
    expect(
      hasUnsavedEditorChanges(
        editorWorkflowReducer(blank, { type: "segmentChanged", segment: "a" }),
      ),
    ).toBe(true);
    expect(
      hasUnsavedEditorChanges(
        editorWorkflowReducer(blank, { type: "bodyChanged", body: "Text" }),
      ),
    ).toBe(true);
    const prefilled = editorWorkflowReducer(initialEditorWorkflowState, {
      type: "creationStarted",
      draft: { title: "From chat" },
      body: "Handed over",
      prefilled: true,
    });
    expect(hasUnsavedEditorChanges(prefilled)).toBe(true);
  });

  it("keeps an Inbox subject out of the address, including after recovery", () => {
    const inboxId = `inbox-${crypto.randomUUID()}`;
    const capture = {
      draft: { title: "Sensitive subject", visibility: "restricted" },
      body: "Summary",
      inboxId,
    };
    const start = editorWorkflowReducer(initialEditorWorkflowState, {
      type: "creationStarted",
      prefilled: true,
      ...capture,
    });
    const blank = editorWorkflowReducer(initialEditorWorkflowState, {
      type: "creationStarted",
      draft: {},
      prefix: null,
    });
    const resumed = editorWorkflowReducer(blank, {
      type: "draftRestored",
      ...capture,
    });
    for (const editor of [start, resumed]) {
      expect(creationIdPath(editor.mode)).toEqual([inboxId]);
      expect(editor.draft).toEqual(capture.draft);
      expect(hasUnsavedEditorChanges(editor)).toBe(true);
    }
  });

  it("snapshots singleton defaults instead of retaining a mutable baseline", () => {
    const draft = { groupings: { areas: { label: "Areas" } } };
    const state = editorWorkflowReducer(initialEditorWorkflowState, {
      type: "creationStarted",
      singleton: true,
      draft,
    });
    draft.groupings.areas.label = "Changed";
    expect(hasUnsavedEditorChanges(state)).toBe(true);
  });

  it("distinguishes clean documents from edited and creation drafts", () => {
    const clean = editingState();
    expect(hasUnsavedEditorChanges(clean)).toBe(false);
    expect(
      hasUnsavedEditorChanges(
        editorWorkflowReducer(clean, {
          type: "bodyChanged",
          body: "Changed body",
        }),
      ),
    ).toBe(true);
    expect(
      hasUnsavedEditorChanges(
        editorWorkflowReducer(initialEditorWorkflowState, {
          type: "creationStarted",
          draft: {},
          prefilled: true,
        }),
      ),
    ).toBe(true);
  });
});

describe("editorWorkflowReducer", () => {
  it("only loads a review over the unchanged editor that requested it", () => {
    const open = editingState();
    const review = {
      type: "documentOpened" as const,
      document: createEditorDocument({ ...entity("hash-2"), body: "Revised" }),
      ifUnchanged: open,
    };
    expect(editorWorkflowReducer(open, review).body).toBe("Revised");
    const edited = editorWorkflowReducer(open, {
      type: "bodyChanged",
      body: "Still writing",
    });
    for (const current of [
      edited,
      editingState(),
      initialEditorWorkflowState,
    ]) {
      expect(editorWorkflowReducer(current, review)).toBe(current);
    }
  });

  it("starts creation atomically from browsing", () => {
    const next = editorWorkflowReducer(initialEditorWorkflowState, {
      type: "creationStarted",
      draft: { status: "draft" },
    });

    expect(next).toEqual({
      mode: {
        kind: "create",
        initial: { draft: JSON.stringify({ status: "draft" }), body: "" },
      },
      draft: { status: "draft" },
      body: "",
      save: { kind: "idle" },
      deleteOpen: false,
    });
  });

  it("rejects creation and document edits while browsing rules disallow them", () => {
    const editing = editingState();
    const duplicateCreate = editorWorkflowReducer(editing, {
      type: "creationStarted",
      draft: {},
    });
    const browseDraft = editorWorkflowReducer(initialEditorWorkflowState, {
      type: "fieldChanged",
      descriptor: { name: "title", label: "Title", widget: "string" },
      raw: "Not allowed",
    });
    const browseSave = editorWorkflowReducer(initialEditorWorkflowState, {
      type: "saveStarted",
    });

    expect(duplicateCreate).toBe(editing);
    expect(browseDraft).toBe(initialEditorWorkflowState);
    expect(browseSave).toBe(initialEditorWorkflowState);
  });

  it("replaces dirty input only on an explicit document-open transition", () => {
    const dirty = editorWorkflowReducer(editingState(), {
      type: "fieldChanged",
      descriptor: { name: "title", label: "Title", widget: "string" },
      raw: "Unsaved title",
    });
    const refreshed = createEditorDocument(entity("hash-2"));
    refreshed.draft["title"] = "Server title";

    const next = editorWorkflowReducer(dirty, {
      type: "documentOpened",
      document: refreshed,
      save: { kind: "saved", noop: true },
    });

    expect(next.mode.kind).toBe("edit");
    if (next.mode.kind !== "edit") throw new Error("Expected edit mode");
    expect(next.mode.entity.contentHash).toBe("hash-2");
    expect(next.draft["title"]).toBe("Server title");
    expect(next.save).toEqual({ kind: "saved", noop: true });
  });

  it("keeps typing and field removals after a save while accepting the new baseline", () => {
    const sending = editorWorkflowReducer(editingState(), {
      type: "saveStarted",
    });
    const later = editorWorkflowReducer(sending, {
      type: "bodyChanged",
      body: "Still typing",
    });
    const edited = editorWorkflowReducer(later, {
      type: "fieldChanged",
      descriptor: { name: "title", label: "Title", widget: "string" },
      raw: "",
    });
    const stored = {
      ...entity("hash-2"),
      frontmatter: { title: "Field notes", defaulted: true },
    };
    const next = editorWorkflowReducer(edited, {
      type: "documentOpened",
      document: createEditorDocument(stored),
      save: { kind: "saved" },
    });
    expect(next.body).toBe("Still typing");
    expect(next.draft).toEqual({ defaulted: true });
    expect(next.mode).toEqual({ kind: "edit", entity: stored });
    expect(next.save.kind).toBe("idle");
    expect(hasUnsavedEditorChanges(next)).toBe(true);
  });

  it("treats undo during save as an edit against the new baseline", () => {
    const submitted = { ...editingState(), body: "First change" };
    const pending = editorWorkflowReducer(submitted, { type: "saveStarted" });
    const undone = editorWorkflowReducer(pending, {
      type: "bodyChanged",
      body: entity().body,
    });
    expect(hasUnsavedEditorChanges(undone)).toBe(true);
    const stored = createEditorDocument({
      ...entity("hash-2"),
      body: submitted.body,
    });
    const next = editorWorkflowReducer(undone, {
      type: "documentOpened",
      document: stored,
      save: { kind: "saved" },
    });
    expect(next.body).toBe(entity().body);
    expect(hasUnsavedEditorChanges(next)).toBe(true);
    expect(next.save.kind).toBe("idle");
  });

  it("protects the next edit if another writer wins before the save refresh", () => {
    const pending = editorWorkflowReducer(editingState(), {
      type: "saveStarted",
    });
    const local = editorWorkflowReducer(pending, {
      type: "bodyChanged",
      body: "Typed locally",
    });
    const next = editorWorkflowReducer(local, {
      type: "documentOpened",
      document: createEditorDocument({
        ...entity("hash-3"),
        body: "Changed elsewhere",
      }),
      save: { kind: "saved" },
    });
    expect(next.body).toBe("Typed locally");
    expect(next.save.kind).toBe("conflict");
    expect(hasUnsavedEditorChanges(next)).toBe(true);
  });

  it("keeps edits while creating against the newly assigned identity", () => {
    const creating = editorWorkflowReducer(initialEditorWorkflowState, {
      type: "creationStarted",
      draft: { title: "Field notes" },
      body: "Original body",
    });
    const pending = editorWorkflowReducer(creating, { type: "saveStarted" });
    const changed = editorWorkflowReducer(pending, {
      type: "bodyChanged",
      body: "Typed during creation",
    });
    const next = editorWorkflowReducer(changed, {
      type: "documentOpened",
      document: createEditorDocument(entity()),
      save: { kind: "saved" },
    });
    expect(next.mode.kind).toBe("edit");
    expect(next.body).toBe("Typed during creation");
    expect(next.save.kind).toBe("idle");
  });

  describe("what a save stored is read back", () => {
    const written = { ...entity("hash-2"), body: "Written" };
    const sending = (): EditorWorkflowState =>
      editorWorkflowReducer(
        { ...editingState(), body: "Written" },
        { type: "saveStarted" },
      );
    const landed = (
      outcome: SaveOutcome = { kind: "saved" },
    ): EditorWorkflowState =>
      editorWorkflowReducer(sending(), {
        type: "saveLanded",
        entityId: "field-notes",
        outcome,
      });
    const typing = (state: EditorWorkflowState): EditorWorkflowState =>
      editorWorkflowReducer(state, {
        type: "bodyChanged",
        body: "Written, and more",
      });
    const reopen = (
      state: EditorWorkflowState,
      stored = written,
    ): EditorWorkflowState =>
      editorWorkflowReducer(state, {
        type: "documentOpened",
        document: createEditorDocument(stored),
        keepEdits: true,
      });

    it("leaves saving when the read after a good save fails, and settles on the next read", () => {
      const unread = editorWorkflowReducer(landed(), {
        type: "readBackFailed",
        message: "Studio is offline.",
      });
      expect(unread.save).toMatchObject({
        kind: "unread",
        entityId: "field-notes",
        message: "Studio is offline.",
      });
      expect(hasUnsavedEditorChanges(unread)).toBe(false);
      expect(hasUnsavedEditorChanges(typing(unread))).toBe(true);
      const settled = reopen(unread);
      expect(settled.save.kind).toBe("saved");
      expect(settled.mode).toEqual({ kind: "edit", entity: written });
      const later = reopen(typing(unread));
      expect(later.body).toBe("Written, and more");
      expect(later.save.kind).toBe("idle");
      expect(later.mode).toEqual({ kind: "edit", entity: written });
    });

    it("keeps what was typed when the entry is opened again after another change to it", () => {
      const next = reopen(typing(editingState()), {
        ...entity("hash-2"),
        frontmatter: { title: "Field notes", status: "published" },
      });
      expect(next.body).toBe("Written, and more");
      expect(next.draft).toEqual({ title: "Field notes", status: "published" });
      expect(next.save.kind).toBe("idle");
      expect(hasUnsavedEditorChanges(next)).toBe(true);
    });

    it("asks for a review when both changed the same text", () => {
      const next = reopen(typing(editingState()));
      expect(next.body).toBe("Written, and more");
      expect(next).toMatchObject({
        needsReview: true,
        save: { kind: "conflict" },
      });
    });

    it("keeps a save under way when the entry is opened again meanwhile", () => {
      const next = reopen(typing(sending()), {
        ...entity("hash-1b"),
        frontmatter: { title: "Field notes", status: "published" },
      });
      expect(next.save.kind).toBe("saving");
      expect(next.body).toBe("Written, and more");
      const failed = editorWorkflowReducer(next, {
        type: "saveFailed",
        save: { kind: "error", message: "Offline" },
      });
      expect(failed.body).toBe("Written, and more");
    });

    it("keeps what was typed when a delete is refused during a save", () => {
      const refused = editorWorkflowReducer(typing(sending()), {
        type: "deleteFailed",
        save: { kind: "conflict", message: "Nothing was deleted." },
      });
      expect(refused.deleteOpen).toBe(false);
      const next = editorWorkflowReducer(refused, {
        type: "documentOpened",
        document: createEditorDocument(written),
        save: { kind: "saved" },
      });
      expect(next.body).toBe("Written, and more");
      expect(next.mode).toEqual({ kind: "edit", entity: written });
      expect(next.save).toEqual({
        kind: "error",
        message: "Nothing was deleted.",
      });
    });

    it("takes the new version of an entry whose translation was refused, and keeps the translation", () => {
      const versions = [
        { language: "fr", texts: { title: "Notes" }, contentHash: "fr-1" },
        { language: "de", texts: { title: "Notizen" }, contentHash: "de-1" },
      ];
      const start = editorWorkflowReducer(initialEditorWorkflowState, {
        type: "documentOpened",
        document: createEditorDocument({ ...entity(), versions }),
      });
      const edited: EditorWorkflowState = {
        ...start,
        body: "Written",
        versions: { fr: { title: "Trop long" }, de: { title: "Feldnotizen" } },
      };
      const outcome: SaveOutcome = {
        kind: "error",
        message: "Some translations were not saved.",
        versions: [{ language: "fr", message: "Too long" }],
      };
      const stored = {
        ...written,
        versions: [
          { language: "fr", texts: { title: "Ailleurs" }, contentHash: "fr-2" },
          {
            language: "de",
            texts: { title: "Feldnotizen" },
            contentHash: "de-2",
          },
        ],
      };
      const next = reopen(
        editorWorkflowReducer(
          editorWorkflowReducer(edited, { type: "saveStarted" }),
          { type: "saveLanded", entityId: "field-notes", outcome },
        ),
        stored,
      );
      expect(next.save).toEqual(outcome);
      if (next.mode.kind !== "edit") throw new Error("Expected edit mode");
      expect(next.mode.entity.contentHash).toBe("hash-2");
      expect(changedVersions(next)).toEqual(["fr"]);
      expect(next.versions?.["fr"]).toEqual({ title: "Trop long" });
      // Saved again, it is still refused over a version not seen here.
      expect(
        next.mode.entity.versions?.map(({ contentHash }) => contentHash).sort(),
      ).toEqual(["de-2", "fr-1"]);
    });
  });

  it("merges delayed field results without replacing other draft edits", () => {
    const titleChanged = editorWorkflowReducer(editingState(), {
      type: "fieldChanged",
      descriptor: { name: "title", label: "Title", widget: "string" },
      raw: "Edited title",
    });

    const assisted = editorWorkflowReducer(titleChanged, {
      type: "fieldAssistApplied",
      field: "excerpt",
      suggestion: "Generated later",
    });

    expect(assisted.draft).toEqual({
      title: "Edited title",
      excerpt: "Generated later",
    });
  });

  it("preserves the dirty document when a save conflicts", () => {
    const dirty = editorWorkflowReducer(editingState(), {
      type: "bodyChanged",
      body: "Unsaved body",
    });
    const saving = editorWorkflowReducer(dirty, { type: "saveStarted" });

    const conflicted = editorWorkflowReducer(saving, {
      type: "saveFailed",
      save: { kind: "conflict", message: "Content changed" },
    });

    expect(conflicted.body).toBe("Unsaved body");
    expect(conflicted.save).toEqual({
      kind: "conflict",
      message: "Content changed",
    });
    expect(conflicted.mode).toEqual(dirty.mode);
  });

  it("saves a refused draft as it is now, over the version it was compared with", () => {
    const refused = [
      { type: "bodyChanged", body: "Mine" } as const,
      { type: "saveStarted" } as const,
      {
        type: "saveFailed",
        save: { kind: "conflict", message: "Content changed" },
        conflictId: "first",
      } as const,
    ].reduce(editorWorkflowReducer, editingState());
    const latest = { ...entity("hash-2"), body: "Theirs" };
    const later = editorWorkflowReducer(refused, {
      type: "bodyChanged",
      body: "Mine, and what came after",
    });
    const saving = editorWorkflowReducer(later, {
      type: "saveStarted",
      over: latest,
    });
    expect(saving.mode).toEqual({ kind: "edit", entity: latest });
    expect(saving.body).toBe("Mine, and what came after");
    expect(saving.save).toMatchObject({
      kind: "saving",
      submitted: { body: "Mine, and what came after" },
    });

    // Overtaken once more: both texts the brain kept are older than the draft.
    const again = editorWorkflowReducer(saving, {
      type: "saveFailed",
      save: { kind: "conflict", message: "Content changed" },
      conflictId: "second",
    });
    expect(again.body).toBe("Mine, and what came after");
    expect(again.refusedSaves).toEqual(["first", "second"]);

    const taken = editorWorkflowReducer(again, {
      type: "latestTaken",
      document: createEditorDocument(latest),
    });
    expect(taken.body).toBe("Theirs");
    expect(taken.refusedSaves).toBeUndefined();
    expect(hasUnsavedEditorChanges(taken)).toBe(false);
  });

  it("settles a conflict only while there is one", () => {
    const latest = { ...entity("hash-2"), body: "Theirs" };
    const dirty = editorWorkflowReducer(editingState(), {
      type: "bodyChanged",
      body: "Mine",
    });
    for (const state of [
      dirty,
      editorWorkflowReducer(dirty, { type: "saveStarted" }),
    ]) {
      expect(
        editorWorkflowReducer(state, { type: "saveStarted", over: latest }),
      ).toBe(state);
      expect(
        editorWorkflowReducer(state, {
          type: "latestTaken",
          document: createEditorDocument(latest),
        }),
      ).toBe(state);
    }
  });

  it("starts a prefilled create draft without persisting it", () => {
    const created = editorWorkflowReducer(initialEditorWorkflowState, {
      type: "creationStarted",
      draft: { title: "Review the proposal" },
      body: "Source: entity://mail-item/mail-1",
      prefilled: true,
    });

    expect(created).toMatchObject({
      mode: { kind: "create" },
      draft: { title: "Review the proposal" },
      body: "Source: entity://mail-item/mail-1",
      save: { kind: "idle" },
    });
    expect(hasUnsavedEditorChanges(created)).toBe(true);
  });

  it("allows deletion only for an opened entity and closes failures", () => {
    const create = editorWorkflowReducer(initialEditorWorkflowState, {
      type: "creationStarted",
      draft: {},
    });
    expect(editorWorkflowReducer(create, { type: "deleteRequested" })).toBe(
      create,
    );

    const editing = editingState();
    const requested = editorWorkflowReducer(editing, {
      type: "deleteRequested",
    });
    expect(requested.deleteOpen).toBe(true);

    const failed = editorWorkflowReducer(requested, {
      type: "deleteFailed",
      save: { kind: "error", message: "Delete unavailable" },
    });
    expect(failed.deleteOpen).toBe(false);
    expect(failed.save).toEqual({
      kind: "error",
      message: "Delete unavailable",
    });
  });

  it("returns to a clean browser state after browse, collection, or delete", () => {
    const editing = editingState();

    expect(editorWorkflowReducer(editing, { type: "browseRequested" })).toBe(
      initialEditorWorkflowState,
    );
    expect(editorWorkflowReducer(editing, { type: "collectionChanged" })).toBe(
      initialEditorWorkflowState,
    );
    expect(editorWorkflowReducer(editing, { type: "deleteSucceeded" })).toBe(
      initialEditorWorkflowState,
    );
  });
});

describe("a save whose answer went missing", () => {
  const typed = { ...editingState(), body: "Changed" };
  const unconfirmed = editorWorkflowReducer(
    editorWorkflowReducer(typed, { type: "saveStarted" }),
    { type: "saveFailed", save: unconfirmedSave(false) },
  );

  it("stays unconfirmed while more is typed", () => {
    const next = editorWorkflowReducer(unconfirmed, {
      type: "bodyChanged",
      body: "Changed again",
    });
    expect(next.save.kind).toBe("unconfirmed");
    expect(hasUnsavedEditorChanges(next)).toBe(true);
  });

  it("can be saved again by hand", () => {
    expect(
      editorWorkflowReducer(unconfirmed, { type: "saveStarted" }).save.kind,
    ).toBe("saving");
  });

  it("is settled once the entry is read with what was sent", () => {
    const next = editorWorkflowReducer(unconfirmed, {
      type: "documentOpened",
      document: createEditorDocument({ ...entity("hash-2"), body: "Changed" }),
      keepEdits: true,
    });
    expect(next.save.kind).toBe("idle");
    expect(hasUnsavedEditorChanges(next)).toBe(false);
  });

  it("stays unconfirmed when the entry is read without it", () => {
    const next = editorWorkflowReducer(unconfirmed, {
      type: "documentOpened",
      document: createEditorDocument(entity()),
      keepEdits: true,
    });
    expect(next.save.kind).toBe("unconfirmed");
    expect(next.body).toBe("Changed");
  });
});

describe("a new entry's address follows its title", () => {
  const title = { name: "title", label: "Title", widget: "string" };
  const created = (draft: Record<string, unknown> = {}): EditorWorkflowState =>
    editorWorkflowReducer(initialEditorWorkflowState, {
      type: "creationStarted",
      draft,
      prefix: ["notes"],
    });
  const segmentOf = (state: EditorWorkflowState): string | undefined =>
    state.mode.kind === "create" ? state.mode.segment : undefined;
  const titled = (
    state: EditorWorkflowState,
    raw: string,
  ): EditorWorkflowState =>
    editorWorkflowReducer(state, {
      type: "fieldChanged",
      descriptor: title,
      raw,
    });

  it("names the file after the title as it is typed", () => {
    expect(segmentOf(titled(created(), "Why Sensor Data Needs a Ledger"))).toBe(
      "why-sensor-data-needs-a-ledger",
    );
  });

  it("starts from a prefilled title", () => {
    expect(segmentOf(created({ title: "From the Inbox" }))).toBe(
      "from-the-inbox",
    );
  });

  it("keeps a file name typed by hand, and follows again once it is cleared", () => {
    const named = editorWorkflowReducer(titled(created(), "First title"), {
      type: "segmentChanged",
      segment: "my-own-name",
    });
    expect(segmentOf(titled(named, "Second title"))).toBe("my-own-name");
    const cleared = editorWorkflowReducer(titled(named, "Second title"), {
      type: "segmentChanged",
      segment: "",
    });
    expect(segmentOf(cleared)).toBe("second-title");
    expect(segmentOf(titled(cleared, "Third title"))).toBe("third-title");
  });
});

describe("an entry's language versions", () => {
  function translated(): EditorWorkflowState {
    return editorWorkflowReducer(initialEditorWorkflowState, {
      type: "documentOpened",
      document: createEditorDocument({
        ...entity(),
        versions: [
          {
            language: "zh-TW",
            texts: { title: "田野筆記", steps: [{ id: "one", title: "一" }] },
            contentHash: "zh-1",
          },
        ],
      }),
    });
  }

  it("keeps a language added while another is saving without replaying its old text", () => {
    const pending = editorWorkflowReducer(translated(), {
      type: "saveStarted",
    });
    const local = editorWorkflowReducer(pending, {
      type: "versionChanged",
      language: "fr",
      texts: { title: "Notes de terrain" },
    });
    const stored = createEditorDocument({
      ...entity(),
      versions: [
        {
          language: "zh-TW",
          texts: { title: "田野筆記" },
          contentHash: "zh-2",
        },
      ],
    });
    const next = editorWorkflowReducer(local, {
      type: "documentOpened",
      document: stored,
      save: { kind: "saved" },
    });
    expect(next.versions?.["zh-TW"]).toEqual({ title: "田野筆記" });
    expect(changedVersions(next)).toEqual(["fr"]);
    expect(next.save.kind).toBe("idle");
  });

  it("open with the entry, unchanged", () => {
    const state = translated();
    expect(state.versions).toEqual({
      "zh-TW": { title: "田野筆記", steps: [{ id: "one", title: "一" }] },
    });
    expect(hasUnsavedEditorChanges(state)).toBe(false);
    expect(changedVersions(state)).toEqual([]);
  });

  it("count as unsaved once a text changes, and as saved once it is back", () => {
    const edited = editorWorkflowReducer(translated(), {
      type: "versionChanged",
      language: "fr",
      texts: { title: "Notes de terrain" },
    });
    expect(hasUnsavedEditorChanges(edited)).toBe(true);
    expect(changedVersions(edited)).toEqual(["fr"]);
    // The same texts, written in another order, are no change.
    const reordered = editorWorkflowReducer(translated(), {
      type: "versionChanged",
      language: "zh-TW",
      texts: { steps: [{ title: "一", id: "one" }], title: "田野筆記" },
    });
    expect(hasUnsavedEditorChanges(reordered)).toBe(false);
  });

  it("count a version emptied as one to delete, and one added empty as none", () => {
    const emptied = editorWorkflowReducer(translated(), {
      type: "versionChanged",
      language: "zh-TW",
      texts: {},
    });
    expect(changedVersions(emptied)).toEqual(["zh-TW"]);
    const added = editorWorkflowReducer(translated(), {
      type: "versionChanged",
      language: "fr",
      texts: {},
    });
    expect(changedVersions(added)).toEqual([]);
  });

  it("follow the latest when mine is kept, except those changed here", () => {
    const version = (
      language: string,
      title: string,
      contentHash: string,
    ): NonNullable<EntityDetail["versions"]>[number] => ({
      language,
      texts: { title },
      contentHash,
    });
    const opened = {
      ...entity(),
      versions: [
        version("de", "Notizen", "de-1"),
        version("fr", "Notes", "fr-1"),
        version("nl", "Notities", "nl-1"),
      ],
    };
    const latest = {
      ...entity("hash-2"),
      versions: [
        version("de", "Feldnotizen", "de-2"),
        version("fr", "Carnet", "fr-2"),
        version("nl", "Notities", "nl-1"),
      ],
    };
    const draft = [
      {
        type: "documentOpened",
        document: createEditorDocument(opened),
      } as const,
      ...["fr", "nl"].map(
        (language) =>
          ({
            type: "versionChanged",
            language,
            texts: { title: "Mine" },
          }) as const,
      ),
    ].reduce(editorWorkflowReducer, initialEditorWorkflowState);
    const kept = draftOver(draft, latest);
    expect(kept.versions).toEqual({
      de: { title: "Feldnotizen" },
      fr: { title: "Mine" },
      nl: { title: "Mine" },
    });
    expect(changedVersions(kept).sort()).toEqual(["fr", "nl"]);
    // The comparison shows no translations: one changed on both sides names
    // the version opened here, and is refused instead of overwritten.
    const hashes =
      kept.mode.kind === "edit" &&
      Object.fromEntries(
        (kept.mode.entity.versions ?? []).map((v) => [
          v.language,
          v.contentHash,
        ]),
      );
    expect(hashes).toEqual({ de: "de-2", fr: "fr-1", nl: "nl-1" });
  });

  it("are not kept for an entry whose type has none", () => {
    expect(
      editorWorkflowReducer(editingState(), {
        type: "versionChanged",
        language: "fr",
        texts: { title: "x" },
      }).versions,
    ).toBeUndefined();
  });
});

describe("the brains whose answers are in a draft", () => {
  const applied = (
    state: EditorWorkflowState,
    ...brains: string[]
  ): EditorWorkflowState =>
    editorWorkflowReducer(state, { type: "answerApplied", brains });
  const reopened = (
    state: EditorWorkflowState,
    body: string,
  ): EditorWorkflowState =>
    editorWorkflowReducer(state, {
      type: "documentOpened",
      document: createEditorDocument({ ...entity("hash-2"), body }),
      save: { kind: "saved" },
    });

  it("are kept until the entry is saved with them", () => {
    const typed = editorWorkflowReducer(editingState(), {
      type: "bodyChanged",
      body: "Theirs",
    });
    const draft = applied(applied(typed, "a.example"), "b.example");
    expect(draft.writtenFrom).toEqual(["a.example", "b.example"]);
    const saving = editorWorkflowReducer(draft, { type: "saveStarted" });
    expect(reopened(saving, "Theirs")).not.toHaveProperty("writtenFrom");
    expect(
      applied(editingState()),
      // An answer that holds nothing of another brain's names none.
    ).not.toHaveProperty("writtenFrom");
  });

  it("are kept for an answer put in while the entry was being saved", () => {
    const saving = editorWorkflowReducer(
      editorWorkflowReducer(editingState(), {
        type: "bodyChanged",
        body: "Mine",
      }),
      { type: "saveStarted" },
    );
    const later = applied(
      editorWorkflowReducer(saving, { type: "bodyChanged", body: "Theirs" }),
      "a.example",
    );
    expect(reopened(later, "Mine").writtenFrom).toEqual(["a.example"]);
  });

  it("come back with a draft this browser kept", () => {
    expect(
      editorWorkflowReducer(editingState(), {
        type: "draftRestored",
        draft: {},
        body: "Theirs",
        writtenFrom: ["a.example"],
      }).writtenFrom,
    ).toEqual(["a.example"]);
  });
});

describe("a cleared text", () => {
  it("is removed, unless its field keeps an empty text", () => {
    const draft = { lead: "for the", audience: "Pioneers" };
    expect(
      applyFieldChange(
        draft,
        { name: "lead", label: "Lead", widget: "string" },
        "",
      ),
    ).toEqual({ audience: "Pioneers" });
    expect(
      applyFieldChange(
        draft,
        {
          name: "lead",
          label: "Lead",
          widget: "string",
          required: false,
          empty: true,
        },
        "",
      ),
    ).toEqual({ lead: "", audience: "Pioneers" });
  });
});
