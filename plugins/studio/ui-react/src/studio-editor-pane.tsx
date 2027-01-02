/** @jsxImportSource react */
import { propertiesSummary } from "./properties-summary";
import * as stylex from "@stylexjs/stylex";
import { Button, ConfirmDialog } from "@brains/app-ui-react";
import {
  AudienceReviewDialog,
  RecordSharing,
  useSharingState,
} from "./record-sharing";
import {
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type FormEvent,
  type ReactElement,
} from "react";
import { usePublishPhoneBar } from "./phone-bar";
import { usePhoneLayout } from "./use-phone-layout";
import { STUDIO_ACCOUNT_WORKSPACE_ID } from "../../src/account-workspace";
import type { EntityDetail } from "./api";
import type { StudioAppViewProps } from "./app-view-props";
import {
  BodyEditor,
  BodyTools,
  MARKDOWN_TOGGLE_LABEL,
  type BodyMode,
} from "./body-editor";
import { writePreferredBodyMode } from "./studio-body-view";
import { useStudioApi } from "./studio-api-context";
import { useEntryTitle } from "./use-entry-title";
import { editorSaveBlockReason, isEditorSaveBlocked } from "./editor-save-rule";
import { createEditorDocument } from "./editor-document";
import { editorDocumentKey } from "./editor-workflow";
import { LifecycleActions, lifecycleStateIn } from "./lifecycle-actions";
import { lifecycleStyles } from "./studio-lifecycle.styles";
import type { StudioAppModel } from "./studio-app-model";
import {
  StudioEditorContent,
  StudioEditorProperties,
  revealStudioProperties,
} from "./studio-editor-content";
import { editorContentStyles as contentLayout } from "./studio-editor-content.styles";
import { StudioEditorFields } from "./studio-editor-fields";
import { editorLayoutStyles as layout } from "./studio-editor-layout.styles";
import { StudioEditorNotices } from "./studio-editor-notices";
import { StudioDraftOffer } from "./studio-draft-offer";
import { StudioEditorSaveBar } from "./studio-editor-save-bar";
import { StudioEditorSaveButton } from "./studio-editor-save-button";
import { StudioAskToggle } from "./studio-ask-toggle";
import { StudioCommentsToggle } from "./studio-comments-toggle";
import {
  editorClassName as editorClass,
  editorStyles,
} from "./studio-editor.styles";
import {
  StudioCreationLayout,
  StudioDestination,
  StudioFolderTrail,
} from "./studio-hierarchy";
import { hierarchyStyles as hierarchy } from "./studio-hierarchy.styles";
import { StudioPageHead } from "./studio-page-head";
import { StudioCollectionMembers } from "./studio-collection-members";
import { headStyles } from "./studio-page-head.styles";
import { systemFieldStyles } from "./studio-system-fields.styles";
import { typographyStyles } from "./studio-typography.styles";
import { entityTitle, studioPrincipalId } from "./ui-utils";
import {
  useBodyImages,
  useBodyLinks,
  useImagesLeftNotice,
} from "./use-body-sources";
import { ImageWriting, writingImage } from "./writing-images";
import { useEditorAutosave } from "./use-editor-autosave";
import { useEditorSession } from "./use-editor-session";
import { useInspectorPreference } from "./use-inspector-preference";
import { rememberField } from "./use-unsaved-work";
import { StudioShortcuts } from "./studio-shortcuts";
import { FieldIssueSource } from "./field-issue-source";
import { StudioDocumentMenu, StudioSyncDetails } from "./studio-document-menu";
import { HeadingTitle, headingTitleField } from "./heading-title";
import { noteHeader, noteCardAction } from "./note-writing";
import { useNoteDrafts } from "./studio-note-drafts";
import { noteAudienceLabel } from "./studio-home-model";
import { NotePostDraft } from "./note-post-draft";
import { OtherBrains } from "./other-brains";
import { ProvenanceFact } from "./provenance-field";
import { draftAudiences } from "../../src/note-draft-contract";
import { saveUnderWay } from "./editor-save-machine";
import { savesAsYouType } from "./editor-autosave";

export function StudioEditorPane(
  props: StudioAppViewProps & { model: StudioAppModel },
): ReactElement {
  const {
    editor,
    bodyMode,
    mobilePane,
    hasUnsavedChanges,
    dispatchEditor,
    setBodyMode,
    setMobilePane,
    backToList,
    performLifecycleStep,
    save,
  } = props;
  const { mode, body, save: saveState } = editor;
  const sharing = useSharingState(
    mode.kind === "edit" ? mode.entity : undefined,
    mode.kind === "edit" ? mode.entity.audience : undefined,
  );
  const additional = mode.kind === "edit" && sharing.additional;
  const {
    entitySchema,
    presentation,
    selectedEntityType,
    systemDesign,
    canEdit,
    namedCreate,
    fieldIssues,
    hierarchyKind,
    canPublish,
    canAsk,
    collectionLabel,
    lifecycleWorkspace,
    publicationState,
    editorHead,
  } = props.model;
  const saveBlocked = isEditorSaveBlocked(
    editor,
    props.model,
    hasUnsavedChanges,
  );
  const saveBlockReason = editorSaveBlockReason(
    editor,
    props.model,
    hasUnsavedChanges,
  );
  // A singleton is one settings document, saved rather than created.
  const creating = mode.kind === "create" && !entitySchema.isSingleton;
  // Beside a document, Properties are an inspector that can be put away.
  const inspecting = presentation === "split";
  const [inspectorPutAway, setInspectorPutAway] =
    useInspectorPreference(selectedEntityType);
  // One side panel at a time: Ask open beside the entry puts Details away,
  // without changing whether Details comes back when Ask closes.
  const asking = props.ask?.open === true && canAsk;
  const commenting = props.comments?.open === true && mode.kind === "edit";
  const inspectorHidden = inspectorPutAway || asking || commenting;
  const setInspectorHidden = (hidden: boolean): void => {
    if (!hidden && asking) props.ask?.setOpen(false);
    if (!hidden && commenting) props.comments?.setOpen(false);
    setInspectorPutAway(hidden);
  };
  // An entry that is stored can be commented on, where it has a body.
  const comments =
    mode.kind === "edit" && entitySchema.hasBody ? props.comments : undefined;
  const bodyComments = useMemo(
    () =>
      comments && {
        threads: comments.marked,
        active: comments.active,
        draft: comments.draft,
        onActivate: (threadId: string): void => {
          comments.setActive(threadId);
          comments.setOpen(true);
        },
        onSelect: comments.setSelected,
        onBegin: comments.begin,
        attaching: Boolean(comments.attaching && !comments.attaching.passage),
      },
    [comments],
  );
  const docked = usePhoneLayout() && entitySchema.hasBody;
  const rawNote = entitySchema.format === "raw";
  const header = useMemo(
    () => (rawNote ? noteHeader(body) : ""),
    [rawNote, body],
  );
  // A choice in Details isn't effective until the save succeeds.
  const audience =
    rawNote && mode.kind === "edit"
      ? noteAudienceLabel(mode.entity.frontmatter["visibility"])
      : mode.kind === "create" && mode.inboxId
        ? noteAudienceLabel(editor.draft["visibility"])
        : undefined;
  const headingField = headingTitleField(entitySchema, presentation);
  const entryTitle = useEntryTitle({
    mode,
    draft: editor.draft,
    raw: rawNote,
    field: headingField,
    canEdit,
    title: editorHead.title,
    issues: fieldIssues,
  });
  const titleInBody = entryTitle.inBody && (canEdit || bodyMode === "markdown");
  // A document's title is its heading, edited in place, unless the text
  // opens with it.
  const titleField = canEdit && !titleInBody ? headingField : undefined;
  const titleValue =
    typeof editor.draft["title"] === "string" ? editor.draft["title"] : "";
  const titleEditor = titleField ? (
    <HeadingTitle
      descriptor={titleField}
      value={titleValue}
      placeholder={
        entryTitle.derived ?? `Untitled ${props.model.entryLabel.toLowerCase()}`
      }
      issues={fieldIssues}
      onChange={(value) =>
        dispatchEditor({
          type: "fieldChanged",
          descriptor: titleField,
          raw: value,
        })
      }
    />
  ) : undefined;

  // An invalid field on a hidden phone pane would fail silently, so the
  // Properties pane opens and the first invalid field takes focus.
  function revealFirstInvalid(event: FormEvent<HTMLFormElement>): void {
    // Focusing the title reveals it below the bar, without opening Details.
    const firstInvalid = event.currentTarget.querySelector(
      "input:invalid, select:invalid, textarea:invalid",
    );
    if (firstInvalid && !firstInvalid.closest("[data-studio-properties]"))
      return;
    revealStudioProperties(event.currentTarget);
    const inspectorWasHidden = inspecting && inspectorHidden;
    if (mobilePane === "details" && !inspectorWasHidden) return;
    event.preventDefault();
    const first = event.currentTarget.querySelector<
      HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement
    >("input:invalid, select:invalid, textarea:invalid");
    if (event.target !== first) return;
    setMobilePane("details");
    if (inspectorWasHidden) setInspectorHidden(false);
    requestAnimationFrame(() => {
      if (first.isConnected) {
        first.focus();
        first.reportValidity();
      }
    });
  }

  const formRef = useRef<HTMLFormElement>(null);
  // The phone's top bar holds Save outside the form, so it names the form.
  const formId = useId();
  const editable = canEdit || presentation === "split";
  // A draft saves as it is typed; a published entry changes on the site
  // only through Publish changes.
  // A change to who can read a note-derived draft waits for an explicit Save,
  // as does one its editor could not take back, such as moving a group's
  // entry to everyone invited in.
  const changingAudience =
    mode.kind === "edit" &&
    (mode.entity.sourceNoteId !== undefined ||
      mode.entity.accessFields !== undefined) &&
    editor.draft["visibility"] !== mode.entity.frontmatter["visibility"];
  const { needsReview } = editor;
  const [reviewing, setReviewing] = useState<typeof editor | null>(null);
  const autosaving =
    saveState.kind !== "unconfirmed" &&
    !needsReview &&
    !changingAudience &&
    savesAsYouType({
      modeKind: mode.kind,
      publicationState,
      canEdit,
    });
  const publishing = mode.kind === "edit" && publicationState === "published";
  const lastTried = useEditorAutosave({
    autosaving,
    modeKind: mode.kind,
    publicationState,
    canEdit,
    hasUnsavedChanges,
    saveBlocked,
    saveKind: saveState.kind,
    draft: editor.draft,
    body,
    versions: editor.versions,
    formRef,
    save,
  });
  const saveButton = (
    <StudioEditorSaveButton
      formId={formId}
      saveState={saveState}
      hasUnsavedChanges={hasUnsavedChanges}
      autosaving={
        autosaving && !(saveState.kind === "error" && saveState.issues?.length)
      }
      creating={creating}
      publishing={publishing}
      docked={docked}
      saveBlocked={saveBlocked}
      saveBlockReason={saveBlockReason}
    />
  );
  // Autosave waits for a change after this one try, as after any other.
  const saveReviewed = (over?: EntityDetail): void => {
    setReviewing(null);
    if (saveBlocked) return;
    lastTried.current = {
      draft: editor.draft,
      body,
      versions: editor.versions,
    };
    save(undefined, over);
  };
  const api = useStudioApi();
  const openEntity = props.openEntity;
  const bodyLinks = useBodyLinks(openEntity);
  const original = mode.kind === "edit" ? mode.entity : undefined;
  const visibility = editor.draft["visibility"];
  const forGroup = editor.draft["forGroup"];
  const writing = useMemo(
    () => writingImage(selectedEntityType, original, { visibility, forGroup }),
    [selectedEntityType, original, visibility, forGroup],
  );
  const bodyImages = useBodyImages(writing);
  const editorSession = useEditorSession(selectedEntityType, editor);
  const sayImagesLeft = useImagesLeftNotice({
    entityType: selectedEntityType,
    entityId: mode.kind === "edit" ? mode.entity.id : null,
    title: editorHead.title,
  });
  const changeBodyMode = (nextMode: BodyMode): void => {
    setBodyMode(nextMode);
    writePreferredBodyMode(nextMode);
  };
  const canDelete =
    mode.kind === "edit" && !entitySchema.isSingleton && props.model.canDelete;
  const notes = useNoteDrafts();
  const board = "action-board:board";
  const note =
    selectedEntityType === "note" && mode.kind === "edit" ? mode.entity : null;
  const [draftSource, setDraftSource] = useState<typeof note>(null);
  const audiences = draftAudiences(
    note?.frontmatter["visibility"],
    props.types.find((type) => type.entityType === "post")?.noteDraftAudiences,
  );
  const unsavedEntry =
    hasUnsavedChanges ||
    saveUnderWay(saveState.kind) ||
    saveState.kind === "unread" ||
    saveState.kind === "conflict";
  const sourceNoteId =
    mode.kind === "edit" ? mode.entity.sourceNoteId : undefined;
  const documentActions = {
    draft:
      note && audiences.length
        ? unsavedEntry
          ? { label: "Save note before creating a draft" }
          : {
              label: "Create draft from note",
              open: (): void => setDraftSource(note),
            }
        : undefined,
    openSource: sourceNoteId
      ? (): void => openEntity(sourceNoteId, "note")
      : undefined,
    card:
      note && props.workspaces.some(({ id }) => id === board)
        ? noteCardAction(
            note,
            editorHead.title,
            unsavedEntry,
            notes,
            () => props.selectWorkspace(board),
            rawNote ? "document" : "body",
          )
        : undefined,
    view:
      editable && entitySchema.hasBody
        ? {
            label: MARKDOWN_TOGGLE_LABEL[bodyMode],
            onToggle: (): void =>
              changeBodyMode(bodyMode === "write" ? "markdown" : "write"),
          }
        : undefined,
    onDelete:
      editable && canDelete
        ? (): void => dispatchEditor({ type: "deleteRequested" })
        : undefined,
  };
  // On a phone the top bar leads back to the collection and holds Save; a
  // singleton is a page of its own, named there, with the tab bar below.
  const returnLabel = props.groupReturnLabel ?? collectionLabel;
  const [barOwner] = useState(() => Symbol("editor"));
  usePublishPhoneBar(barOwner, {
    title: titleField && titleValue.trim() ? titleValue : editorHead.title,
    mode: "focused",
    editTitle: titleField
      ? (): void => {
          setMobilePane("write");
          formRef.current
            ?.querySelector<HTMLTextAreaElement>("textarea[name=title]")
            ?.focus();
        }
      : undefined,
    ...(!entitySchema.isSingleton
      ? { back: { label: returnLabel, onBack: backToList } }
      : {}),
    action: (
      <>
        {editable && saveButton}
        <StudioDocumentMenu
          {...documentActions}
          onAccount={() => props.selectWorkspace(STUDIO_ACCOUNT_WORKSPACE_ID)}
        />
      </>
    ),
  });
  // The shortcuts work wherever focus is while the entry is open, so Ctrl/⌘+S
  // never falls through to the browser's "Save page".
  useEffect(() => {
    document.addEventListener("keydown", saveOnShortcut);
    return (): void => document.removeEventListener("keydown", saveOnShortcut);
  });

  function saveOnShortcut(event: KeyboardEvent): void {
    if (
      inspecting &&
      (event.ctrlKey || event.metaKey) &&
      !event.altKey &&
      !event.shiftKey &&
      event.key === "\\"
    ) {
      event.preventDefault();
      setInspectorHidden(!inspectorHidden);
      return;
    }
    if (
      !(event.ctrlKey || event.metaKey) ||
      event.altKey ||
      event.shiftKey ||
      event.key.toLowerCase() !== "s"
    )
      return;
    if (
      event.target instanceof HTMLElement &&
      event.target.closest('[role="dialog"], [role="alertdialog"]')
    )
      return;
    event.preventDefault();
    if (!saveBlocked) formRef.current?.requestSubmit();
  }
  const recovery = props.draftRecovery;
  const draftOffer = recovery?.offer && (
    <StudioDraftOffer
      recovery={recovery}
      offer={recovery.offer}
      docked={docked}
      saving={saveUnderWay(saveState.kind)}
    />
  );
  return (
    <form
      aria-label="Document editor"
      onFocusCapture={rememberField}
      className={editorClass(
        "",
        layout.editor,
        presentation !== "split" && contentLayout.editor,
      )}
      data-studio-editor=""
      data-editor-presentation={presentation}
      data-mobile-pane={presentation === "split" ? mobilePane : undefined}
      data-inspector={
        inspecting ? (inspectorHidden ? "hidden" : "shown") : undefined
      }
      onInvalidCapture={revealFirstInvalid}
      onSubmit={(event) => {
        event.preventDefault();
        if (saveBlocked) return;
        if (needsReview) setReviewing(editor);
        else save();
      }}
      id={formId}
      ref={formRef}
    >
      {note &&
        draftSource === note &&
        !unsavedEntry &&
        audiences.length > 0 && (
          <NotePostDraft
            note={note}
            title={editorHead.title}
            audiences={audiences}
            cancel={() => setDraftSource(null)}
            open={(id) => {
              setDraftSource(null);
              openEntity(id, "post");
            }}
          />
        )}
      <FieldIssueSource value={saveState.kind === "error" ? "save" : "check"}>
        <div className={editorClass("", layout.head)}>
          <StudioPageHead
            model={editorHead}
            appearance="document"
            titleEditor={titleEditor}
            titleInBody={titleInBody}
            documentAudience={audience}
            navigation={
              !entitySchema.isSingleton ? (
                <Button
                  type="button"
                  variant="ghost"
                  onClick={backToList}
                  aria-label={`Back to ${returnLabel}`}
                >
                  <span aria-hidden="true">←</span> Back to {returnLabel}
                </Button>
              ) : undefined
            }
            action={
              editable ? (
                <>
                  {mode.kind === "edit" && mode.entity.canShare && (
                    <RecordSharing
                      key={`${mode.entity.entityType}:${mode.entity.id}:${mode.entity.contentHash}`}
                      entity={mode.entity}
                      dirty={hasUnsavedChanges}
                      onChange={sharing.setAdditional}
                      onWritten={() =>
                        props.openEntity(mode.entity.id, mode.entity.entityType)
                      }
                    />
                  )}
                  {props.ask && canAsk && (
                    <StudioAskToggle ask={props.ask} placement="head" />
                  )}
                  {comments && (
                    <StudioCommentsToggle
                      comments={comments}
                      placement="head"
                    />
                  )}
                  {inspecting && (
                    <Button
                      type="button"
                      variant="ghost"
                      className="studio-inspector-toggle"
                      xstyle={layout.desktopOnly}
                      aria-pressed={!inspectorHidden}
                      aria-keyshortcuts="Control+Backslash Meta+Backslash"
                      title="Details (Ctrl+\\ or ⌘\\)"
                      onClick={() => setInspectorHidden(!inspectorHidden)}
                    >
                      Details
                    </Button>
                  )}
                  {saveButton}
                  {(canDelete || entitySchema.hasBody) && (
                    <StudioDocumentMenu {...documentActions} />
                  )}
                </>
              ) : (
                <>
                  {props.ask && canAsk && (
                    <StudioAskToggle ask={props.ask} placement="only" />
                  )}
                  {comments && (
                    <StudioCommentsToggle
                      comments={comments}
                      placement="only"
                    />
                  )}
                </>
              )
            }
          />
          {mode.kind === "edit" && (
            <StudioEditorNotices
              entity={mode.entity}
              additional={additional}
              canPublish={props.model.canPublish}
              openEntity={openEntity}
            />
          )}
        </div>
        {saveState.kind === "error" && saveState.acknowledgement && (
          <AudienceReviewDialog
            titleId="record-sharing-confirm"
            confirmLabel="Save changes"
            onCancel={() =>
              dispatchEditor({
                type: "saveFailed",
                save: {
                  kind: "error",
                  message: "Not saved. Review access before saving.",
                },
              })
            }
            onConfirm={() => save(saveState.acknowledgement)}
          >
            {saveState.message}
          </AudienceReviewDialog>
        )}
        {needsReview && reviewing === editor && (
          <ConfirmDialog
            title="Replace the saved version?"
            titleId="save-reviewed-draft"
            actionStyle={lifecycleStyles.dialogAction}
            mark="↑"
            cancelLabel="Keep editing"
            confirmLabel="Save my version"
            onCancel={() => setReviewing(null)}
            onConfirm={() => saveReviewed()}
          >
            <p>
              Saving your draft may overwrite newer edits. Choose Keep editing
              to compare the versions first.
            </p>
          </ConfirmDialog>
        )}
        {!docked && draftOffer}
        <StudioCreationLayout active={namedCreate}>
          {mode.kind === "create" && namedCreate && (
            <div
              className={editorClass(
                "",
                headStyles.inset,
                hierarchy.destinationFrame,
              )}
            >
              <StudioFolderTrail
                kind={hierarchyKind}
                collectionLabel={collectionLabel}
                collectionPath={props.collectionPath}
                query={{
                  ...props.collectionQuery,
                  prefix: mode.prefix ?? null,
                }}
                onNavigate={props.selectFolder}
                fixed
              />
              <StudioDestination
                kind={hierarchyKind}
                segment={mode.segment ?? ""}
                followsTitle={
                  titleField !== undefined && mode.segmentFollowsTitle === true
                }
                onSegmentChange={(segment) =>
                  dispatchEditor({ type: "segmentChanged", segment })
                }
                preview={props.creationDestination.data}
                pending={props.creationDestination.pending}
                error={props.creationDestination.error}
                issues={
                  saveState.kind === "error" ? saveState.issues : undefined
                }
              />
            </div>
          )}
          <StudioEditorContent presentation={presentation}>
            {systemDesign && (
              <p
                data-studio-system-intro=""
                {...stylex.props(systemFieldStyles.intro)}
              >
                {systemDesign.intro}
              </p>
            )}
            <StudioEditorProperties
              key={editorDocumentKey(selectedEntityType, mode)}
              presentation={presentation}
              hidden={inspecting && inspectorHidden}
              // On a phone, Details is a sheet pulled up over the writing.
              sheet={presentation === "split" && mobilePane === "details"}
              onCloseSheet={() => setMobilePane("write")}
              summaryDescription={
                systemDesign
                  ? propertiesSummary(entitySchema.fields)
                  : undefined
              }
              reveal={
                (presentation === "document" && !editor.body.trim()) ||
                (fieldIssues?.length ?? 0) > 0 ||
                (mode.kind === "edit" &&
                  (mode.entity.fromBrains?.length ?? 0) > 0)
              }
            >
              {presentation !== "document" && !systemDesign && (
                <div className={editorClass("", editorStyles.propertiesHead)}>
                  <h2
                    className={editorClass(
                      "",
                      editorStyles.propertiesLabel,
                      typographyStyles.eyebrow,
                    )}
                  >
                    Properties
                  </h2>
                  {mode.kind === "create" || publicationState ? (
                    <span
                      className={editorClass(
                        "",
                        editorStyles.propertiesLabel,
                        typographyStyles.eyebrow,
                      )}
                    >
                      {mode.kind === "create" ? "New" : publicationState}
                    </span>
                  ) : null}
                </div>
              )}
              {mode.kind === "edit" && (
                <OtherBrains
                  key={`brains:${mode.entity.entityType}:${mode.entity.id}:${mode.entity.contentHash}`}
                  entity={mode.entity}
                  dirty={hasUnsavedChanges}
                  onCleared={() =>
                    props.openEntity(mode.entity.id, mode.entity.entityType)
                  }
                />
              )}
              <ImageWriting.Provider value={writing}>
                <StudioEditorFields {...props} />
              </ImageWriting.Provider>
              {mode.kind === "edit" && (
                <>
                  <ProvenanceFact
                    name="madeBy"
                    label="Added by"
                    value={mode.entity.madeBy}
                  />
                  <ProvenanceFact
                    name="changedBy"
                    label="Last changed by"
                    value={mode.entity.changedBy}
                  />
                </>
              )}
              <StudioSyncDetails
                syncStatus={props.syncStatus}
                baselineCommit={props.baselineCommit}
                editor={editor}
              />
              {lifecycleWorkspace?.lifecycle &&
                mode.kind === "edit" &&
                canPublish && (
                  <LifecycleActions
                    entityType={selectedEntityType}
                    lifecycle={lifecycleWorkspace.lifecycle}
                    entityId={mode.entity.id}
                    title={entityTitle(mode.entity)}
                    needsPublicAccess={
                      props.model.activeType?.publishRequires !== undefined &&
                      mode.entity.frontmatter["visibility"] !== "public"
                    }
                    missing={(
                      props.model.activeType?.publishRequires ?? []
                    ).filter((field) => {
                      const value = mode.entity.frontmatter[field];
                      return (
                        value === undefined ||
                        value === null ||
                        (typeof value === "string" && value.trim() === "")
                      );
                    })}
                    state={lifecycleStateIn(
                      lifecycleWorkspace.lifecycle,
                      mode.entity.frontmatter,
                    )}
                    unsaved={unsavedEntry}
                    onStep={performLifecycleStep}
                    onReview={async () => {
                      const latest = await api.fetchEntity(
                        selectedEntityType,
                        mode.entity.id,
                      );
                      dispatchEditor({
                        type: "documentOpened",
                        document: createEditorDocument(latest),
                        ifUnchanged: editor,
                      });
                    }}
                  />
                )}
            </StudioEditorProperties>
            {entitySchema.hasBody && (
              <section
                className={editorClass(
                  "",
                  layout.manuscript,
                  presentation !== "split" && contentLayout.manuscript,
                )}
              >
                {systemDesign && (
                  <header {...stylex.props(systemFieldStyles.bodyHeading)}>
                    <h2 {...stylex.props(typographyStyles.secondaryDisplay)}>
                      {systemDesign.bodyTitle}
                    </h2>
                    <p {...stylex.props(systemFieldStyles.description)}>
                      {systemDesign.bodyDescription}
                    </p>
                  </header>
                )}
                <BodyEditor
                  key={editorSession}
                  revision={
                    mode.kind === "edit" &&
                    !hasUnsavedChanges &&
                    !(commenting && bodyComments?.active)
                      ? JSON.stringify([
                          selectedEntityType,
                          mode.entity.id,
                          mode.entity.contentHash,
                        ])
                      : undefined
                  }
                  docked={docked}
                  value={body}
                  mode={bodyMode}
                  onChange={(nextBody) =>
                    dispatchEditor({ type: "bodyChanged", body: nextBody })
                  }
                  onModeChange={changeBodyMode}
                  // Images in the writing show their own bytes, as the page does.
                  loadImage={(id, signal) =>
                    api.media.fetchImagePreview(id, signal)
                  }
                  images={bodyImages}
                  onImagesLeft={sayImagesLeft}
                  links={bodyLinks}
                  readOnly={!canEdit}
                  documentTitle={titleField ? titleValue : editorHead.title}
                  noteHeader={rawNote ? header : undefined}
                  onSelectionChange={props.ask?.setSelection}
                  comments={bodyComments}
                />
                {/* A collection lists what it holds below its document. */}
                {mode.kind === "edit" && props.model.activeType?.collection && (
                  <StudioCollectionMembers
                    key={JSON.stringify([
                      studioPrincipalId(),
                      selectedEntityType,
                      mode.entity.id,
                    ])}
                    entityType={selectedEntityType}
                    entityId={mode.entity.id}
                    onOpen={props.openEntity}
                  />
                )}
              </section>
            )}
          </StudioEditorContent>
        </StudioCreationLayout>
        <StudioEditorSaveBar
          {...props}
          autosaving={autosaving}
          onRevealField={(field) => {
            if (field.closest("[data-studio-properties]")) {
              if (formRef.current) revealStudioProperties(formRef.current);
              if (inspecting && inspectorHidden) setInspectorHidden(false);
              if (inspecting && docked) setMobilePane("details");
            } else if (docked) setMobilePane("write");
          }}
          saveOver={saveReviewed}
          saveBlocked={saveBlocked}
          draftOffer={docked && draftOffer}
        >
          {docked && (
            <BodyTools
              docked
              value={body}
              noteHeader={rawNote ? header : undefined}
              mode={bodyMode}
              onModeChange={changeBodyMode}
            />
          )}
        </StudioEditorSaveBar>
        <StudioShortcuts />
      </FieldIssueSource>
    </form>
  );
}
