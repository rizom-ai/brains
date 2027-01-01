/** @jsxImportSource react */
import * as stylex from "@stylexjs/stylex";
import { askStyles } from "./studio-ask-panel.styles";
import { askFields, type AskDraft } from "./ask-panel-model";
import { Button, ConfirmDialog } from "@brains/app-ui-react";
import {
  lazy,
  Suspense,
  useState,
  type ComponentType,
  type ReactElement,
  type ReactNode,
} from "react";
import { typographyStyles } from "./studio-typography.styles";
import { libraryStyles as library } from "./studio-library.styles";
import { StudioStatus } from "./studio-status";
import { headStyles } from "./studio-page-head.styles";
import { editorLayoutStyles as layout } from "./studio-editor-layout.styles";
import {
  accountClass,
  accountStyles as accountLayout,
} from "./studio-account.styles";
import { useStudioNavigationCollapsed } from "./studio-navigation-state";
import { editorClassName as editorClass } from "./studio-editor.styles";
import type { TypeSchema } from "./api";
import { DeleteDialog } from "./editor-status";
import { entityTitle } from "./ui-utils";
import { StudioChrome } from "./studio-chrome";
import {
  navigationClassName as navClass,
  navigationStyles as nav,
} from "./studio-navigation.styles";

import type { MobileEditorPane, StudioAppViewProps } from "./app-view-props";
import { STUDIO_MEDIA_PAGES } from "./grouping-url-query";
import { deriveStudioAppModel, type StudioAppModel } from "./studio-app-model";
import {
  deriveNavigationModel,
  menuWorkspace,
  type NavigationProps,
} from "./studio-navigation-model";
import { pageParts, StudioPageParts } from "./studio-page-parts";

import { StudioSidebar } from "./studio-type-navigation";
export type { MobileEditorPane, StudioAppViewProps } from "./app-view-props";

/** Pane preferences are presentation-only and stay in the mounted app. */
/**
 * Where a phone opens an entry: on what it says, or where a new one is
 * written. Properties are one tap away; a bodyless record has only them.
 */
export function mobileEditorEntry(
  schema: Pick<TypeSchema, "format" | "hasBody">,
  preferred: MobileEditorPane | null,
): MobileEditorPane {
  if (!schema.hasBody) return "details";
  // The writing reads as the page will: an entry opens on it, new or not.
  return preferred ?? "write";
}

export function StudioAppStatus(props: {
  message: string;
  busy?: boolean;
  error?: boolean;
  onRetry?: () => void;
  onHome?: () => void;
  children?: ReactNode;
}): ReactElement {
  return (
    <div
      className={editorClass(
        "studio",
        library.frame,
        typographyStyles.operatorRoles,
      )}
      data-studio-shell=""
    >
      <StudioChrome contextLabel="Studio" />
      <main
        aria-label="Studio status"
        className={editorClass("", headStyles.inset)}
      >
        <StudioStatus
          tone={props.error ? "error" : props.busy ? "busy" : undefined}
          onRetry={props.onRetry}
        >
          {props.message}
          {props.onHome && (
            <Button type="button" variant="ghost" onClick={props.onHome}>
              Open Studio
            </Button>
          )}
        </StudioStatus>
        {props.children}
      </main>
    </div>
  );
}

export function StudioPrivateWorkspaceView(props: {
  label: string;
  navigation: NavigationProps;
  children: ReactNode;
}): ReactElement {
  const navigationCollapsed = useStudioNavigationCollapsed();
  const [toggleHost, setToggleHost] = useState<HTMLSpanElement | null>(null);
  const { navigation } = props;
  const { place } = deriveNavigationModel(navigation);
  return (
    <div
      className={editorClass(
        "studio",
        library.frame,
        typographyStyles.operatorRoles,
      )}
      data-view="account"
      data-studio-shell=""
    >
      <StudioChrome
        contextLabel={props.label}
        navigation={{ ...navigation, toggleRef: setToggleHost }}
      />
      <div
        className={navClass(
          "",
          layout.body,
          nav.shell,
          navigationCollapsed && nav.shellCollapsed,
          pageParts(place).length > 0 && nav.shellParts,
        )}
        data-studio-body=""
      >
        <aside className={navClass("rail", nav.rail)}>
          <StudioSidebar {...navigation} toggleHost={toggleHost} />
        </aside>
        <StudioPageParts place={place} navigation={navigation} />
        <main
          className={accountClass("account-studio-pane", accountLayout.pane)}
        >
          {props.children}
        </main>
      </div>
    </div>
  );
}

type Pane = ComponentType<StudioAppViewProps & { model: StudioAppModel }>;

export function StudioAppView({
  panes: { StudioEditorPane, StudioLibraryPane, StudioWorkspacePane },
  ...props
}: StudioAppViewProps & {
  panes: {
    StudioEditorPane: Pane;
    StudioLibraryPane: Pane;
    StudioWorkspacePane: Pane;
  };
}): ReactElement {
  const navigationCollapsed = useStudioNavigationCollapsed();
  const [toggleHost, setToggleHost] = useState<HTMLSpanElement | null>(null);
  const {
    activeWorkspaceId,
    types,
    workspaces,
    entityType,
    editor,
    deleting,
    navigationBlocked,
    dispatchEditor,
    selectEntityType,
    selectWorkspace,
    remove,
    onNavigationReset,
    onNavigationProceed,
  } = props;
  const { mode, deleteOpen } = editor;
  const model = deriveStudioAppModel(props);
  const askPanel = askPanelFor(props, model) ?? commentsPanelFor(props);
  const { editing, canDelete, collectionLabel, workspaceBadges } = model;
  const navigation: NavigationProps = {
    groupings: props.groupings,
    media: props.media,
    types,
    workspaces,
    active:
      activeWorkspaceId || props.groupings?.active || props.media?.active
        ? null
        : entityType,
    activeWorkspace: menuWorkspace(activeWorkspaceId, props.workspaceQuery),
    workspaceBadges,
    onSelect: selectEntityType,
    onSelectWorkspace: selectWorkspace,
  };
  const { place } = deriveNavigationModel(navigation);
  // A pending read replaces the pane, never the navigation around it.
  const loading = activeWorkspaceId
    ? !props.declarativeWorkspaceData && !props.workspaceError
    : entityType && !props.schema && !props.readError;
  const waiting = (
    <StudioStatus placement="page" tone="busy">
      Loading {collectionLabel}…
    </StudioStatus>
  );
  return (
    <div
      className={editorClass(
        "studio",
        library.frame,
        typographyStyles.operatorRoles,
      )}
      data-studio-shell=""
      data-view={
        props.groupingView
          ? "grouping"
          : props.mediaView
            ? (props.media?.active ?? "images")
            : activeWorkspaceId
              ? "workspace"
              : editing
                ? "editor"
                : "listing"
      }
    >
      <StudioChrome
        pageTitle={editing ? model.editorHead.title : undefined}
        contextLabel={
          props.groupReturnLabel ??
          STUDIO_MEDIA_PAGES.find((page) => page.key === props.media?.active)
            ?.label ??
          props.groupings?.items.find(
            (grouping) => grouping.key === props.groupings?.active,
          )?.label ??
          collectionLabel
        }
        navigation={{ ...navigation, toggleRef: setToggleHost }}
      />
      <div
        className={navClass(
          "",
          layout.body,
          nav.shell,
          navigationCollapsed && nav.shellCollapsed,
          pageParts(place).length > 0 && nav.shellParts,
        )}
        data-studio-body=""
      >
        <aside
          className={navClass("rail", nav.rail)}
          aria-label="Studio navigation"
        >
          <StudioSidebar
            {...navigation}
            toggleHost={toggleHost}
            focus={editing}
          />
        </aside>
        <StudioPageParts place={place} navigation={navigation} />
        {props.groupingView ??
          props.mediaView ??
          props.homeView ??
          (loading ? (
            <main>{waiting}</main>
          ) : activeWorkspaceId ? (
            <Suspense fallback={<main>{waiting}</main>}>
              <StudioWorkspacePane {...props} model={model} />
            </Suspense>
          ) : !editing ? (
            <Suspense fallback={<main>{waiting}</main>}>
              <StudioLibraryPane {...props} model={model} />
            </Suspense>
          ) : (
            // One shape with Ask open or closed: opening it must not
            // rebuild the editor, its caret, scroll and undo history.
            <div
              {...stylex.props(askStyles.row, !askPanel && askStyles.closed)}
            >
              <main {...stylex.props(askStyles.grow)}>
                <Suspense fallback={waiting}>
                  <StudioEditorPane {...props} model={model} />
                </Suspense>
              </main>
              {askPanel}
            </div>
          ))}
      </div>
      {deleteOpen && mode.kind === "edit" && canDelete && (
        <DeleteDialog
          title={entityTitle(mode.entity)}
          deleting={deleting}
          onCancel={() => dispatchEditor({ type: "deleteCancelled" })}
          onConfirm={remove}
        />
      )}
      {navigationBlocked && (
        <ConfirmDialog
          mark="↩"
          title="Discard unsaved changes?"
          titleId="discard-navigation-title"
          cancelLabel="Keep editing"
          confirmLabel="Discard and continue"
          confirmVariant="danger"
          onCancel={onNavigationReset}
          onConfirm={onNavigationProceed}
        >
          <p>
            Leaving discards your unsaved changes. It won’t undo anything
            already saved.
          </p>
        </ConfirmDialog>
      )}
    </div>
  );
}

// Comments load with their first opening, as Ask does.
const LazyCommentsPanel = lazy(async () => {
  const module = await import("./studio-comments-beside");
  return { default: module.StudioCommentsBeside };
});

/** Comments beside the open entry, when they are open. */
function commentsPanelFor(props: StudioAppViewProps): ReactElement | null {
  const { comments, editor } = props;
  const { mode } = editor;
  if (!comments?.open || mode.kind !== "edit") return null;
  return (
    <Suspense fallback={null}>
      <LazyCommentsPanel
        comments={comments}
        entry={{ entityType: mode.entity.entityType, entityId: mode.entity.id }}
        text={editor.body}
        onClose={() => comments.setOpen(false)}
      />
    </Suspense>
  );
}

/**
 * Ask beside the open entry, when it is open and the entry can be assisted.
 * A proposal goes into the draft through the editor's own changes, so it is
 * saved, discarded or kept for recovery like any other edit.
 */
// Ask loads with its first opening, so editing never waits on Chat.
const LazyAskPanel = lazy(async () => {
  const module = await import("./studio-ask-beside");
  return { default: module.StudioAskBeside };
});

function askPanelFor(
  props: StudioAppViewProps,
  model: ReturnType<typeof deriveStudioAppModel>,
): ReactElement | null {
  const { ask, editor, dispatchEditor } = props;
  const { mode, body } = editor;
  if (!ask?.open || mode.kind !== "edit" || !model.canAsk) return null;
  const descriptors = model.entitySchema.fields;
  const { entity } = mode;
  const words = (value: unknown): string =>
    typeof value === "string" ? value : "";
  const draft: AskDraft = {
    read: (field) => (field === "body" ? body : words(editor.draft[field])),
    saved: (field) =>
      field === "body" ? entity.body : words(entity.frontmatter[field]),
    write: (field, text, fromBrains) => {
      const descriptor = descriptors.find(({ name }) => name === field);
      if (field === "body") dispatchEditor({ type: "bodyChanged", body: text });
      else if (descriptor)
        dispatchEditor({ type: "fieldChanged", descriptor, raw: text });
      dispatchEditor({ type: "answerApplied", brains: fromBrains });
    },
  };
  return (
    <Suspense fallback={null}>
      <LazyAskPanel
        key={`${model.selectedEntityType}:${mode.entity.id}:${ask.roomId ?? ""}`}
        roomId={ask.roomId}
        onOpenInChat={ask.openInChat}
        onMakeNote={ask.makeNote}
        chatApiPath={ask.chatApiPath}
        draftStore={ask.draftStore}
        entityType={model.selectedEntityType}
        entityId={mode.entity.id}
        title={model.editorHead.title}
        typeLabel={model.entryLabel.toLowerCase()}
        draft={draft}
        selection={ask.selection}
        onClearSelection={() => ask.setSelection(null)}
        fields={model.canAssist ? askFields(descriptors) : []}
        agents={props.agentTargets}
        onClose={() => ask.setOpen(false)}
      />
    </Suspense>
  );
}
