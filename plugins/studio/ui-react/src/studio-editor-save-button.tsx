/** @jsxImportSource react */
import * as stylex from "@stylexjs/stylex";
import { Button } from "@brains/app-ui-react";
import type { ReactElement } from "react";
import { STUDIO_SAVE_REASON_ID } from "./editor-save-rule";
import { saveUnderWay } from "./editor-save-machine";
import type { EditorWorkflowState } from "./editor-workflow";
import { editorLayoutStyles as layout } from "./studio-editor-layout.styles";
import { headStyles } from "./studio-page-head.styles";
import { StudioPhoneIcon } from "./studio-phone-icon";

/** The editor's Save, or how the saving goes where the draft saves itself. */
export function StudioEditorSaveButton(props: {
  /** The editor's form: the phone's top bar holds this outside it. */
  formId: string;
  saveState: EditorWorkflowState["save"];
  hasUnsavedChanges: boolean;
  autosaving: boolean;
  creating: boolean;
  publishing: boolean;
  docked: boolean;
  saveBlocked: boolean;
  saveBlockReason: string | undefined;
}): ReactElement {
  const {
    formId,
    saveState,
    hasUnsavedChanges,
    autosaving,
    creating,
    publishing,
    docked,
    saveBlocked,
    saveBlockReason,
  } = props;
  const saveStatus = (
    <span
      className={`studio-editor-head-save-status ${stylex.props(headStyles.saveStatus).className ?? ""}`}
      role="status"
      aria-live="polite"
      title="Drafts save as you type (Ctrl+S or ⌘S saves now)"
    >
      {saveUnderWay(saveState.kind) ? (
        "Saving…"
      ) : saveState.kind === "error" ||
        saveState.kind === "unconfirmed" ||
        saveState.kind === "conflict" ? (
        "Not saved"
      ) : hasUnsavedChanges ? (
        docked ? (
          <span {...stylex.props(layout.unsaved)}>Unsaved</span>
        ) : (
          "Unsaved changes"
        )
      ) : (
        <>
          <span {...stylex.props(headStyles.phoneOnly)}>
            <StudioPhoneIcon name="saved" />
          </span>
          <span {...stylex.props(headStyles.savedLabel)}>Saved</span>
        </>
      )}
    </span>
  );
  return autosaving ? (
    saveStatus
  ) : (
    <Button
      type="submit"
      form={formId}
      className="studio-editor-head-save"
      variant={hasUnsavedChanges ? "default" : "outline"}
      title={`${creating ? "Create" : publishing ? "Publish changes" : "Save changes"} (Ctrl+S or ⌘S)`}
      aria-keyshortcuts="Control+s Meta+s"
      disabled={saveBlocked}
      {...(saveBlockReason && {
        "aria-describedby": STUDIO_SAVE_REASON_ID,
      })}
    >
      {saveUnderWay(saveState.kind) ? (
        creating ? (
          "Creating…"
        ) : publishing ? (
          "Publishing…"
        ) : (
          "Saving…"
        )
      ) : (
        <>
          {creating ? "Create" : publishing ? "Publish" : "Save"}
          {/* A phone's top bar has room for the page's name too. */}
          {!creating && (
            <span {...stylex.props(headStyles.phoneHidden)}> changes</span>
          )}
        </>
      )}
    </Button>
  );
}
