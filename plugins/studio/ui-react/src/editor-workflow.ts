import { slugify, truncateSlug } from "@brains/utils/string-utils";
import type { EntityIdPath } from "@brains/sdk/internal/entity-runtime";
import type { EntityDetail, FieldDescriptor, ValidationIssue } from "./api";
import { savedVersions, type EditorDocument } from "./editor-document";
import type { VersionError } from "./translation-mode";

export type SaveState =
  | { kind: "idle" }
  | {
      kind: "saving";
      submitted?: Pick<EditorDocument, "body" | "draft" | "versions"> & {
        writtenFrom?: string[];
      };
    }
  /** noop: the entity service skipped a byte-identical write. */
  | { kind: "saved"; noop?: boolean }
  /** conflictId: the conflict that holds the refused save, when one does. */
  | { kind: "conflict"; message: string; conflictId?: string }
  | {
      kind: "error";
      message: string;
      unconfirmed?: boolean;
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
  | { type: "saveStarted" }
  | {
      type: "saveFailed";
      save: Extract<SaveState, { kind: "conflict" | "error" }>;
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
  if (state.save.kind === "saving" && state.save.submitted) {
    const { body, draft, versions } = state.save.submitted;
    if (
      body !== state.body ||
      !same(draft, state.draft) ||
      !same(versions, state.versions)
    )
      return true;
  }
  if (
    Object.values(state.compoundFields ?? {}).some(
      (field) => field.pendingChanges,
    )
  )
    return true;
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
): Extract<SaveState, { kind: "error" }> {
  return {
    kind: "error",
    unconfirmed: true,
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

/** Apply only edits made after submission. The read-back owns the new revision
 * and any defaults or normalization, but never replaces newer typing. */
function afterSave(
  state: EditorWorkflowState,
  saved: EditorWorkflowState,
): EditorWorkflowState {
  const sent = state.save.kind === "saving" && state.save.submitted;
  if (!sent || saved.mode.kind !== "edit" || state.mode.kind === "browse")
    return saved;
  if (
    state.mode.kind === "edit" &&
    (state.mode.entity.id !== saved.mode.entity.id ||
      state.mode.entity.entityType !== saved.mode.entity.entityType)
  )
    return saved;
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
    ...saved,
    draft: merge(sent.draft, state.draft, saved.draft),
    ...(state.versions && {
      versions: merge(
        sent.versions ?? {},
        state.versions,
        saved.versions ?? {},
      ),
    }),
    ...(state.compoundFields && { compoundFields: state.compoundFields }),
    // The answers saved with the entry are the entry's; a later one is not yet.
    ...(state.writtenFrom &&
      state.writtenFrom !== sent.writtenFrom && {
        writtenFrom: state.writtenFrom,
      }),
  };
  if (state.body !== sent.body && state.body !== saved.body) {
    if (saved.body !== sent.body) conflict = true;
    next.body = state.body;
  }
  if (!hasUnsavedEditorChanges(next)) return saved;
  return conflict
    ? { ...next, needsReview: true, save: reviewDraft }
    : { ...next, save: { kind: "idle" } };
}

function withBrains(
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
      const opened: EditorWorkflowState = {
        mode: { kind: "edit", entity: action.document.entity },
        draft: action.document.draft,
        body: action.document.body,
        save: action.save ?? { kind: "idle" },
        deleteOpen: false,
        ...(action.document.versions && {
          versions: action.document.versions,
        }),
      };
      return action.save?.kind === "saved" ? afterSave(state, opened) : opened;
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
        ? {
            ...state,
            mode: {
              ...state.mode,
              segment:
                action.segment === ""
                  ? segmentFromTitle(state.draft["title"])
                  : action.segment,
              segmentFollowsTitle: action.segment === "",
            },
            save: state.save.kind === "saving" ? state.save : { kind: "idle" },
          }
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
            writtenFrom: withBrains(state.writtenFrom, action.brains),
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
        : {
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
              writtenFrom: withBrains(state.writtenFrom, action.writtenFrom),
            }),
            ...(action.needsReview && { needsReview: true }),
            save: action.needsReview
              ? reviewDraft
              : action.unconfirmed
                ? unconfirmedSave(state.mode.kind === "create")
                : { kind: "idle" },
          };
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
    case "saveStarted":
      return state.mode.kind === "browse"
        ? state
        : {
            ...state,
            save: {
              kind: "saving",
              submitted: {
                draft: state.draft,
                body: state.body,
                ...(state.versions && { versions: state.versions }),
                ...(state.writtenFrom && { writtenFrom: state.writtenFrom }),
              },
            },
          };
    case "saveFailed":
      return state.mode.kind === "browse"
        ? state
        : { ...state, save: action.save };
    case "deleteRequested":
      return state.mode.kind === "edit"
        ? { ...state, deleteOpen: true }
        : state;
    case "deleteCancelled":
      return state.deleteOpen ? { ...state, deleteOpen: false } : state;
    case "deleteSucceeded":
      return state.mode.kind === "edit" ? initialEditorWorkflowState : state;
    case "deleteFailed":
      return state.mode.kind === "edit"
        ? {
            ...state,
            deleteOpen: false,
            save: action.save,
          }
        : state;
  }
}
