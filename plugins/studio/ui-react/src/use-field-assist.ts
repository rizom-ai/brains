import { useState, type Dispatch } from "react";
import type { StudioApi, StudioTypeCapabilities } from "./api";
import {
  editorDocumentKey,
  type EditorWorkflowAction,
  type EditorWorkflowState,
} from "./editor-workflow";
import {
  entryAssistStep,
  fieldAssistMachine,
  IDLE_FIELD,
  type EntryAssist,
  type FieldAssist,
  type FieldAssistStep,
  type FieldAssistVariant,
} from "./field-assist-machine";
import { errorMessage } from "./ui-utils";

/** What the brain is asked to write for the fields of the open entry. */
export interface FieldAssistState {
  of: (field: string) => FieldAssist;
  run: (variant: FieldAssistVariant, field: string) => void;
  /** Put what it suggests in the field. */
  apply: (field: string) => void;
  discard: (field: string) => void;
}

/**
 * A suggestion belongs to the entry and the field it was asked for: it shows
 * there only, through any save, until it is applied, discarded, or another
 * entry is asked about.
 */
export function useFieldAssist(input: {
  api: StudioApi;
  entityType: string | null;
  editor: EditorWorkflowState;
  capabilities: StudioTypeCapabilities | undefined;
  dispatchEditor: Dispatch<EditorWorkflowAction>;
}): FieldAssistState {
  const { api, entityType, editor, capabilities, dispatchEditor } = input;
  const { mode, body } = editor;
  const [held, hold] = useState<EntryAssist>({ entry: null, fields: {} });
  const open =
    entityType && mode.kind === "edit"
      ? {
          entityType,
          id: mode.entity.id,
          entry: editorDocumentKey(entityType, mode),
        }
      : null;
  const move = (
    entry: string,
    field: string,
    step: FieldAssistStep,
    next: FieldAssist,
  ): void => hold((now) => entryAssistStep(now, { entry, field }, step, next));
  const of = (field: string): FieldAssist =>
    (held.entry === open?.entry ? held.fields[field] : undefined) ?? IDLE_FIELD;
  const discard = (field: string): void => {
    if (open) move(open.entry, field, "putAway", IDLE_FIELD);
  };
  return {
    of,
    discard,
    run: (variant, field): void => {
      if (
        !open ||
        capabilities?.canUpdate !== true ||
        capabilities.canAssist !== true ||
        body.trim().length === 0 ||
        !fieldAssistMachine.can(of(field).kind, "ask")
      )
        return;
      const { entry } = open;
      move(entry, field, "ask", { kind: "loading" });
      void api
        .requestFieldAssist({
          variant,
          entityType: open.entityType,
          id: open.id,
          targetField: field,
        })
        .then(
          (response) =>
            move(entry, field, "suggest", {
              kind: "suggested",
              suggestion:
                response.variant === "summarize"
                  ? response.suggestion
                  : response.suggestions,
            }),
          (cause: unknown) =>
            move(entry, field, "fail", {
              kind: "error",
              message: errorMessage(cause),
            }),
        );
    },
    apply: (field): void => {
      const state = of(field);
      if (state.kind !== "suggested") return;
      dispatchEditor({
        type: "fieldAssistApplied",
        field,
        suggestion: state.suggestion,
      });
      discard(field);
    },
  };
}
