import type { SelectWorkspace } from "./use-studio-navigation-actions";
import type { DraftRecovery } from "./use-draft-recovery";
import type { AskSelection } from "./ask-panel-model";
import type { StudioCommentsState } from "./use-entry-comments";
import type { RoomNote } from "./room-note";
import type { StudioChatDraftStore } from "./studio-chat-drafts";
import type {
  RuntimeStudioWorkspaceData,
  RuntimeOperatorActionControl,
  RuntimeOperatorLaunchIntent,
} from "@brains/sdk/internal/service-runtime";
import type { EntityIdPath } from "@brains/sdk/internal/entity-runtime";
import type { Dispatch, ReactNode, SetStateAction } from "react";
import type { GroupingNavigation, MediaNavigation } from "./grouping-url-query";
import type {
  AgentTarget,
  StudioWorkspaceInfo,
  EntityDetail,
  EntitySummary,
  LibraryProject,
  EntityFolder,
  DestinationPreview,
  EntityTypeInfo,
  LifecycleStepRequest,
  LifecycleStepResult,
  SyncStatus,
  TypeSchema,
  PageTexts,
} from "./api";
import type { BodyMode } from "./body-editor";
import type { WantedAction } from "./use-wanted-action";
import type { StudioWorkspaceQuery } from "./queries";
import type { FieldAssistState } from "./use-field-assist";
import type {
  EditorWorkflowAction,
  EditorWorkflowState,
} from "./editor-workflow";
import type { StudioCollectionQuery } from "../../src/collection-query";
import type { RefineNotice } from "./refine";
import type { RefineOutcome } from "./refine-machine";

/** On a phone: the writing, or Details pulled up over it. */
export type MobileEditorPane = "details" | "write";

/** What is open on the page, whichever page that is. */
export interface OpenRecord {
  readonly entityType: string;
  readonly id: string;
  readonly title: string;
}

/** A page that can be asked about as a whole. */
export interface OpenPage {
  readonly page: string;
  readonly title: string;
}

export interface StudioAppViewProps {
  groupings?: GroupingNavigation | undefined;
  groupingView?: ReactNode;
  /** The media pages and their place in navigation. */
  media?: MediaNavigation | undefined;
  mediaView?: ReactNode;
  /** Home, drawn by the host in place of a workspace's declarative view. */
  homeView?: ReactNode;
  groupReturnLabel?: string | undefined;
  /** Existing values per grouping field, offered while editing membership. */
  groupingSuggestions?: Record<string, readonly string[]> | undefined;
  activeWorkspaceId: string | null;
  /** The open workspace's action whose form was asked for, as by ⌘K. */
  wantedAction?: WantedAction | null | undefined;
  types: EntityTypeInfo[];
  workspaces: StudioWorkspaceInfo[];
  workspaceError: string | null;
  readError?: string | null;
  onRetryRead?: () => void;
  declarativeWorkspaceData: RuntimeStudioWorkspaceData | null;
  workspaceQuery: StudioWorkspaceQuery;
  workspaceProject?: LibraryProject | undefined;
  pageVersion?: string | undefined;
  entityType: string | null;
  entities: EntitySummary[] | null;
  folders: EntityFolder[];
  /** Titles for the open prefix's segments, where a segment names a container. */
  collectionTrail?: ReadonlyArray<string | null> | undefined;
  /** For a page of site texts in another language: the texts it lacks. */
  pageTexts?: PageTexts | undefined;
  libraryProject?: LibraryProject | undefined;
  projectGrouping?: string | undefined;
  collectionPath: string;
  selectFolder: (prefix: EntityIdPath | null) => void;
  creationDestination: {
    data: DestinationPreview | null;
    pending: boolean;
    error: Error | null;
  };
  entityOffset: number;
  entityLimit: number;
  entityTotal: number;
  collectionQuery: StudioCollectionQuery;
  onCollectionQueryChange: (query: StudioCollectionQuery) => void;
  entityListLoading: boolean;
  schema: TypeSchema | null;
  editor: EditorWorkflowState;
  fieldAssist: FieldAssistState;
  bodyMode: BodyMode;
  mobilePane: MobileEditorPane;
  syncStatus: SyncStatus | null;
  baselineCommit: string | null;
  agentTargets: AgentTarget[];
  deleting: boolean;
  hasUnsavedChanges: boolean;
  navigationBlocked: boolean;
  dispatchEditor: Dispatch<EditorWorkflowAction>;
  setBodyMode: Dispatch<SetStateAction<BodyMode>>;
  setMobilePane: (pane: MobileEditorPane) => void;
  backToList: () => void;
  selectEntityType: (entityType: string) => void;
  selectWorkspace: SelectWorkspace;
  changeEntityPage: (offset: number) => void;
  openWorkspaceEntity: (
    entityType: string,
    entityId: string,
    threadId?: string,
  ) => void;
  openWorkspaceLaunch: (launch: RuntimeOperatorLaunchIntent) => void;
  performLifecycleStep: (
    request: LifecycleStepRequest,
  ) => Promise<LifecycleStepResult>;
  performDeclarativeAction: (
    action: RuntimeOperatorActionControl,
  ) => Promise<unknown>;
  onWorkspaceQueryChange: (
    workspaceId: string,
    query: StudioWorkspaceQuery,
    canonicalUrlQuery?: StudioWorkspaceQuery,
  ) => void;
  /** Open a new entry, filled from the starter named, if any. */
  startCreate: (starter?: string) => void;
  /** Open a listed entry; a collection can list its contents' type too. */
  openEntity: (entityId: string, entityType: string) => void;
  /** over: a version the person compared the draft with and chose to replace. */
  save: (acknowledgement?: string, over?: EntityDetail) => void;
  remove: () => void;
  onNavigationReset: () => void;
  onNavigationProceed: () => void;
  /** Unsaved edits kept in this browser, offered back when an entry opens. */
  draftRecovery?: DraftRecovery | undefined;
  /** What Studio says where the last confirmed refine lands. */
  refineNotice?: RefineNotice | null | undefined;
  /** A refine was confirmed in the library: follow it to its end. */
  onRefineConfirmed?: ((outcome: RefineOutcome) => void) | undefined;
  /** Ask beside the open entry, where the brain has Chat. */
  ask?: StudioAskState | undefined;
  /** Comments beside the open entry, where the brain keeps them. */
  comments?: StudioCommentsState | undefined;
}

/** Whether Ask is open beside the editor, and what it is about. */
export interface StudioAskState {
  chatApiPath: string;
  draftStore: StudioChatDraftStore;
  open: boolean;
  setOpen: (open: boolean) => void;
  /**
   * Told what Ask is about on a page that is not the editor: what is open
   * there, else the page itself; nothing where neither can be asked about.
   */
  setBeside: (beside: OpenRecord | OpenPage | null) => void;
  /** The passage selected in the body, which Ask is then about. */
  selection: AskSelection | null;
  setSelection: (selection: AskSelection | null) => void;
  /** The room about the entry that a link led here from. */
  roomId?: string | undefined;
  openInChat: (roomId: string) => void;
  /** Opens a new note with this in it; absent for who cannot make one. */
  makeNote?: ((note: RoomNote) => void) | undefined;
}
