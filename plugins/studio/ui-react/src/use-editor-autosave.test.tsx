/** @jsxImportSource react */
import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import { Window } from "happy-dom";
import { installDomGlobals, type RestoreGlobals } from "@brains/test-utils";
import { act, createElement, useRef, type ReactElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import type { EntityDetail } from "./api";
import { createEditorDocument } from "./editor-document";
import {
  editorWorkflowReducer,
  hasUnsavedEditorChanges,
  initialEditorWorkflowState,
  type EditorWorkflowAction,
  type EditorWorkflowState,
} from "./editor-workflow";
import { useEditorAutosave } from "./use-editor-autosave";

const entry = (over: Partial<EntityDetail> = {}): EntityDetail => ({
  id: "post-1",
  entityType: "post",
  frontmatter: { title: "Post", status: "draft" },
  body: "A",
  contentHash: "v1",
  created: "2026-12-29T00:00:00Z",
  updated: "2026-12-29T00:00:00Z",
  versions: [{ language: "nl", texts: { title: "Stuk" }, contentHash: "nl1" }],
  ...over,
});

let restoreGlobals: RestoreGlobals;
let windowInstance: Window;
let root: Root;
let state: EditorWorkflowState;
let saves: number;
/** The one pause being waited for, if any. */
let pause: (() => void) | undefined;

function Probe(): ReactElement {
  const formRef = useRef<HTMLFormElement>(null);
  useEditorAutosave({
    autosaving: true,
    modeKind: state.mode.kind,
    publicationState: "draft",
    canEdit: true,
    hasUnsavedChanges: hasUnsavedEditorChanges(state),
    saveBlocked: false,
    saveKind: state.save.kind,
    draft: state.draft,
    body: state.body,
    versions: state.versions,
    formRef,
    save: () => {
      saves += 1;
    },
  });
  return createElement("form", { ref: formRef });
}

async function step(...actions: EditorWorkflowAction[]): Promise<void> {
  state = actions.reduce(editorWorkflowReducer, state);
  await act(async () => root.render(createElement(Probe)));
}

/** Typing stops: whatever waited for it runs. */
async function pauseTyping(): Promise<void> {
  const run = pause;
  pause = undefined;
  await act(async () => run?.());
}

beforeEach(async () => {
  windowInstance = new Window({ url: "http://brain.test/studio" });
  restoreGlobals = installDomGlobals(windowInstance, {
    HTMLInputElement: windowInstance.HTMLInputElement,
    HTMLTextAreaElement: windowInstance.HTMLTextAreaElement,
    HTMLSelectElement: windowInstance.HTMLSelectElement,
  });
  Object.assign(window, {
    setTimeout: (run: () => void) => {
      pause = run;
      return 1;
    },
    clearTimeout: () => {
      pause = undefined;
    },
  });
  const container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
  state = initialEditorWorkflowState;
  saves = 0;
  await step({
    type: "documentOpened",
    document: createEditorDocument(entry()),
  });
});

afterEach(async () => {
  await act(async () => root.unmount());
  windowInstance.close();
  restoreGlobals();
});

describe("saving a draft as it is typed", () => {
  it("saves the words typed after a save that could not be read back", async () => {
    await step({ type: "bodyChanged", body: "AB" });
    await pauseTyping();
    expect(saves).toBe(1);
    await step(
      { type: "saveStarted" },
      {
        type: "saveLanded",
        entityId: "post-1",
        outcome: { kind: "saved", noop: false },
      },
      { type: "readBackFailed", message: "Offline" },
      { type: "bodyChanged", body: "ABC" },
    );
    // This one only reads the entry back: nothing is written.
    await pauseTyping();
    expect(saves).toBe(2);
    // While that fails, it is not tried again without a change.
    await step({ type: "readBackFailed", message: "Offline" });
    expect(pause).toBeUndefined();

    await step({
      type: "documentOpened",
      document: createEditorDocument(entry({ body: "AB", contentHash: "v2" })),
      save: { kind: "saved" },
      keepEdits: true,
    });
    expect(state).toMatchObject({ body: "ABC", save: { kind: "idle" } });
    await pauseTyping();
    expect(saves).toBe(3);
  });

  it("saves a translation typed while the entry was being saved, and a refused one once", async () => {
    await step({ type: "bodyChanged", body: "AB" });
    await pauseTyping();
    await step({ type: "saveStarted" });
    await step(
      { type: "versionChanged", language: "nl", texts: { title: "Verhaal" } },
      {
        type: "saveLanded",
        entityId: "post-1",
        outcome: { kind: "saved", noop: false },
      },
      {
        type: "documentOpened",
        document: createEditorDocument(
          entry({ body: "AB", contentHash: "v2" }),
        ),
        save: { kind: "saved" },
        keepEdits: true,
      },
    );
    await pauseTyping();
    expect(saves).toBe(2);

    const outcome = {
      kind: "error",
      message: "Some translations were not saved.",
      versions: [{ language: "nl", message: "Too long" }],
    } as const;
    await step(
      { type: "saveStarted" },
      {
        type: "saveLanded",
        entityId: "post-1",
        outcome: { ...outcome, versions: [...outcome.versions] },
      },
      {
        type: "documentOpened",
        document: createEditorDocument(
          entry({ body: "AB", contentHash: "v2" }),
        ),
        save: { kind: "saved" },
        keepEdits: true,
      },
    );
    expect(state.save.kind).toBe("error");
    expect(pause).toBeUndefined();
  });
});
