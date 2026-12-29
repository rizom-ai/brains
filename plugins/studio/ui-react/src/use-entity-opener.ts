import { isPlainRecord } from "@brains/utils/predicates";
import { useCallback, useEffect, useRef, useState } from "react";
import { studioCollectionPath, studioEntityPath } from "../../src/studio-paths";
import type { StudioCollectionQuery } from "../../src/collection-query";
import { type MobileEditorPane, mobileEditorEntry } from "./app-view";
import { createEditorDocument } from "./editor-document";
import {
  consumeStudioCreatePrefill,
  createPrefilledDraft,
  createStarterDraft,
  routeStarter,
  withoutStudioCreatePrefill,
} from "./create-prefill";
import type { FieldAssistState } from "./entity-fields";
import type { EditorWorkflowAction, SaveState } from "./editor-workflow";
import {
  entityDetailQueryOptions,
  entityListQueryOptions,
  entitySchemaQueryOptions,
  studioKeys,
} from "./queries";
import { emptyDraft, studioPrincipalId } from "./ui-utils";
import { isWithdrawn, readErrorMessage } from "./read-error";

import { collectionQuery, collectionSearch } from "./collection-url-query";

import type { Dispatch, RefObject, SetStateAction } from "react";
import type { QueryClient } from "@tanstack/react-query";
import type { RouterHistory } from "@tanstack/react-router";
import type { StudioPathTarget } from "../../src/studio-paths";
import type { EntityPage, EntityTypeInfo, StudioApi } from "./api";
import type { PendingOpenState } from "./use-studio-navigation-actions";

/** A denied detail must not linger as a previously loaded search result. */
export function withdraw(client: QueryClient, type: string, id: string): void {
  const queryKey = studioKeys.entities(type);
  void client.cancelQueries({ queryKey });
  client.setQueriesData<EntityPage>({ queryKey }, (page) => {
    if (!page?.entities.some((row) => row.id === id)) return page;
    return {
      ...page,
      entities: page.entities.filter((row) => row.id !== id),
      total: Math.max(0, page.total - 1),
    };
  });
  void client.invalidateQueries({ queryKey });
}

export interface EntityOpenerInput {
  api: StudioApi;
  queryClient: QueryClient;
  history: RouterHistory;
  studioBasePath: string;
  routeTarget: StudioPathTarget;
  routePathname: string;
  routeSearch: string;
  currentStudioPathname: string;
  createMode: boolean;
  entityType: string | null;
  /** The type whose collection lists the active type's entries. */
  collectionType: string | null;
  activeType: EntityTypeInfo | undefined;
  entityCollectionQuery: StudioCollectionQuery;
  preferredMobilePane: RefObject<MobileEditorPane | null>;
  dispatchEditor: Dispatch<EditorWorkflowAction>;
  setMobilePane: Dispatch<SetStateAction<MobileEditorPane>>;
  setFieldAssistState: Dispatch<SetStateAction<FieldAssistState>>;
}

export interface EntityOpener {
  /**
   * Open an entity: navigate when the route differs, else load it in place.
   * A collection can list another type's entries; they open by their own type.
   */
  openEntity: (id: string, nextState?: SaveState, type?: string) => void;
  /** The last open's error, if it failed; route resolution reports here too. */
  loadError: string | null;
  setLoadError: Dispatch<SetStateAction<string | null>>;
  /** Re-run the current open (a retry after a failed load). */
  retryOpen: () => void;
  /** Invalidate every in-flight open so its result is dropped on arrival. */
  supersedeOpen: () => void;
  /** The id of the document on screen, the same while it is only read again; a
   * caller compares it later to tell whether another took its place. */
  currentOpenRequest: () => number;
  /** Set by navigation before pushing an entity route; consumed when that route opens. */
  pendingOpenState: RefObject<PendingOpenState | null>;
}

/** `History.state` is typed `any`; narrow it before handing it to callers. */
function historyStateRecord(): Record<string, unknown> {
  const state: unknown = window.history.state;
  return isPlainRecord(state) ? state : {};
}

/**
 * Owns the document-opening lifecycle: the route-driven open effect, the
 * in-place open, and the request ids that make a superseded load inert. The
 * ids stay a ref because async continuations must read the latest id
 * synchronously; the hook's tests pin that a stale fetch never dispatches.
 */
export function useEntityOpener(input: EntityOpenerInput): EntityOpener {
  const {
    api,
    queryClient,
    history,
    studioBasePath,
    routeTarget,
    routePathname,
    routeSearch,
    currentStudioPathname,
    createMode,
    entityType,
    collectionType,
    activeType,
    entityCollectionQuery,
    preferredMobilePane,
    dispatchEditor,
    setMobilePane,
    setFieldAssistState,
  } = input;
  // Primitives, so a refetched type list that changed nothing else does not
  // restart an open that is already under way.
  // Filters and paging only change the list query. Only creation uses the
  // search string to choose a starter or a destination folder.
  const creationSearch = createMode ? routeSearch : "";
  const canCreateType = activeType?.capabilities.canCreate === true;
  const nestsType = activeType?.hierarchy.nested !== false;
  const [loadError, setLoadError] = useState<string | null>(null);
  const [loadAttempt, setLoadAttempt] = useState(0);
  const pendingOpenState = useRef<PendingOpenState | null>(null);
  const openRequestId = useRef(0);
  const documentRequestId = useRef(0);
  const selectedEntityTypeRef = useRef(entityType);
  selectedEntityTypeRef.current = entityType;
  // Read when a creation starts, so a refetched type list restarts nothing.
  const activeTypeRef = useRef(activeType);
  activeTypeRef.current = activeType;

  const routeEntryPath =
    routeTarget.kind === "entity"
      ? studioEntityPath(studioBasePath, routeTarget.entityType, routeTarget.id)
      : null;
  // Leaving an entry ends the save that was to open it: coming back is an
  // open like any other, and says itself when it fails.
  useEffect(
    () => (): void => {
      if (pendingOpenState.current?.pathname === routeEntryPath)
        pendingOpenState.current = null;
    },
    [routeEntryPath],
  );

  useEffect(() => {
    if (routeTarget.kind === "grouping") {
      dispatchEditor({ type: "collectionChanged" });
      return;
    }
    if (
      !entityType ||
      routeTarget.kind === "workspace" ||
      routeTarget.kind === "not-found"
    ) {
      return;
    }
    const routeEntityId =
      routeTarget.kind === "entity" && routeTarget.entityType === entityType
        ? routeTarget.id
        : null;
    const requestId = ++openRequestId.current;
    documentRequestId.current += 1;
    // A successful creation changes URL. Keep its in-flight edits until
    // documentOpened can reconcile them with the newly assigned entry.
    const pendingCreation =
      routeEntityId !== null &&
      pendingOpenState.current?.save.kind === "saved" &&
      pendingOpenState.current.pathname ===
        studioEntityPath(studioBasePath, entityType, routeEntityId);
    if (!pendingCreation) dispatchEditor({ type: "collectionChanged" });
    setMobilePane("details");
    setFieldAssistState({ kind: "idle" });
    let active = true;
    const isCurrentRequest = (): boolean =>
      active && requestId === openRequestId.current;
    // Both reads are independently authorised. Open only when both succeed
    // and this is still the current route. Creation and singletons need schema first.
    // Only the common note layout can be reused: the fresh note supplies
    // today's access fields. New drafts always need current defaults.
    const reuseLayout =
      entityType === "note" &&
      !createMode &&
      !!studioPrincipalId() &&
      activeTypeRef.current?.entityType === entityType &&
      !activeTypeRef.current.fieldsPerEntry;
    const schemaRead = queryClient.fetchQuery({
      // An entry whose fields are its own opens with them.
      ...entitySchemaQueryOptions(
        api,
        entityType,
        activeTypeRef.current?.fieldsPerEntry === true ? routeEntityId : null,
      ),
      staleTime: reuseLayout ? 15_000 : 0,
    });
    const entryRead =
      routeEntityId === null
        ? null
        : queryClient.fetchQuery({
            ...entityDetailQueryOptions(api, entityType, routeEntityId),
            staleTime: 0,
          });
    Promise.all([schemaRead, entryRead])
      .then(async ([loadedSchema, entity]) => {
        if (!active || requestId !== openRequestId.current) return undefined;
        const nextPane = mobileEditorEntry(
          loadedSchema,
          preferredMobilePane.current,
        );
        setMobilePane(nextPane);
        if (createMode && routeEntityId === null) {
          if (!canCreateType) {
            setLoadError(`Creating ${entityType} is not allowed.`);
            return undefined;
          }
          const prefill = consumeStudioCreatePrefill(
            window.history.state,
            entityType,
            () =>
              window.history.replaceState(
                withoutStudioCreatePrefill(historyStateRecord()),
                "",
                window.location.href,
              ),
          );
          const starter = prefill
            ? undefined
            : routeStarter(activeTypeRef.current, creationSearch);
          const next = starter
            ? createStarterDraft(loadedSchema.fields, starter)
            : createPrefilledDraft(loadedSchema.fields, prefill);
          dispatchEditor({
            type: "creationStarted",
            draft: next.draft,
            body: next.body,
            ...(loadedSchema.isSingleton && { singleton: true }),
            ...(prefill && { prefilled: true }),
            // Never turn a private email subject into the saved note URL.
            ...(prefill?.source.href.startsWith("entity://") && {
              inboxId: `inbox-${crypto.randomUUID()}`,
            }),
            ...(!prefill &&
              !loadedSchema.isSingleton && {
                prefix: nestsType
                  ? collectionQuery(creationSearch).prefix
                  : null,
              }),
          });
          return undefined;
        }
        if (routeEntityId !== null && entity) {
          const document = createEditorDocument(entity);
          const pending = pendingOpenState.current;
          const canonicalPath = studioEntityPath(
            studioBasePath,
            entityType,
            routeEntityId,
          );
          const nextSave: SaveState =
            pending?.pathname === canonicalPath
              ? pending.save
              : { kind: "idle" };
          if (pending?.pathname === canonicalPath) {
            pendingOpenState.current = null;
          }
          dispatchEditor({
            type: "documentOpened",
            document,
            save: nextSave,
          });
          return undefined;
        }
        // Singletons skip the list: open the record, or start creating it.
        if (loadedSchema.isSingleton) {
          const loadedPage = await queryClient.ensureQueryData(
            entityListQueryOptions(
              api,
              entityType,
              collectionQuery("?scope=collection"),
            ),
          );
          if (!isCurrentRequest()) return undefined;
          const record = loadedPage.entities[0];
          if (record) {
            return queryClient
              .fetchQuery({
                ...entityDetailQueryOptions(api, entityType, record.id),
                staleTime: 0,
              })
              .then((entity) => {
                if (!active || requestId !== openRequestId.current) return;
                const document = createEditorDocument(entity);
                dispatchEditor({ type: "documentOpened", document });
              });
          }
          dispatchEditor({
            type: "creationStarted",
            singleton: true,
            draft: emptyDraft(loadedSchema.fields),
          });
        }
        return undefined;
      })
      .catch((error: unknown) => {
        if (routeEntityId && isWithdrawn(error))
          withdraw(queryClient, entityType, routeEntityId);
        if (!isCurrentRequest()) return;
        const message = readErrorMessage(error);
        if (pendingCreation)
          dispatchEditor({ type: "readBackFailed", message });
        else setLoadError(message);
      });
    return (): void => {
      active = false;
    };
  }, [
    createMode,
    currentStudioPathname,
    entityType,
    loadAttempt,
    queryClient,
    routePathname,
    creationSearch,
    routeTarget,
    canCreateType,
    nestsType,
  ]);

  const openEntity = useCallback(
    (
      id: string,
      nextState: SaveState = { kind: "idle" },
      type: string | null = entityType,
    ): void => {
      if (!type || !entityType) return;
      const pathname = studioEntityPath(studioBasePath, type, id);
      const sameEntity =
        type === entityType &&
        routeTarget.kind === "entity" &&
        routeTarget.entityType === entityType &&
        routeTarget.id === id;
      if (!sameEntity) {
        pendingOpenState.current = { pathname, save: nextState };
        const collectionPath = `${studioCollectionPath(studioBasePath, collectionType ?? entityType)}${collectionSearch(entityCollectionQuery)}`;
        const replaceCreation = createMode && nextState.kind === "saved";
        const historyState: unknown = history.location.state;
        const fromCollection =
          !replaceCreation ||
          (isPlainRecord(historyState) &&
            historyState["studioCollectionPath"] === collectionPath);
        history[replaceCreation ? "replace" : "push"](
          `${pathname}${collectionSearch(entityCollectionQuery)}`,
          fromCollection ? { studioCollectionPath: collectionPath } : undefined,
          nextState.kind === "saved" ? { ignoreBlocker: true } : undefined,
        );
        return;
      }
      const requestId = ++openRequestId.current;
      const requestedType = entityType;
      queryClient
        .fetchQuery({
          ...entityDetailQueryOptions(api, entityType, id),
          staleTime: 0,
        })
        .then((entity) => {
          if (
            requestId !== openRequestId.current ||
            selectedEntityTypeRef.current !== requestedType
          ) {
            return;
          }
          const document = createEditorDocument(entity);
          pendingOpenState.current = null;
          dispatchEditor({
            type: "documentOpened",
            document,
            save: nextState,
            keepEdits: true,
          });
          setFieldAssistState({ kind: "idle" });
        })
        .catch((error: unknown) => {
          if (isWithdrawn(error)) withdraw(queryClient, requestedType, id);
          if (requestId !== openRequestId.current) return;
          const message = readErrorMessage(error);
          // A save waiting for this read says so itself.
          dispatchEditor({ type: "readBackFailed", message });
          if (nextState.kind === "idle") setLoadError(message);
        });
    },
    [
      studioBasePath,
      currentStudioPathname,
      routeTarget,
      createMode,
      entityType,
      collectionType,
      entityCollectionQuery,
      queryClient,
      history,
    ],
  );

  const retryOpen = useCallback((): void => {
    setLoadAttempt((attempt) => attempt + 1);
  }, []);
  const supersedeOpen = useCallback((): void => {
    openRequestId.current += 1;
    documentRequestId.current += 1;
  }, []);
  const currentOpenRequest = useCallback(
    (): number => documentRequestId.current,
    [],
  );

  return {
    openEntity,
    loadError,
    setLoadError,
    retryOpen,
    supersedeOpen,
    currentOpenRequest,
    pendingOpenState,
  };
}
