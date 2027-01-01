import { formatLabel } from "@brains/utils/string-utils";
import { GROUPING_DEFINITIONS_TYPE } from "../../src/grouping-definitions-contract";
import {
  hasInvalidEditorFields,
  type EditorWorkflowState,
} from "./editor-workflow";
import { saveUnderWay } from "./editor-save-machine";
import type { StudioAppModel } from "./studio-app-model";
import { isFieldVisible } from "./field-visibility";
import { headingTitleField } from "./heading-title";
import { isDestinationIssue } from "./new-entry";

export type EditorSaveModel = Pick<
  StudioAppModel,
  "canEdit" | "destinationBlocked" | "selectedEntityType" | "entitySchema"
> &
  Partial<Pick<StudioAppModel, "presentation" | "fieldIssues">>;

/** The element that says why save refuses; the save button points at it. */
export const STUDIO_SAVE_REASON_ID = "studio-save-reason";

/** Why save refuses, in words for the author; undefined when it does not. */
export function editorSaveBlockReason(
  editor: EditorWorkflowState,
  model: EditorSaveModel,
  hasUnsavedChanges: boolean,
): string | undefined {
  if (!isEditorSaveBlocked(editor, model, hasUnsavedChanges)) return undefined;
  const refused = (model.fieldIssues ?? []).filter(
    (issue) => !isDestinationIssue(issue),
  );
  const highlighted = new Set<PropertyKey | undefined>(
    model.entitySchema.fields
      .filter((field) => isFieldVisible(field, editor.draft))
      .map(({ name }) => name),
  );
  if (
    hasInvalidEditorFields(editor) ||
    refused.some(({ path }) => highlighted.has(path[0]))
  )
    return "Fix the highlighted fields first.";
  // Refused in the text, where no field shows it.
  const [elsewhere] = refused;
  if (elsewhere) {
    const [place] = elsewhere.path;
    return typeof place !== "string" || place === "body"
      ? elsewhere.message
      : `${formatLabel(place)}: ${elsewhere.message}`;
  }
  if (model.destinationBlocked && editor.mode.kind === "create")
    return model.presentation &&
      headingTitleField(model.entitySchema, model.presentation)
      ? "Give this entry a title to create it."
      : "Name the file to create this entry.";
  return undefined;
}

/**
 * Whether the editor's save — the Save button, the form submit and Ctrl/⌘+S —
 * must refuse. Documents that write even when unchanged (a new singleton, the
 * grouping definitions) only save once something changed.
 */
export function isEditorSaveBlocked(
  editor: EditorWorkflowState,
  model: EditorSaveModel,
  hasUnsavedChanges: boolean,
): boolean {
  const definitions = model.selectedEntityType === GROUPING_DEFINITIONS_TYPE;
  const savesOnlyChanges =
    definitions ||
    (editor.mode.kind === "create" && model.entitySchema.isSingleton);
  return (
    !model.canEdit ||
    hasInvalidEditorFields(editor) ||
    (definitions && !model.entitySchema.groupingDefinitions) ||
    model.destinationBlocked ||
    saveUnderWay(editor.save.kind) ||
    (savesOnlyChanges && !hasUnsavedChanges)
  );
}
