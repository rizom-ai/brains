/** @jsxImportSource react */
import { renderToStaticMarkup } from "react-dom/server";
import { StudioAppView, type StudioAppViewProps } from "./app-view";
import { StudioChatDraftStore } from "./studio-chat-drafts";
import {
  studioCollectionQuerySchema,
  type StudioCollectionQuery,
} from "../../src/collection-query";
import type {
  EntityDetail,
  EntityTypeInfo,
  FieldDescriptor,
  LifecycleStepResult,
  TypeSchema,
} from "./api";
import { studioTypeHierarchy } from "../../src/config";
import { StudioEditorPane } from "./studio-editor-pane";
import { StudioLibraryPane } from "./studio-library-pane";
import { StudioWorkspacePane } from "./studio-workspace-pane";

async function successfulLifecycleStep(): Promise<LifecycleStepResult> {
  return { success: true };
}

export const stringField: FieldDescriptor = {
  name: "title",
  label: "Title",
  widget: "string",
};
export const textField: FieldDescriptor = {
  name: "summary",
  label: "Summary",
  widget: "text",
  required: false,
};
export const booleanField: FieldDescriptor = {
  name: "published",
  label: "Published",
  widget: "boolean",
  required: false,
};
export const numberField: FieldDescriptor = {
  name: "weight",
  label: "Weight",
  widget: "number",
  required: false,
};
export const selectField: FieldDescriptor = {
  name: "status",
  label: "Status",
  widget: "select",
  options: ["draft", "published"],
};

export function renderCapabilityView(
  capabilities: EntityTypeInfo["capabilities"],
  mode: "browse" | "edit" | "create",
  page: {
    offset?: number;
    limit?: number;
    total?: number;
    loading?: boolean;
    opening?: boolean;
    readError?: string;
    query?: Partial<StudioCollectionQuery>;
    dirty?: boolean;
    hasBody?: boolean;
    entityType?: string;
    entity?: Partial<EntityDetail>;
    format?: TypeSchema["format"];
    folders?: StudioAppViewProps["folders"];
    singleton?: boolean;
    fields?: FieldDescriptor[];
    frontmatter?: Record<string, unknown>;
    groupings?: StudioAppViewProps["groupings"];
    askOpen?: boolean;
    segment?: string;
    mobilePane?: StudioAppViewProps["mobilePane"];
    site?: boolean;
    createdElsewhere?: boolean;
  } = {},
): string {
  const entityType = page.entityType ?? "post";
  const entity: EntityDetail = {
    id: "post-1",
    entityType,
    frontmatter: page.frontmatter ?? { title: "Post one", status: "draft" },
    body: "Post body",
    contentHash: "post-1-hash",
    created: "2026-07-01T00:00:00.000Z",
    updated: "2026-07-01T00:00:00.000Z",
    ...page.entity,
  };
  const schema: TypeSchema = {
    entityType,
    format: page.format ?? "frontmatter",
    isSingleton: page.singleton ?? false,
    hasBody: page.hasBody ?? true,
    fields: page.fields ?? [stringField],
  };
  const type: EntityTypeInfo = {
    entityType,
    classification: "content",
    label: entityType === "site-content" ? "Site content" : "Posts",
    singularLabel: entityType === "site-content" ? "Site content" : "Post",
    isSingleton: page.singleton ?? false,
    hasBody: page.hasBody ?? true,
    count: page.total ?? 1,
    hierarchy: studioTypeHierarchy(entityType),
    capabilities,
    ...(page.createdElsewhere && { createdElsewhere: true }),
  };
  const props: StudioAppViewProps = {
    ...(page.groupings && { groupings: page.groupings }),
    activeWorkspaceId: null,
    readError: page.readError ?? null,
    onRetryRead: () => {},
    types: [type],
    workspaces: [
      ...(page.site
        ? [
            {
              id: "site-builder:site",
              label: "Site",
              section: "publish",
              pluginId: "site-builder",
              rendererName: "DeclarativeOperatorWorkspace",
              priority: 50,
              permission: "trusted",
              entityTypes: [],
            } satisfies StudioAppViewProps["workspaces"][number],
          ]
        : []),
      {
        id: "publishing",
        section: "publish",
        pluginId: "content-pipeline",
        label: "Publishing",
        rendererName: "DeclarativeOperatorWorkspace",
        priority: 40,
        permission: "trusted",
        entityTypes: ["post"],
        lifecycle: {
          field: "status",
          initial: "draft",
          states: [
            { id: "draft", label: "Draft" },
            { id: "published", label: "Published" },
          ],
          steps: [
            {
              action: "queue",
              label: "Add to queue",
              from: ["draft"],
              to: "draft",
            },
            {
              action: "publish",
              label: "Publish now",
              from: ["draft"],
              to: "published",
            },
          ],
        },
      },
    ],
    workspaceError: null,
    declarativeWorkspaceData: null,
    workspaceQuery: { offset: 0, limit: 50 },
    entityType,
    entities: page.total === 0 ? [] : [entity],
    folders: page.folders ?? [],
    collectionPath: "/studio/entities/post",
    selectFolder: () => {},
    creationDestination: { data: null, pending: false, error: null },
    entityOffset: page.offset ?? 0,
    entityLimit: page.limit ?? 10,
    entityTotal: page.total ?? 1,
    collectionQuery: studioCollectionQuerySchema.parse({
      offset: page.offset,
      limit: page.limit,
      ...page.query,
    }),
    onCollectionQueryChange: () => {},
    entityListLoading: page.loading ?? false,
    schema: page.opening ? null : schema,
    editor: {
      mode:
        mode === "edit"
          ? { kind: "edit", entity }
          : mode === "create" && page.segment !== undefined
            ? { kind: mode, segment: page.segment }
            : { kind: mode },
      draft: entity.frontmatter,
      body: entity.body,
      save: { kind: "idle" },
      deleteOpen: false,
    },
    fieldAssist: {
      of: () => ({ kind: "idle" }),
      run: () => {},
      apply: () => {},
      discard: () => {},
    },
    bodyMode: "write",
    mobilePane: page.mobilePane ?? "details",
    syncStatus: null,
    baselineCommit: null,
    agentTargets: [],
    ask: {
      chatApiPath: "/api/chat",
      draftStore: new StudioChatDraftStore(),
      open: page.askOpen ?? false,
      setOpen: () => {},
      selection: null,
      setSelection: () => {},
      setBeside: () => {},
      openInChat: () => {},
    },
    deleting: false,
    hasUnsavedChanges: page.dirty ?? false,
    navigationBlocked: false,
    dispatchEditor: () => {},
    setBodyMode: () => {},
    setMobilePane: () => {},
    backToList: () => {},
    selectEntityType: () => {},
    selectWorkspace: () => {},
    changeEntityPage: () => {},
    openWorkspaceEntity: () => {},
    openWorkspaceLaunch: () => {},
    performLifecycleStep: successfulLifecycleStep,
    performDeclarativeAction: async () => ({}),
    onWorkspaceQueryChange: () => {},
    startCreate: () => {},
    openEntity: () => {},
    save: () => {},
    remove: () => {},
    onNavigationReset: () => {},
    onNavigationProceed: () => {},
  };
  return renderToStaticMarkup(
    <StudioAppView
      {...props}
      panes={{ StudioEditorPane, StudioLibraryPane, StudioWorkspacePane }}
    />,
  );
}
