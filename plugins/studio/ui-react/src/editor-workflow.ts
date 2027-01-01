import { stepped } from "@brains/utils/state-machine";
import { slugify, truncateSlug } from "@brains/utils/string-utils";
import type { EntityIdPath } from "@brains/sdk/internal/entity-runtime";
import type { EntityDetail, FieldDescriptor, ValidationIssue } from "./api";
import {
  createEditorDocument,
  savedVersions,
  type EditorDocument,
} from "./editor-document";
import { saveMachine } from "./editor-save-machine";
import type { VersionError } from "./translation-mode";

/** The document's texts at one moment. */
type EditorTexts = Pick<EditorDocument, "body" | "draft" | "versions"> & {
  writtenFrom?: string[];
};

interface PendingSave {
  /** What the save sent: anything else in the draft was typed since. */
  submitted?: EditorTexts;
  /** A delete refused while the save was under way, said once it ends. */
  deleteRefused?: string;
}

interface StoredSave extends PendingSave {
  /** The entry it was stored as. */
  entityId: string;
  /** How the save ends once what it stored is read back. */
  outcome: SaveOutcome;
}

/** How a write that was stored ends: whole, or with translations refused. */
export type SaveOutcome = Extract<SaveState, { kind: "saved" | "error" }>;

export type SaveState =
  | { kind: "idle" }
  | ({ kind: "saving" } & PendingSave)
  | ({ kind: "reading" } & StoredSave)
  /** message: why what was stored could not be read back. */
  | ({ kind: "unread"; message: string } & StoredSave)
  /** noop: the entity service skipped a byte-identical write. */
  | { kind: "saved"; noop?: boolean }
  | { kind: "conflict"; message: string }
  /** The answer to the write went missing: it may or may not be stored. */
  | { kind: "unconfirmed"; message: string }
  | {
      kind: "error";
      message: string;
      acknowledgement?: string;
      issues?: ValidationIssue[];
      /** The language versions the save could not write, and why. */
      versions?: VersionError[];
    };

export type EditorMode =
  | { kind: "browse" }
  | { kind: "edit"; entity: EntityDetail }
  | {
      kind: "create";
      prefix?: EntityIdPath | null;
      /** Inbox titles must never become file names or navigation hints. */
      inboxId?: string;
      segment?: string;
      /** The file name is the title's, until one is typed by hand. */
      segmentFollowsTitle?: boolean;
      /** Automatically opened singleton creation is clean until edited. */
      initial?: { draft: string; body: string };
    };

/** Studio submits segments; only the server encodes stored identity. */

/** A file name made from a title, short enough to read in a path. */
function segmentFromTitle(title: unknown): string {
  return truncateSlug(slugify(typeof title === "string" ? title : ""), 80);
}
/** Distinguishes one open document from another, for keys that reset per document. */
export function editorDocumentKey(
  entityType: string,
  mode: EditorMode,
): string {
  return `${entityType}:${mode.kind === "edit" ? mode.entity.id : "create"}`;
}

export function creationIdPath(mode: EditorMode): EntityIdPath | null {
  if (mode.kind !== "create") return null;
  if (mode.inboxId) return [mode.inboxId];
  if (mode.segment === undefined) return null;
  return mode.prefix
    ? [mode.prefix[0], ...mode.prefix.slice(1), mode.segment]
    : [mode.segment];
}

export interface EditorWorkflowState {
  mode: EditorMode;
  draft: Record<string, unknown>;
  body: string;
  save: SaveState;
  /** A failed write must not re-enable autosave over a newer revision. */
  needsReview?: boolean;
  /** The conflicts the brain keeps this draft's refused saves in. Each holds
   * an older text than the draft: they go once it is saved or given up. */
  refusedSaves?: string[];
  /** The brains whose answers were put into the draft since it was saved. */
  writtenFrom?: string[];
  deleteOpen: boolean;
  /** The entry's language versions by language, as edited; absent for a
   * type with nothing to translate and for an entry not yet saved. */
  versions?: Record<string, Record<string, unknown>>;
  /** Local compound-field drafts may not have a lossless serializable value yet. */
  compoundFields?: Record<
    string,
    { pendingChanges: boolean; invalid: boolean }
  >;
}

export type EditorWorkflowAction =
  | { type: "collectionChanged" }
  | {
      type: "documentOpened";
      document: EditorDocument;
      save?: SaveState;
      /** A review read must not replace edits or a different open made in flight. */
      ifUnchanged?: EditorWorkflowState;
      /** The open entry read again: what was typed over it is kept. */
      keepEdits?: boolean;
    }
  | {
      type: "creationStarted";
      singleton?: boolean;
      /** Content handed over to the new entry counts as unsaved work. */
      prefilled?: boolean;
      inboxId?: string;
      draft: Record<string, unknown>;
      body?: string | undefined;
      prefix?: EntityIdPath | null;
    }
  | { type: "segmentChanged"; segment: string }
  | { type: "browseRequested" }
  | { type: "fieldChanged"; descriptor: FieldDescriptor; raw: unknown }
  | { type: "fieldAssistApplied"; field: string; suggestion: string | string[] }
  | { type: "bodyChanged"; body: string }
  /** An answer was put into the draft, holding what these brains shared. */
  | { type: "answerApplied"; brains: readonly string[] }
  /** One language's version, as edited. */
  | { type: "versionChanged"; language: string; texts: Record<string, unknown> }
  /** Unsaved edits kept in this browser, brought back over the open entry. */
  | {
      type: "draftRestored";
      unconfirmed?: boolean;
      inboxId?: string;
      needsReview?: boolean;
      writtenFrom?: string[] | undefined;
      draft: Record<string, unknown>;
      body: string;
      versions?: Record<string, Record<string, unknown>> | undefined;
    }
  | {
      type: "compoundFieldStateChanged";
      field: string;
      pendingChanges: boolean;
      invalid: boolean;
    }
  /** over: the version the person compared the draft with and chose to replace. */
  | { type: "saveStarted"; over?: EntityDetail }
  /** The person chose the stored version over the draft. */
  | { type: "latestTaken"; document: EditorDocument }
  /** The write is stored; what it stored is read back next. */
  | { type: "saveLanded"; entityId: string; outcome: SaveOutcome }
  | { type: "readBackFailed"; message: string }
  | {
      type: "saveFailed";
      save: Extract<SaveState, { kind: "conflict" | "error" | "unconfirmed" }>;
      /** The conflict that holds the refused save, when one does. */
      conflictId?: string;
    }
  | { type: "deleteRequested" }
  | { type: "deleteCancelled" }
  | { type: "deleteSucceeded" }
  /** save: what the open entry shows; a conflict when it changed since
   * it was opened, as a stale save shows. */
  | {
      type: "deleteFailed";
      save: Extract<SaveState, { kind: "conflict" | "error" }>;
    };

/** Apply a widget value without replacing edits made to other draft fields. */
export function applyFieldChange(
  draft: Record<string, unknown>,
  descriptor: FieldDescriptor,
  raw: unknown,
): Record<string, unknown> {
  const next = { ...draft };
  if (raw === "") {
    // A text whose empty value is a value keeps it.
    if (descriptor.empty === true) next[descriptor.name] = "";
    else delete next[descriptor.name];
    return next;
  }
  if (descriptor.widget === "boolean") {
    next[descriptor.name] = raw === true;
    return next;
  }
  if (descriptor.widget === "number") {
    next[descriptor.name] = Number(raw);
    return next;
  }
  next[descriptor.name] = raw;
  return next;
}

export const initialEditorWorkflowState: EditorWorkflowState = {
  mode: { kind: "browse" },
  draft: {},
  body: "",
  save: { kind: "idle" },
  deleteOpen: false,
};

export function hasInvalidEditorFields(state: EditorWorkflowState): boolean {
  return Object.values(state.compoundFields ?? {}).some(
    (field) => field.invalid || field.pendingChanges,
  );
}

/** A value with its keys in one order, so equal texts compare equal. */
function canonical(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(canonical);
  if (typeof value !== "object" || value === null) return value;
  return Object.fromEntries(
    Object.entries(value)
      .sort(([left], [right]) => left.localeCompare(right))
      .map(([key, item]) => [key, canonical(item)]),
  );
}

/** Whether a language's version holds other texts than it was opened with;
 * a version with no text is one never written. */
export function versionChanged(
  edited: Record<string, unknown> | undefined,
  saved: Record<string, unknown> | undefined,
): boolean {
  return (
    JSON.stringify(canonical(edited ?? {})) !==
    JSON.stringify(canonical(saved ?? {}))
  );
}

/** The languages whose versions changed since the entry was opened. */
export function changedVersions(state: EditorWorkflowState): string[] {
  if (state.mode.kind !== "edit" || !state.versions) return [];
  const saved = savedVersions(state.mode.entity) ?? {};
  return [
    ...new Set([...Object.keys(state.versions), ...Object.keys(saved)]),
  ].filter((language) =>
    versionChanged(state.versions?.[language], saved[language]),
  );
}

/** Whether leaving the current route would discard an editor draft. */
export function hasUnsavedEditorChanges(state: EditorWorkflowState): boolean {
  if (state.mode.kind === "browse") return false;
  // Undoing the submitted edit is itself new work until its receipt arrives.
  const sent = "submitted" in state.save ? state.save.submitted : undefined;
  if (
    sent &&
    (sent.body !== state.body ||
      !same(sent.draft, state.draft) ||
      !same(sent.versions, state.versions))
  )
    return true;
  if (
    Object.values(state.compoundFields ?? {}).some(
      (field) => field.pendingChanges,
    )
  )
    return true;
  // All of it is stored; only the version it was stored as is not known.
  if (sent && state.save.kind === "unread")
    return state.save.outcome.kind === "error";
  if (state.mode.kind === "create") {
    const initial = state.mode.initial;
    if (!initial) return true;
    return (
      Boolean(state.mode.segment) ||
      state.body !== initial.body ||
      JSON.stringify(state.draft) !== initial.draft
    );
  }
  return entryChanged(state) || changedVersions(state).length > 0;
}

/** Whether an open entry's own fields or body changed, its language
 * versions aside. */
export function entryChanged(state: EditorWorkflowState): boolean {
  return (
    state.mode.kind === "edit" &&
    (state.body !== state.mode.entity.body ||
      JSON.stringify(state.draft) !==
        JSON.stringify(state.mode.entity.frontmatter))
  );
}

export function unconfirmedSave(
  creating: boolean,
): Extract<SaveState, { kind: "unconfirmed" }> {
  return {
    kind: "unconfirmed",
    message: creating
      ? "Check Library before trying again."
      : "Check the saved entry before trying again.",
  };
}

const reviewDraft: SaveState = {
  kind: "conflict",
  message:
    "Your draft is based on an older version. Compare changes before saving. Autosave is paused.",
};

/** The same texts in the object already held: autosave tries each draft
 * once, and tells one from another by its object. */
function asHeld<T extends object>(held: T, texts: T): T {
  return JSON.stringify(held) === JSON.stringify(texts) ? held : texts;
}

/** The open entry read again. What was typed since `base` is kept over it; a
 * text both sides changed waits for the person to review it. */
function withEdits(
  state: EditorWorkflowState,
  opened: EditorWorkflowState,
  base: EditorTexts,
): { next: EditorWorkflowState; conflict: boolean } {
  let conflict = false;
  function merge<T>(
    before: Record<string, T>,
    edited: Record<string, T>,
    latest: Record<string, T>,
  ): Record<string, T> {
    if (before === edited) return latest;
    const result = { ...latest };
    for (const key of new Set([
      ...Object.keys(before),
      ...Object.keys(edited),
    ])) {
      if (same(edited[key], before[key]) || same(edited[key], latest[key]))
        continue;
      if (!same(latest[key], before[key])) conflict = true;
      const value = edited[key];
      if (value === undefined) delete result[key];
      else result[key] = value;
    }
    return result;
  }
  const next = {
    ...opened,
    draft: asHeld(state.draft, merge(base.draft, state.draft, opened.draft)),
    ...(state.versions && {
      versions: asHeld(
        state.versions,
        merge(base.versions ?? {}, state.versions, opened.versions ?? {}),
      ),
    }),
    ...(state.compoundFields && { compoundFields: state.compoundFields }),
    // The answers saved with the entry are the entry's; a later one is not yet.
    ...(state.writtenFrom &&
      state.writtenFrom !== base.writtenFrom && {
        writtenFrom: state.writtenFrom,
      }),
  };
  if (state.body !== base.body && state.body !== opened.body) {
    if (opened.body !== base.body) conflict = true;
    next.body = state.body;
  }
  return { next, conflict };
}

/** The draft as it is, over the version the person compared it with. A
 * translation changed on both sides is not in that comparison: it still names
 * the version it was opened with, so the brain refuses it, not overwrites. */
export function draftOver(
  state: EditorWorkflowState,
  latest: EntityDetail,
): EditorWorkflowState {
  if (state.mode.kind !== "edit") return state;
  const opened = state.mode.entity;
  const before = savedVersions(opened);
  const stored = savedVersions(latest);
  const edited = changedVersions(state);
  const unseen = edited.filter((language) =>
    versionChanged(stored?.[language], before?.[language]),
  );
  return {
    ...state,
    mode: {
      kind: "edit",
      entity:
        unseen.length > 0
          ? withRefusedAsOpened(latest, opened, new Set(unseen))
          : latest,
    },
    // If this save fails too, the next one asks again.
    needsReview: true,
    ...(state.versions && {
      versions: {
        ...stored,
        ...Object.fromEntries(
          edited.map((language) => [
            language,
            state.versions?.[language] ?? {},
          ]),
        ),
      },
    }),
  };
}

/** The entry read again with no save to settle: something else changed it, as
 * a workspace step or a change to who may read it does. */
function readAgain(
  state: EditorWorkflowState,
  opened: EditorWorkflowState,
): EditorWorkflowState {
  if (state.mode.kind !== "edit") return opened;
  const { entity } = state.mode;
  const versions = savedVersions(entity);
  const { next: merged, conflict } = withEdits(state, opened, {
    draft: entity.frontmatter,
    body: entity.body,
    ...(versions && { versions }),
  });
  const next = {
    ...merged,
    ...(state.refusedSaves && { refusedSaves: state.refusedSaves }),
  };
  const needsReview = conflict || state.needsReview === true;
  // The save under way still has to say how it ended.
  if (state.save.kind === "saving")
    return {
      ...next,
      save: state.save,
      deleteOpen: state.deleteOpen,
      ...(needsReview && { needsReview }),
    };
  if (!hasUnsavedEditorChanges(next)) return opened;
  if (needsReview) return { ...next, needsReview, save: reviewDraft };
  return state.save.kind === "conflict" ||
    state.save.kind === "error" ||
    state.save.kind === "unconfirmed"
    ? { ...next, save: state.save }
    : next;
}

/** The entry with each refused translation as it was opened, so the next save
 * of it still names the version the person saw. */
function withRefusedAsOpened(
  latest: EntityDetail,
  opened: EntityDetail,
  refused: ReadonlySet<string>,
): EntityDetail {
  return {
    ...latest,
    versions: [
      ...(latest.versions ?? []).filter((v) => !refused.has(v.language)),
      ...(opened.versions ?? []).filter((v) => refused.has(v.language)),
    ],
  };
}

/** What a save stored, read back. It owns the new revision and any defaults
 * or normalization, but never replaces newer typing. */
function readBack(
  state: EditorWorkflowState,
  save: Extract<SaveState, { kind: "reading" | "unread" }>,
  read: EditorDocument,
): EditorWorkflowState {
  const { submitted, outcome, deleteRefused } = save;
  const refused = new Set(
    outcome.kind === "error"
      ? outcome.versions?.map(({ language }) => language)
      : [],
  );
  const before = state.mode.kind === "edit" ? state.mode.entity : undefined;
  const document =
    before && refused.size > 0
      ? createEditorDocument(withRefusedAsOpened(read.entity, before, refused))
      : read;
  const opened: EditorWorkflowState = { ...open(document), save };
  const settled = moved(
    opened,
    "settle",
    outcome.kind === "saved" ? outcome : { kind: "saved" },
  );
  const { next, conflict } = withEdits(
    state,
    settled,
    submitted
      ? {
          ...submitted,
          ...(submitted.versions && {
            versions: Object.fromEntries([
              ...Object.entries(submitted.versions).filter(
                ([language]) => !refused.has(language),
              ),
              ...Object.entries((before && savedVersions(before)) ?? {}).filter(
                ([language]) => refused.has(language),
              ),
            ]),
          }),
        }
      : {
          draft: state.draft,
          body: state.body,
          ...(state.versions && { versions: state.versions }),
        },
  );
  const unsaved = hasUnsavedEditorChanges(next);
  const kept = unsaved ? { ...next, save } : opened;
  if (unsaved && conflict)
    return moved({ ...kept, needsReview: true }, "review", reviewDraft);
  if (unsaved && outcome.kind === "error")
    return moved(kept, "refuse", outcome);
  if (deleteRefused !== undefined)
    return moved(kept, "refuse", { kind: "error", message: deleteRefused });
  return unsaved ? moved(kept, "keepTyping", { kind: "idle" }) : settled;
}

/** The document as it opens, with nothing typed in it. */
function open(document: EditorDocument): EditorWorkflowState {
  return {
    mode: { kind: "edit", entity: document.entity },
    draft: document.draft,
    body: document.body,
    save: { kind: "idle" },
    deleteOpen: false,
    ...(document.versions && { versions: document.versions }),
  };
}

/** The document with its save moved on, unchanged when the step may not be
 * taken from where the save stands. */
function moved(
  state: EditorWorkflowState,
  step: Parameters<typeof saveMachine.next>[1],
  save: SaveState,
): EditorWorkflowState {
  return { ...state, save: stepped(saveMachine, state.save, step, save) };
}

/** The write is stored; its texts stay held until they are read back. */
function landed(
  state: EditorWorkflowState,
  entityId: string,
  outcome: SaveOutcome,
): EditorWorkflowState {
  return state.save.kind === "saving"
    ? moved(state, "land", {
        ...state.save,
        kind: "reading",
        entityId,
        outcome,
      })
    : state;
}

function failStep(
  save: Extract<SaveState, { kind: "conflict" | "error" | "unconfirmed" }>,
): "review" | "refuse" | "doubt" {
  if (save.kind === "unconfirmed") return "doubt";
  return save.kind === "conflict" ? "review" : "refuse";
}

function withAdded(
  held: readonly string[] | undefined,
  added: readonly string[],
): string[] {
  return [...new Set([...(held ?? []), ...added])];
}

function same(left: unknown, right: unknown): boolean {
  return (
    left === right ||
    JSON.stringify(canonical(left)) === JSON.stringify(canonical(right))
  );
}

export function editorWorkflowReducer(
  state: EditorWorkflowState,
  action: EditorWorkflowAction,
): EditorWorkflowState {
  switch (action.type) {
    case "collectionChanged":
      return initialEditorWorkflowState;
    case "documentOpened": {
      if (action.ifUnchanged && action.ifUnchanged !== state) return state;
      const { document, save = { kind: "idle" } } = action;
      const { entity } = document;
      const opened = { ...open(document), save };
      if (
        state.mode.kind === "browse" ||
        (state.mode.kind === "edit" &&
          (state.mode.entity.id !== entity.id ||
            state.mode.entity.entityType !== entity.entityType))
      )
        return opened;
      const current =
        save.kind === "saved" ? landed(state, entity.id, save) : state;
      if (current.save.kind === "reading" || current.save.kind === "unread")
        return readBack(current, current.save, document);
      return action.keepEdits || current.save.kind === "saving"
        ? readAgain(current, opened)
        : opened;
    }
    case "creationStarted":
      if (state.mode.kind !== "browse") return state;
      return {
        mode: {
          kind: "create",
          ...(!action.prefilled && {
            initial: {
              draft: JSON.stringify(action.draft),
              body: action.body ?? "",
            },
          }),
          ...(action.inboxId && { inboxId: action.inboxId }),
          ...(action.prefix !== undefined && {
            prefix: action.prefix,
            segment: segmentFromTitle(action.draft["title"]),
            segmentFollowsTitle: true,
          }),
        },
        draft: action.draft,
        body: action.body ?? "",
        save: { kind: "idle" },
        deleteOpen: false,
      };
    case "segmentChanged":
      // Clearing a typed file name hands it back to the title.
      return state.mode.kind === "create"
        ? moved(
            {
              ...state,
              mode: {
                ...state.mode,
                segment:
                  action.segment === ""
                    ? segmentFromTitle(state.draft["title"])
                    : action.segment,
                segmentFollowsTitle: action.segment === "",
              },
            },
            "edit",
            { kind: "idle" },
          )
        : state;
    case "browseRequested":
      return initialEditorWorkflowState;
    case "fieldChanged": {
      if (state.mode.kind === "browse") return state;
      const draft = applyFieldChange(
        state.draft,
        action.descriptor,
        action.raw,
      );
      return state.mode.kind === "create" &&
        state.mode.segmentFollowsTitle === true &&
        action.descriptor.name === "title"
        ? {
            ...state,
            draft,
            mode: { ...state.mode, segment: segmentFromTitle(draft["title"]) },
          }
        : { ...state, draft };
    }
    case "fieldAssistApplied":
      return state.mode.kind === "browse"
        ? state
        : {
            ...state,
            draft: { ...state.draft, [action.field]: action.suggestion },
          };
    case "bodyChanged":
      return state.mode.kind === "browse"
        ? state
        : { ...state, body: action.body };
    case "answerApplied":
      return state.mode.kind === "browse" || action.brains.length === 0
        ? state
        : {
            ...state,
            writtenFrom: withAdded(state.writtenFrom, action.brains),
          };
    case "versionChanged":
      return state.versions
        ? {
            ...state,
            versions: { ...state.versions, [action.language]: action.texts },
          }
        : state;
    case "draftRestored":
      // Fields kept out of the browser, such as credentials, stay as opened.
      return state.mode.kind === "browse"
        ? state
        : moved(
            {
              ...state,
              ...(state.mode.kind === "create" &&
                action.inboxId && {
                  mode: { kind: "create", inboxId: action.inboxId },
                }),
              draft: { ...state.draft, ...action.draft },
              body: action.body,
              ...(state.versions &&
                action.versions && {
                  versions: { ...state.versions, ...action.versions },
                }),
              ...(action.writtenFrom && {
                writtenFrom: withAdded(state.writtenFrom, action.writtenFrom),
              }),
              ...(action.needsReview && { needsReview: true }),
            },
            action.needsReview
              ? "review"
              : action.unconfirmed
                ? "doubt"
                : "edit",
            action.needsReview
              ? reviewDraft
              : action.unconfirmed
                ? unconfirmedSave(state.mode.kind === "create")
                : { kind: "idle" },
          );
    case "compoundFieldStateChanged":
      return state.mode.kind === "browse"
        ? state
        : {
            ...state,
            compoundFields: {
              ...state.compoundFields,
              [action.field]: {
                pendingChanges: action.pendingChanges,
                invalid: action.invalid,
              },
            },
          };
    case "saveStarted": {
      const step = action.over ? "keepMine" : "start";
      if (
        state.mode.kind === "browse" ||
        !saveMachine.can(state.save.kind, step)
      )
        return state;
      const from = action.over ? draftOver(state, action.over) : state;
      return moved(from, step, {
        kind: "saving",
        submitted: {
          draft: from.draft,
          body: from.body,
          ...(from.versions && { versions: from.versions }),
          ...(from.writtenFrom && { writtenFrom: from.writtenFrom }),
        },
      });
    }
    case "latestTaken":
      return state.mode.kind === "edit" &&
        saveMachine.can(state.save.kind, "takeLatest")
        ? moved({ ...open(action.document), save: state.save }, "takeLatest", {
            kind: "idle",
          })
        : state;
    case "saveLanded":
      return state.mode.kind === "browse"
        ? state
        : landed(state, action.entityId, action.outcome);
    case "readBackFailed":
      if (state.save.kind === "unread")
        return { ...state, save: { ...state.save, message: action.message } };
      return state.save.kind === "reading"
        ? moved(state, "loseRead", {
            ...state.save,
            kind: "unread",
            message: action.message,
          })
        : state;
    case "saveFailed":
      return state.mode.kind === "browse"
        ? state
        : moved(
            action.conflictId === undefined
              ? state
              : {
                  ...state,
                  refusedSaves: withAdded(state.refusedSaves, [
                    action.conflictId,
                  ]),
                },
            failStep(action.save),
            action.save,
          );
    case "deleteRequested":
      return state.mode.kind === "edit"
        ? { ...state, deleteOpen: true }
        : state;
    case "deleteCancelled":
      return state.deleteOpen ? { ...state, deleteOpen: false } : state;
    case "deleteSucceeded":
      return state.mode.kind === "edit" ? initialEditorWorkflowState : state;
    case "deleteFailed": {
      if (state.mode.kind !== "edit") return state;
      const { message } = action.save;
      const closed = { ...state, deleteOpen: false };
      // What the save sent is still needed to tell what was typed since.
      if (state.save.kind === "saving" || state.save.kind === "reading")
        return { ...closed, save: { ...state.save, deleteRefused: message } };
      if (state.save.kind === "unread")
        return { ...closed, save: { ...state.save, message } };
      return moved(closed, failStep(action.save), action.save);
    }
  }
}
