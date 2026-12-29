import { useCallback, useEffect, useRef, useState } from "react";
import {
  changedVersions,
  entryChanged,
  hasInvalidEditorFields,
  hasUnsavedEditorChanges,
  unconfirmedSave,
} from "./editor-workflow";
import { studioCollectionPath } from "../../src/studio-paths";
import { GROUPING_DEFINITIONS_TYPE } from "../../src/grouping-definitions-contract";
import type { StudioCollectionQuery } from "../../src/collection-query";
import { type MobileEditorPane } from "./app-view";
import {
  ApiError,
  audienceAcknowledgement,
  audienceField,
  type FieldAssistResponse,
} from "./api";
import {
  visibleFieldValues,
  type FieldAssistState,
  type FieldAssistVariant,
} from "./entity-fields";
import { derivePipeline } from "./editor-status";
import { unconfirmed } from "./api-save";
import { studioKeys } from "./queries";
import { headingTitleField } from "./heading-title";
import { studioEditorPresentation } from "./studio-type-navigation";
import { errorMessage } from "./ui-utils";

import { collectionSearch } from "./collection-url-query";

import type { Dispatch, SetStateAction } from "react";
import type { QueryClient, UseMutationResult } from "@tanstack/react-query";
import type { RouterHistory } from "@tanstack/react-router";
import type { EntityIdPath } from "@brains/sdk/internal/entity-runtime";
import type {
  StudioApi,
  StudioTypeCapabilities,
  SyncStatus,
  TypeSchema,
} from "./api";
import type {
  DeleteEntityInput,
  SaveEntityInput,
  SaveEntityResult,
} from "./mutations";
import type {
  EditorWorkflowAction,
  EditorWorkflowState,
  SaveOutcome,
  SaveState,
} from "./editor-workflow";
import { saveUnderWay } from "./editor-save-machine";

export interface EditorActionsInput {
  api: StudioApi;
  queryClient: QueryClient;
  history: RouterHistory;
  studioBasePath: string;
  entityType: string | null;
  /** The type whose collection lists the active type's entries. */
  collectionType: string | null;
  entityCollectionQuery: StudioCollectionQuery;
  groupReturnPath: string | undefined;
  activeCapabilities: StudioTypeCapabilities | undefined;
  schema: TypeSchema | null;
  editor: EditorWorkflowState;
  dispatchEditor: Dispatch<EditorWorkflowAction>;
  createPath: EntityIdPath | null;
  syncStatus: SyncStatus | null;
  deleting: boolean;
  saveEntityMutation: UseMutationResult<
    SaveEntityResult,
    Error,
    SaveEntityInput
  >;
  deleteEntityMutation: UseMutationResult<
    { deleted: boolean },
    Error,
    DeleteEntityInput
  >;
  /** Re-open the saved entity so the next edit carries a fresh content hash. */
  openEntity: (id: string, nextState?: SaveState) => void;
  /** The document on screen; a save result for an earlier one is dropped. */
  currentOpenRequest: () => number;
  setMobilePane: Dispatch<SetStateAction<MobileEditorPane>>;
  setFieldAssistState: Dispatch<SetStateAction<FieldAssistState>>;
}

export interface EditorActions {
  runFieldAssist: (variant: FieldAssistVariant, field: string) => void;
  applyFieldAssist: (field: string, suggestion: string | string[]) => void;
  save: (acknowledgement?: string) => void;
  remove: () => void;
  /** The git commit the pipeline strip measures a save against. */
  baselineCommit: string | null;
}

/** The actions that write the open document, and the polling that follows a save. */
export function useEditorActions(input: EditorActionsInput): EditorActions {
  const {
    api,
    queryClient,
    history,
    studioBasePath,
    entityType,
    collectionType,
    entityCollectionQuery,
    groupReturnPath,
    activeCapabilities,
    schema,
    editor,
    dispatchEditor,
    createPath,
    syncStatus,
    deleting,
    saveEntityMutation,
    deleteEntityMutation,
    openEntity,
    currentOpenRequest,
    setMobilePane,
    setFieldAssistState,
  } = input;
  const { mode, draft, body, save: saveState } = editor;
  const [baselineCommit, setBaselineCommit] = useState<string | null>(null);
  const saveStartedAt = useRef(0);

  // After a save, poll the pipeline until the auto-commit lands. Every poll
  // updates syncStatus, which re-runs this effect until the view settles or
  // the save is 20s old (a byte-identical save never produces a new commit).
  useEffect(() => {
    if (saveState.kind !== "saved" || !syncStatus?.git) return undefined;
    const view = derivePipeline({
      save: saveState,
      git: syncStatus.git,
      baselineCommit,
    });
    if (view.committed === "done") return undefined;
    if (Date.now() - saveStartedAt.current > 20_000) return undefined;
    const timer = window.setTimeout(() => {
      void queryClient.invalidateQueries({
        queryKey: studioKeys.syncStatus(),
      });
    }, 900);
    return (): void => window.clearTimeout(timer);
  }, [saveState, syncStatus, baselineCommit, queryClient]);

  const runFieldAssist = useCallback(
    (variant: FieldAssistVariant, field: string): void => {
      if (
        !entityType ||
        mode.kind !== "edit" ||
        activeCapabilities?.canUpdate !== true ||
        activeCapabilities.canAssist !== true ||
        body.trim().length === 0
      )
        return;
      setFieldAssistState({ kind: "loading", field, variant });
      api
        .requestFieldAssist({
          variant,
          entityType,
          id: mode.entity.id,
          targetField: field,
        })
        .then((response: FieldAssistResponse) => {
          const suggestion =
            response.variant === "summarize"
              ? response.suggestion
              : response.suggestions;
          setFieldAssistState({
            kind: "suggested",
            field: response.targetField,
            variant: response.variant,
            suggestion,
          });
        })
        .catch((error: unknown) => {
          setFieldAssistState({
            kind: "error",
            field,
            message: errorMessage(error),
          });
        });
    },
    [activeCapabilities, body, entityType, mode],
  );

  const applyFieldAssist = useCallback(
    (field: string, suggestion: string | string[]): void => {
      dispatchEditor({ type: "fieldAssistApplied", field, suggestion });
      setFieldAssistState({ kind: "idle" });
    },
    [],
  );

  function saveDocument(ack?: string): void {
    if (
      !entityType ||
      mode.kind === "browse" ||
      saveUnderWay(saveState.kind) ||
      !schema ||
      (entityType === GROUPING_DEFINITIONS_TYPE &&
        !schema.groupingDefinitions) ||
      hasInvalidEditorFields(editor) ||
      (((mode.kind === "create" && schema.isSingleton) ||
        entityType === GROUPING_DEFINITIONS_TYPE) &&
        !hasUnsavedEditorChanges(editor))
    )
      return;
    if (
      mode.kind === "create"
        ? activeCapabilities?.canCreate !== true
        : activeCapabilities?.canUpdate !== true
    ) {
      return;
    }
    // Stored, but not read back: the next write needs the version it made.
    if (saveState.kind === "unread") {
      openEntity(saveState.entityId, saveState.outcome);
      return;
    }
    saveStartedAt.current = Date.now();
    setBaselineCommit(syncStatus?.git?.lastCommit ?? null);
    dispatchEditor({ type: "saveStarted" });
    const bodyPayload = schema.hasBody ? { body } : {};
    // The language versions that changed are written after their entry.
    const versions =
      mode.kind === "edit"
        ? changedVersions(editor).map((language) => {
            const stored = mode.entity.versions?.find(
              (version) => version.language === language,
            );
            return {
              language,
              texts: editor.versions?.[language] ?? {},
              ...(stored && { baseContentHash: stored.contentHash }),
            };
          })
        : [];
    const versionsToSave =
      versions.length > 0
        ? {
            versions,
            // Only the versions changed: the entry is not written again.
            ...(!entryChanged(editor) &&
              !Object.values(editor.compoundFields ?? {}).some(
                (field) => field.pendingChanges,
              ) && { entryUnchanged: true }),
          }
        : {};
    const frontmatter = visibleFieldValues(schema.fields, draft);
    const input: SaveEntityInput =
      mode.kind === "create"
        ? {
            kind: "create",
            entityType,
            ...(createPath && { idPath: createPath }),
            frontmatter,
            ...bodyPayload,
          }
        : {
            kind: "update",
            entityType,
            id: mode.entity.id,
            frontmatter,
            baseContentHash: mode.entity.contentHash,
            ...audienceField(ack, mode.entity.audience),
            ...(editor.writtenFrom && { writtenFrom: editor.writtenFrom }),
            ...bodyPayload,
            ...versionsToSave,
          };
    const requestId = currentOpenRequest();
    saveEntityMutation.mutate(input, {
      onSuccess: async (result) => {
        // The entry is stored even when a translation was refused.
        const outcome: SaveOutcome = result.versionErrors
          ? {
              kind: "error",
              message: "Some translations were not saved.",
              versions: result.versionErrors,
            }
          : {
              kind: "saved",
              noop: result.skipped === true && !result.versionsWritten,
            };
        const { entityId } = result;
        if (requestId === currentOpenRequest())
          dispatchEditor({ type: "saveLanded", entityId, outcome });
        await Promise.all([
          // A workspace can list any entry. Returning to Publishing right
          // after a save must not reuse its pre-edit draft list or audience.
          queryClient.invalidateQueries({
            queryKey: studioKeys.workspaces(),
          }),
          queryClient.invalidateQueries({
            queryKey: ["studio", "groupings"],
          }),
          queryClient.invalidateQueries({
            queryKey: studioKeys.entities(entityType),
          }),
          ...(collectionType && collectionType !== entityType
            ? [
                queryClient.invalidateQueries({
                  queryKey: studioKeys.entities(collectionType),
                }),
              ]
            : []),
          queryClient.invalidateQueries({
            queryKey: studioKeys.syncStatus(),
          }),
          ...(entityType === GROUPING_DEFINITIONS_TYPE
            ? [
                queryClient.invalidateQueries({
                  queryKey: ["studio", "schema"],
                }),
              ]
            : []),
          ...(mode.kind === "create" || entityType === GROUPING_DEFINITIONS_TYPE
            ? [
                queryClient.invalidateQueries({
                  queryKey: studioKeys.navigation(),
                }),
              ]
            : []),
        ]);
        if (requestId !== currentOpenRequest()) return;
        // Re-fetch after every save so the next edit carries a fresh
        // contentHash precondition.
        openEntity(entityId, outcome);
      },
      onError: (error: Error) => {
        if (requestId !== currentOpenRequest()) return;
        if (unconfirmed(error)) {
          dispatchEditor({
            type: "saveFailed",
            save: unconfirmedSave(mode.kind === "create"),
          });
          return;
        }
        if (
          mode.kind === "edit" &&
          error instanceof ApiError &&
          [403, 404].includes(error.status)
        ) {
          void queryClient.invalidateQueries({
            queryKey: studioKeys.entity(entityType, mode.entity.id),
          });
        }
        if (
          error instanceof ApiError &&
          (error.status === 400 || error.status === 409)
        ) {
          // Another writer may have changed grouping policy. Refresh its
          // descriptors/schema without reopening the entity or replacing drafts.
          void Promise.all([
            queryClient.invalidateQueries({
              queryKey: studioKeys.navigation(),
            }),
            queryClient.invalidateQueries({ queryKey: ["studio", "schema"] }),
            queryClient.invalidateQueries({
              queryKey: ["studio", "groupings"],
            }),
          ]);
        }
        if (error instanceof ApiError && error.issues.length > 0) {
          // The heading precedes Properties in the form's focus order. Never
          // open a sheet over the field that is about to receive focus.
          const presentation = studioEditorPresentation(
            schema.entityType,
            schema.hasBody,
          );
          const heading = headingTitleField(schema, presentation);
          const inHeading =
            heading &&
            error.issues.some((issue) => issue.path[0] === heading.name);
          const inProperties = error.issues.some((issue) =>
            schema.fields.some((field) => field.name === issue.path[0]),
          );
          if (presentation === "split")
            setMobilePane(!inHeading && inProperties ? "details" : "write");
        }
        const acknowledgement = audienceAcknowledgement(error);
        dispatchEditor({
          type: "saveFailed",
          save:
            error instanceof ApiError &&
            error.status === 409 &&
            mode.kind === "edit"
              ? {
                  kind: "conflict",
                  message: errorMessage(error),
                  ...(error.conflictId !== undefined && {
                    conflictId: error.conflictId,
                  }),
                }
              : {
                  kind: "error",
                  message:
                    error instanceof ApiError && error.issues.length > 0
                      ? error.message || "Validation failed"
                      : errorMessage(error),
                  ...(acknowledgement && { acknowledgement }),
                  ...(error instanceof ApiError
                    ? { issues: error.issues }
                    : {}),
                },
        });
      },
    });
  }

  const save = useCallback(saveDocument, [
    activeCapabilities,
    entityType,
    collectionType,
    mode,
    createPath,
    editor,
    draft,
    body,
    schema,
    openEntity,
    syncStatus,
    queryClient,
    saveEntityMutation,
  ]);

  const remove = useCallback((): void => {
    if (
      !entityType ||
      mode.kind !== "edit" ||
      deleting ||
      activeCapabilities?.canDelete !== true
    )
      return;
    const { id, contentHash } = mode.entity;
    // Recoverable downstream: the delete is exported and committed, so the
    // file remains in git history.
    deleteEntityMutation.mutate(
      // The version shown: a newer one is refused, never deleted unseen.
      { entityType, id, baseContentHash: contentHash },
      {
        onSuccess: async () => {
          dispatchEditor({ type: "deleteSucceeded" });
          queryClient.removeQueries({
            queryKey: studioKeys.entity(entityType, id),
          });
          await Promise.all([
            queryClient.invalidateQueries({
              queryKey: ["studio", "groupings"],
            }),
            // Every listing: deleting a container deletes its contents too.
            queryClient.invalidateQueries({
              queryKey: studioKeys.entityLists(),
            }),
            queryClient.invalidateQueries({
              queryKey: studioKeys.workspaces(),
            }),
            queryClient.invalidateQueries({
              queryKey: studioKeys.syncStatus(),
            }),
            queryClient.invalidateQueries({
              queryKey: studioKeys.navigation(),
            }),
          ]);
          history.replace(
            groupReturnPath ??
              `${studioCollectionPath(studioBasePath, collectionType ?? entityType)}${collectionSearch(entityCollectionQuery)}`,
            undefined,
            { ignoreBlocker: true },
          );
        },
        onError: (error: Error) => {
          // Changed since it was opened: shown as a stale save is, so the
          // latest version can be reviewed before deleting it.
          dispatchEditor({
            type: "deleteFailed",
            save: {
              kind:
                error instanceof ApiError && error.status === 409
                  ? "conflict"
                  : "error",
              message: errorMessage(error),
            },
          });
        },
      },
    );
  }, [
    activeCapabilities,
    studioBasePath,
    entityType,
    collectionType,
    mode,
    deleting,
    queryClient,
    deleteEntityMutation,
    history,
    groupReturnPath,
    entityCollectionQuery,
  ]);

  return { runFieldAssist, applyFieldAssist, save, remove, baselineCommit };
}
