/** @jsxImportSource react */
import { installDomGlobals, type RestoreGlobals } from "@brains/test-utils";
import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import { Window } from "happy-dom";
import { act, type ReactElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import type { FieldDescriptor } from "./api";
import { createEditorDocument } from "./editor-document";
import {
  draftCopies,
  draftKey,
  keepDraft,
  recoverDraft,
  unfinishedWork,
} from "./draft-store";
import {
  editorWorkflowReducer,
  hasUnsavedEditorChanges,
  initialEditorWorkflowState,
  type EditorWorkflowAction,
  type EditorWorkflowState,
} from "./editor-workflow";
import { useDraftRecovery, type DraftRecovery } from "./use-draft-recovery";

let window: Window;
let restore: RestoreGlobals;
let root: Root;
let recovery: DraftRecovery;
const dispatched: EditorWorkflowAction[] = [];
const at = Date.parse("2026-11-27T14:02:00.000Z");
const titleField: FieldDescriptor = {
  name: "title",
  label: "Title",
  widget: "string",
};
const tokenField: FieldDescriptor = {
  name: "token",
  label: "Token",
  widget: "string",
  secret: true,
};
const fields = [titleField, tokenField];
const key = draftKey("usr_alex", "post:field-notes");

const copies = (entry = "post:field-notes"): ReturnType<typeof draftCopies> =>
  draftCopies(localStorage, "usr_alex", entry, at);

function opened(): EditorWorkflowState {
  return editorWorkflowReducer(initialEditorWorkflowState, {
    type: "documentOpened",
    document: createEditorDocument({
      id: "field-notes",
      entityType: "post",
      frontmatter: { title: "Field notes" },
      body: "Saved body",
      contentHash: "hash-1",
      created: "2026-07-14T08:00:00.000Z",
      updated: "2026-07-14T09:00:00.000Z",
    }),
  });
}

/** A browser whose storage takes nothing more, until it does. */
function fullStorage(): Storage & { full: boolean } {
  return {
    full: true,
    get length(): number {
      return localStorage.length;
    },
    key: (index) => localStorage.key(index),
    getItem: (name) => localStorage.getItem(name),
    removeItem: (name) => localStorage.removeItem(name),
    clear: () => localStorage.clear(),
    setItem(name, value): void {
      if (this.full) throw new Error("Full");
      localStorage.setItem(name, value);
    },
  };
}

function Probe(props: {
  editor: EditorWorkflowState;
  storage?: Storage;
}): ReactElement | null {
  recovery = useDraftRecovery({
    principalId: "usr_alex",
    entityType: "post",
    editor: props.editor,
    hasUnsavedChanges: hasUnsavedEditorChanges(props.editor),
    fields,
    dispatch: (action) => dispatched.push(action),
    storage: props.storage ?? localStorage,
    now: () => at,
    delay: 0,
  });
  return null;
}

async function render(editor: EditorWorkflowState): Promise<void> {
  await act(async () => root.render(<Probe editor={editor} />));
  // Effects run once the render settles; then the keep timer has its turn.
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 5));
  });
}

beforeEach(() => {
  window = new Window();
  restore = installDomGlobals(window, { localStorage: window.localStorage });
  dispatched.length = 0;
  root = createRoot(document.createElement("div"));
});

afterEach(async () => {
  await act(async () => root.unmount());
  window.close();
  restore();
});

describe("draft recovery", () => {
  it("offers a draft kept for the entry it opens, and restores it", async () => {
    keepDraft(localStorage, key, {
      draft: { title: "Field notes, revised" },
      body: "Unsaved body",
      baseContentHash: "hash-1",
      savedAt: at - 60_000,
      secretFields: [],
    });
    await render(opened());
    expect(recovery.offer?.savedAt).toBe(at - 60_000);
    await act(async () => recovery.restore());
    expect(dispatched).toEqual([
      {
        type: "draftRestored",
        draft: { title: "Field notes, revised" },
        body: "Unsaved body",
      },
    ]);
    expect(recovery.offer).toBeNull();
  });

  it("keeps a stale browser copy in conflict, even after another reload", async () => {
    keepDraft(localStorage, key, {
      draft: { title: "Old title" },
      body: "Unsaved work",
      baseContentHash: "older",
      savedAt: at - 60_000,
      secretFields: [],
    });
    for (let attempt = 0; attempt < 2; attempt++) {
      const current = opened();
      await render(current);
      expect(recovery.offer).not.toBeNull();
      await act(async () => recovery.restore());
      const action = dispatched.at(-1);
      if (!action) throw new Error("Missing restoration");
      const restored = editorWorkflowReducer(current, action);
      expect(restored.save.kind).toBe("conflict");
      expect(restored.body).toBe("Unsaved work");
      expect(restored.mode).toEqual(current.mode);
      await render(restored);
      const pending = editorWorkflowReducer(restored, { type: "saveStarted" });
      const failed = editorWorkflowReducer(pending, {
        type: "saveFailed",
        save: { kind: "error", message: "Offline" },
      });
      expect(failed.needsReview).toBe(true);
      await render(failed);
      expect(copies()[0]?.saved.needsReview).toBe(true);
      await act(async () => root.render(null));
    }
  });

  it("keeps an uncertain save paused after reload, even on an unchanged revision", async () => {
    const editing = { ...opened(), body: "Unconfirmed" };
    await render(editorWorkflowReducer(editing, { type: "saveStarted" }));
    await act(async () => root.render(null));
    await render(opened());
    await act(async () => recovery.restore());
    const action = dispatched.at(-1);
    if (!action) throw new Error("Missing recovery");
    const restored = editorWorkflowReducer(opened(), action);
    expect(restored.body).toBe("Unconfirmed");
    expect(restored.save.kind).toBe("unconfirmed");
  });

  it("asks to check for a new entry that was stored but not read back before a reload", async () => {
    const creating = editorWorkflowReducer(initialEditorWorkflowState, {
      type: "creationStarted",
      draft: { title: "New note" },
      body: "Written once",
      prefilled: true,
    });
    const saving = editorWorkflowReducer(creating, { type: "saveStarted" });
    await render(
      editorWorkflowReducer(saving, {
        type: "saveLanded",
        entityId: "new-note",
        outcome: { kind: "saved" },
      }),
    );
    const reopened = editorWorkflowReducer(initialEditorWorkflowState, {
      type: "creationStarted",
      draft: {},
    });
    await act(async () => root.render(null));
    await render(reopened);
    await act(async () => recovery.restore());
    const action = dispatched.at(-1);
    if (!action) throw new Error("Missing recovery");
    expect(editorWorkflowReducer(reopened, action).save).toEqual({
      kind: "unconfirmed",
      message: "Check Library before trying again.",
    });
  });

  it("checks the version of a translation even when the main entry is unchanged", async () => {
    const state = opened();
    if (state.mode.kind !== "edit") throw new Error("Missing entry");
    const current = editorWorkflowReducer(state, {
      type: "documentOpened",
      document: createEditorDocument({
        ...state.mode.entity,
        versions: [
          { language: "fr", texts: { title: "Notes" }, contentHash: "fr-2" },
        ],
      }),
    });
    keepDraft(localStorage, key, {
      draft: current.draft,
      body: current.body,
      versions: { fr: { title: "Mon brouillon" } },
      baseContentHash: "hash-1",
      baseVersionHashes: { fr: "fr-1" },
      savedAt: at,
      secretFields: [],
    });
    await render(current);
    await act(async () => recovery.restore());
    expect(dispatched.at(-1)).toMatchObject({
      type: "draftRestored",
      needsReview: true,
    });
  });

  it("keeps unsaved edits, without credentials, and forgets them once saved", async () => {
    const storage = localStorage;
    const edited = editorWorkflowReducer(
      editorWorkflowReducer(opened(), {
        type: "fieldChanged",
        descriptor: tokenField,
        raw: "s3cret",
      }),
      { type: "bodyChanged", body: "Typed, not saved" },
    );
    await render(edited);
    expect(copies()[0]?.saved.body).toBe("Typed, not saved");
    expect(storage.getItem(copies()[0]?.key ?? "")).not.toContain("s3cret");
    // Back to what is saved: nothing is kept.
    await render(opened());
    expect(copies()).toEqual([]);
  });

  it("moves edits made during creation to the assigned entry, not the next blank form", async () => {
    const creating = editorWorkflowReducer(initialEditorWorkflowState, {
      type: "creationStarted",
      draft: { title: "Field notes" },
      body: "Saved body",
      prefilled: true,
    });
    const pending = editorWorkflowReducer(creating, { type: "saveStarted" });
    const later = editorWorkflowReducer(pending, {
      type: "bodyChanged",
      body: "More text",
    });
    await render(later);
    expect(copies("post:create")[0]?.saved.body).toBe("More text");
    const saved = opened();
    if (saved.mode.kind !== "edit") throw new Error("Missing entry");
    await render(
      editorWorkflowReducer(later, {
        type: "documentOpened",
        document: createEditorDocument(saved.mode.entity),
        save: { kind: "saved" },
      }),
    );
    expect(copies()[0]?.saved.body).toBe("More text");
    expect(copies("post:create")).toEqual([]);
  });

  it("does not clear another tab's newer draft after creation", async () => {
    const creating = editorWorkflowReducer(initialEditorWorkflowState, {
      type: "creationStarted",
      draft: { title: "Field notes" },
      prefilled: true,
    });
    await render(editorWorkflowReducer(creating, { type: "saveStarted" }));
    const blank = draftKey("usr_alex", "post:create");
    keepDraft(localStorage, blank, {
      draft: {},
      body: "Other tab",
      savedAt: at,
      secretFields: [],
    });
    await render(opened());
    expect(recoverDraft(localStorage, blank, at)?.body).toBe("Other tab");
  });

  it("keeps competing writers independent and offers either copy without duplicate Home rows", async () => {
    const peer = createRoot(document.createElement("div"));
    try {
      await render({ ...opened(), body: "First" });
      await act(async () =>
        peer.render(<Probe editor={{ ...opened(), body: "Second" }} />),
      );
      await act(async () => {
        await new Promise((resolve) => setTimeout(resolve, 5));
      });
      expect(
        copies()
          .map((c) => c.saved.body)
          .sort(),
      ).toEqual(["First", "Second"]);
      expect(unfinishedWork(localStorage, "usr_alex", at)).toHaveLength(1);
      await act(async () => root.render(null));
      await render(opened());
      expect(recovery.offer?.position).toBe("Copy 1 of 2");
      await act(async () => recovery.next?.());
      expect(recovery.offer?.position).toBe("Copy 2 of 2");
      await act(async () => recovery.discard());
      expect(copies()).toHaveLength(1);
      await act(async () => recovery.restore());
      expect(dispatched.at(-1)).toMatchObject({
        type: "draftRestored",
        body: copies()[0]?.saved.body,
      });
    } finally {
      await act(async () => peer.unmount());
    }
  });

  it("does not erase a peer checkpoint on Undo, even with identical timestamps", async () => {
    await render({ ...opened(), body: "First" });
    keepDraft(localStorage, key, {
      body: "Peer",
      draft: {},
      savedAt: at,
      secretFields: [],
    });
    await render(opened());
    expect(copies().map((c) => c.saved.body)).toEqual(["Peer"]);
  });

  it("flushes only pending work on pagehide and never recreates a discard", async () => {
    await act(async () =>
      root.render(<Probe editor={{ ...opened(), body: "Just typed" }} />),
    );
    window.dispatchEvent(new window.Event("pagehide"));
    expect(copies()[0]?.saved.body).toBe("Just typed");
    recovery.forget();
    window.dispatchEvent(new window.Event("pagehide"));
    expect(copies()).toEqual([]);
  });

  it("offers the draft back once the stored version took its place", async () => {
    const draft = { ...opened(), body: "Mine" };
    await act(async () => root.render(<Probe editor={draft} />));
    const latest = opened();
    if (latest.mode.kind !== "edit") throw new Error("Not open");
    const document = createEditorDocument(latest.mode.entity);
    expect(recovery.flush?.()).toBe(true);
    await act(async () => recovery.setAside?.(document));
    await render(latest);
    expect(copies().map(({ saved }) => saved.body)).toEqual(["Mine"]);
    expect(recovery.offer).not.toBeNull();
    // What is written and saved next is a draft of its own.
    await render({ ...latest, body: "Written over theirs" });
    expect(copies()).toHaveLength(2);
    await render(latest);
    expect(copies().map(({ saved }) => saved.body)).toEqual(["Mine"]);
    await act(async () => recovery.restore());
    expect(dispatched.at(-1)).toMatchObject({
      type: "draftRestored",
      body: "Mine",
    });
  });

  it("says when this browser cannot keep all of a draft", async () => {
    await render(opened());
    expect(recovery.flush?.()).toBe(true);
    await render({ ...opened(), draft: { title: "Mine", token: "s3cret" } });
    expect(recovery.flush?.()).toBe(false);

    const storage = fullStorage();
    const draft = { ...opened(), body: "Too long to keep" };
    await act(async () =>
      root.render(<Probe editor={draft} storage={storage} />),
    );
    expect(recovery.flush?.()).toBe(false);
    storage.full = false;
    expect(recovery.flush?.()).toBe(true);
  });

  it("forgets a kept draft when it is discarded", async () => {
    const storage = localStorage;
    keepDraft(storage, key, {
      draft: {},
      body: "Unsaved body",
      savedAt: at,
      secretFields: [],
    });
    await render(opened());
    await act(async () => recovery.discard());
    expect(storage.getItem(key)).toBeNull();
    expect(recovery.offer).toBeNull();
    expect(dispatched).toEqual([]);
  });
});
