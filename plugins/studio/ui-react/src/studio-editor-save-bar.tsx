/** @jsxImportSource react */
import { StudioAskToggle } from "./studio-ask-toggle";
import { StudioCommentsToggle } from "./studio-comments-toggle";
import { Button } from "@brains/app-ui-react";
import type { ReactElement, ReactNode } from "react";
import type { EntityDetail } from "./api";
import type { StudioAppViewProps } from "./app-view-props";
import { createEditorDocument } from "./editor-document";
import { editorSaveLabel, SaveStateNotice } from "./editor-status";
import type { StudioAppModel } from "./studio-app-model";
import {
  STUDIO_SAVE_REASON_ID,
  editorSaveBlockReason,
} from "./editor-save-rule";
import { StudioConflictRecovery } from "./studio-conflict-recovery";
import { editorLayoutStyles as layout } from "./studio-editor-layout.styles";
import {
  editorClassName as editorClass,
  editorStyles,
} from "./studio-editor.styles";
import { StudioStatus } from "./studio-status";

/** The editor's footer: one line on where the save stands and why. */
export function StudioEditorSaveBar(
  props: StudioAppViewProps & {
    model: StudioAppModel;
    autosaving: boolean;
    onRevealField: (field: HTMLElement) => void;
    /** Saves the draft over a version the person chose to replace. */
    saveOver: (latest: EntityDetail) => void;
    saveBlocked: boolean;
    draftOffer: ReactNode;
    children: ReactNode;
  },
): ReactElement {
  const { editor, syncStatus, hasUnsavedChanges, dispatchEditor } = props;
  const { mode, draft, body, save: saveState, refusedSaves = [] } = editor;
  const { entitySchema, presentation, canEdit } = props.model;
  const site =
    props.model.selectedEntityType === "post" &&
    props.model.publicationState === "published" &&
    props.model.canPublish
      ? props.workspaces.find(
          (workspace) => workspace.id === "site-builder:site",
        )
      : undefined;
  const saveBlockReason =
    canEdit || presentation === "split"
      ? editorSaveBlockReason(editor, props.model, hasUnsavedChanges)
      : undefined;

  const docked = Boolean(props.children);
  const validation = saveState.kind === "error" && saveState.issues?.length;
  // The autosave status is already announced in the phone header. Keep
  // refusals, manual saves, conflicts and recovery actions in the footer.
  const inHeader =
    docked &&
    props.autosaving &&
    !saveBlockReason &&
    !site &&
    saveState.kind !== "conflict" &&
    saveState.kind !== "error" &&
    saveState.kind !== "unconfirmed";
  return (
    <footer
      className={editorClass(
        "",
        editorStyles.pipeline,
        layout.pipeline,
        docked && layout.dock,
      )}
      data-studio-save-bar=""
    >
      <div className={editorClass("", docked && layout.dockNotice)}>
        {/* Share a bounded scroll area so a recovery offer and a refusal
            together cannot use up the writing pane in landscape. */}
        {props.draftOffer}
        {!inHeader && !validation && (
          <span
            data-studio-save-state=""
            className={editorClass("", layout.saveState)}
          >
            <span
              role="status"
              aria-live="polite"
              title="Saved means stored in this brain. File export and Git synchronization are separate."
            >
              {!canEdit && presentation !== "split"
                ? "Read-only"
                : editorSaveLabel(
                    saveState,
                    hasUnsavedChanges,
                    mode.kind !== "create"
                      ? "edit"
                      : entitySchema.isSingleton
                        ? "first-save"
                        : "create",
                  )}
            </span>
            {site && !hasUnsavedChanges && (
              <>
                <span>
                  Published in this Brain. The website updates separately.
                </span>
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => props.selectWorkspace(site.id)}
                >
                  Open Site
                </Button>
              </>
            )}
            {saveBlockReason && (
              <span id={STUDIO_SAVE_REASON_ID}>{saveBlockReason}</span>
            )}
          </span>
        )}
        {props.readError && (
          <StudioStatus tone="error">
            Your draft is unchanged. {props.readError}
            <Button type="button" variant="ghost" onClick={props.onRetryRead}>
              Retry
            </Button>
          </StudioStatus>
        )}
        <SaveStateNotice
          onRevealField={props.onRevealField}
          // The strip already narrates a successful save; the text
          // notice stays for conflicts, errors, and no-op saves
          // (which the strip cannot distinguish from a real write).
          // What was written since is not saved, whatever the last save did.
          state={
            saveState.kind === "saved" &&
            (hasUnsavedChanges ||
              ((syncStatus?.directorySync || inHeader) && !saveState.noop))
              ? { kind: "idle" }
              : saveState
          }
          conflictActions={
            mode.kind === "edit" ? (
              <StudioConflictRecovery
                key={`${mode.entity.entityType}:${mode.entity.id}`}
                entity={mode.entity}
                draft={draft}
                body={body}
                refusedSaves={refusedSaves}
                // A refused delete leaves nothing of one's own to save.
                onKeepMine={
                  hasUnsavedChanges || refusedSaves.length > 0
                    ? props.saveOver
                    : undefined
                }
                saveBlocked={props.saveBlocked}
                keepCopy={() => props.draftRecovery?.flush?.() ?? false}
                onUseLatest={(entity) => {
                  const document = createEditorDocument(entity);
                  props.draftRecovery?.setAside?.(document);
                  dispatchEditor({ type: "latestTaken", document });
                }}
              />
            ) : undefined
          }
        />
      </div>
      {props.children}
      {presentation === "split" && (
        // On a phone, Details is pulled up over the writing from here.
        <Button
          type="button"
          variant="ghost"
          className="studio-details-toggle"
          xstyle={layout.detailsToggle}
          aria-pressed={props.mobilePane === "details"}
          onClick={() =>
            props.setMobilePane(
              props.mobilePane === "details" ? "write" : "details",
            )
          }
        >
          Details
        </Button>
      )}
      {props.ask && props.model.canAsk && (
        <StudioAskToggle ask={props.ask} placement="bar" />
      )}
      {props.comments &&
        props.editor.mode.kind === "edit" &&
        props.model.entitySchema.hasBody && (
          <StudioCommentsToggle comments={props.comments} placement="bar" />
        )}
    </footer>
  );
}
