import type {
  ConnectionType,
  CapabilityType,
} from "@brains/contracts/owner-connection";
import type {
  RuntimeStudioWorkspaceData,
  StudioWorkspaceDescriptor,
} from "@brains/sdk/internal/service-runtime";
import type {
  EntityIdPath,
  EntityIdPathInput,
} from "@brains/sdk/internal/entity-runtime";
import type {
  StudioGrouping,
  GroupingDefinitionIssue,
} from "../../src/grouping-definitions-contract";
import type {
  StudioEntityTypeInfo,
  StudioMediaCounts,
} from "../../src/editor-contracts";
import type { OtherBrainsDisclosure } from "../../src/other-brains";
import type { RecordMakerDisclosure } from "../../src/record-maker";
import type { PageTexts, SectionReference } from "../../src/section-fields";
import type {
  STUDIO_ACCOUNT_WORKSPACE_RENDERER,
  STUDIO_CONNECTIONS_RENDERER,
  STUDIO_SHARED_RENDERER,
  STUDIO_PUBLISHED_RENDERER,
  STUDIO_CAPABILITIES_RENDERER,
  STUDIO_APPEARANCE_RENDERER,
  STUDIO_MODELS_RENDERER,
} from "../../src/account-workspace";
import type { STUDIO_SECTION_RENDERER } from "../../src/section-pages";
import type { STUDIO_CHAT_WORKSPACE_RENDERER } from "../../src/chat-workspace";

/** One entity type in Studio's type list, as the server describes it. */
export type EntityTypeInfo = StudioEntityTypeInfo;

/**
 * One workspace in Studio's rail: a registered workspace's descriptor, or one
 * of the host-owned Account and Chat workspaces.
 */
export interface StudioWorkspaceInfo extends Omit<
  StudioWorkspaceDescriptor,
  "rendererName"
> {
  rendererName:
    | "StudioProjects"
    | typeof STUDIO_SECTION_RENDERER
    | typeof STUDIO_PUBLISHED_RENDERER
    | typeof STUDIO_SHARED_RENDERER
    | StudioWorkspaceDescriptor["rendererName"]
    | typeof STUDIO_CONNECTIONS_RENDERER
    | typeof STUDIO_CAPABILITIES_RENDERER
    | typeof STUDIO_APPEARANCE_RENDERER
    | typeof STUDIO_MODELS_RENDERER
    | typeof STUDIO_ACCOUNT_WORKSPACE_RENDERER
    | typeof STUDIO_CHAT_WORKSPACE_RENDERER;
  chatApiPath?: string;
  connections?: readonly ConnectionType[];
  capabilities?: readonly CapabilityType[];
}

export interface StudioNavigation {
  mediaCounts: StudioMediaCounts;
  groupings: StudioGrouping[];
  projectGrouping?: string;
  types: EntityTypeInfo[];
  workspaces: StudioWorkspaceInfo[];
}

export interface StudioWorkspaceData {
  pageVersion?: string;
  project?: LibraryProject;
  id: string;
  rendererName: "DeclarativeOperatorWorkspace";
  data: RuntimeStudioWorkspaceData;
}

/** A lifecycle step an entry takes, as its type's workspace declares it. */
export interface LifecycleStepRequest {
  entityType: string;
  entityId: string;
  step: {
    action: string;
    label: string;
    confirms?: true | undefined;
    /** The fixed question its action asks first. */
    asks?: string | undefined;
  };
  /** The operator answered the step's question or prepared summary. */
  confirmed?: true | undefined;
  /** The prepared confirmation the operator confirmed, for a step asking one. */
  confirmationToken?: string | undefined;
}

export type LifecycleStepResult =
  | { success: true }
  | { success: false; error: string; code?: string }
  | { needsConfirmation: true; summary: string; token: string };

export interface FieldDescriptor {
  name: string;
  label: string;
  widget: string;
  /** What the field is for, as its schema describes it. */
  description?: string;
  required?: boolean;
  default?: unknown;
  options?: string[];
  /** What an option is called, where its own words would not say it. */
  optionLabels?: Record<string, string>;
  condition?: { field: string; value: unknown };
  field?: FieldDescriptor;
  fields?: FieldDescriptor[];
  /** For a value that is one of several kinds: the key that names its kind. */
  discriminator?: string;
  /** Each kind, the value its key takes, and that kind's own fields. */
  variants?: Array<{
    value: string;
    label: string;
    fields: FieldDescriptor[];
  }>;
  /** For a map whose keys are a fixed set: those keys, in order. */
  keys?: string[];
  /** For a grid (a map of maps) whose outer keys are a fixed set: its rows. */
  rows?: string[];
  /** For a grid whose inner keys are a fixed set: its columns. */
  columns?: string[];
  /** Holds a credential: kept out of drafts saved in the browser. */
  secret?: true;
  /** The column of a Library row this field fills. */
  column?: "date" | "excerpt" | "cover";
  /** A text a language version of the entry translates. */
  translatable?: true;
  /** A text whose empty value is a value: never asked for, kept empty. */
  empty?: true;
  /** For a list holding translatable texts: the key its items are matched
   * by in a language version. */
  translationKey?: string;
}

export type { StudioMember } from "../../src/editor-contracts";

export interface TypeSchema {
  groupingDefinitions?: {
    contributorTypes: Array<{ entityType: string; label: string }>;
    /** Authored exclusions whose registered types are system-owned; not options. */
    systemTypes: string[];
    issues: GroupingDefinitionIssue[];
  };
  entityType: string;
  format: "raw" | "frontmatter";
  isSingleton: boolean;
  hasBody: boolean;
  /** The body a new entry of the type starts from, where it states one. */
  bodyTemplate?: string | undefined;
  /** Set where the fields give an entry its address, so nobody names its file. */
  addressedByFields?: true;
  fields: FieldDescriptor[];
}

export interface EntitySummary {
  /** Adapter-owned metadata title; read-only and never inserted into frontmatter. */
  displayTitle?: string | undefined;
  id: string;
  entityType: string;
  frontmatter: Record<string, unknown>;
  updated: string;
  path?: EntityIdPath;
  /** How many entries a collection holds, such as a series' posts. */
  members?: { count: number; label: string } | undefined;
}

/** The entries picked to refine, a direction, and the approval when confirming. */
export interface RefineInput {
  entityType: string;
  ids: string[];
  direction?: string;
  approval?: Record<string, unknown>;
}

/** The brain's confirmation to put to the person, or where the refined entry lands. */
export type RefineAnswer =
  | { status: "confirm"; summary: string; approval: Record<string, unknown> }
  | { status: "queued"; entityType: string; entityId: string };

export interface EntityFolder {
  path: EntityIdPath;
  name: string;
  descendantCount: number;
  /** A container's folder is titled by the container. */
  title?: string;
}

export interface DestinationInput {
  entityType: string;
  idPath: EntityIdPathInput;
  frontmatter: Record<string, unknown>;
  body?: string;
}

export interface DestinationPreview {
  idPath: EntityIdPath;
  entityId: string;
  entityLeaf: { start: number; end: number };
  filePath: string | null;
  fileLeaf: { start: number; end: number } | null;
}

export interface LibraryProject {
  id: string;
  title: string;
  grouping: string;
  value: string;
}
export interface EntityPage {
  project?: LibraryProject;
  prefix?: EntityIdPath | null;
  folders?: EntityFolder[];
  entities: EntitySummary[];
  /** Count after applying the same filters and visibility scope as the page. */
  total: number;
  /** Titles for the prefix's segments, where a segment names a container. */
  trail?: Array<string | null>;
  /** For a page of site texts in another language: the texts it lacks. */
  pageTexts?: PageTexts;
}

/** The entries one collection holds, most recently updated first. */
export interface CollectionMembersPage {
  count: number;
  /** "12 posts", or "No posts" when it holds none yet. */
  label: string;
  total: number;
  entities: EntitySummary[];
}

/** One language version of an entry: its translated texts, in its shape. */
export interface EntryVersion {
  language: string;
  texts: Record<string, unknown>;
  contentHash: string;
}

interface SharingDisclosure {
  canShare?: boolean;
  audience?: string;
  audienceUnknown?: boolean;
}

export interface WritingImage {
  principal: string;
  entityType: string;
  id?: string;
  visibility: string;
  group: boolean;
}

export interface EntityDetail
  extends
    EntitySummary,
    SharingDisclosure,
    OtherBrainsDisclosure,
    RecordMakerDisclosure {
  sourceNoteId?: string;
  /** Who may read it, asked for this entry instead of as its type asks. */
  accessFields?: FieldDescriptor[];
  superseded?: boolean;
  frozen?: boolean;
  /** Public, but the brain was to write it, so what somebody wrote in it is
   * not shown to everyone. */
  heldFromPublic?: boolean;
  replacement?: { entityType: string; id: string };
  body: string;
  contentHash: string;
  created: string;
  /** Its language versions, for a type with texts to translate. */
  versions?: EntryVersion[];
  /** A translated site text's default-language text, for reference. */
  reference?: SectionReference;
}

export interface AgentTarget {
  id: string;
  label: string;
}

export interface GitSyncState {
  branch: string;
  hasChanges: boolean;
  ahead: number;
  behind: number;
  lastCommit: string | null;
  remote: string | null;
}

/**
 * Where the save pipeline stands beyond the entity db: whether directory-sync
 * is running (file export) and what git looks like (commit). Either half is
 * null when the corresponding plugin is absent.
 */
export interface SyncStatus {
  directorySync: { lastSync: string | null; watching: boolean } | null;
  git: GitSyncState | null;
}

export interface ValidationIssue {
  path: Array<string | number>;
  message: string;
}

export type GroupingPage = { grouping?: StudioGrouping } & (
  | {
      kind: "catalog";
      values: Array<{ value: string; count: number }>;
      total: number;
    }
  | { kind: "members"; entities: EntitySummary[]; total: number }
);

export type FieldAssistResponse =
  | {
      variant: "summarize";
      targetField: string;
      suggestion: string;
    }
  | {
      variant: "tag-suggest";
      targetField: string;
      suggestions: string[];
    };

/** An image's editable description, as Studio reads it. */
export interface SavedDetails {
  entityId: string;
  skipped: boolean;
  /** The version the save made. */
  version: string;
}

export interface ImageDetails extends SharingDisclosure, OtherBrainsDisclosure {
  id: string;
  title: string;
  alt: string;
  altSource: "fallback" | "generated" | "owner";
  contentHash: string;
  /** Of the file with its title and alt text, which a save is based on. */
  version: string;
  visibility: string;
  updated: string;
  /** The entries that use the image, as a cover or in their body. */
  usedIn?: Array<{ entityType: string; id: string; title: string }>;
}

/** A document as the Documents view lists it. */
export interface DocumentLibraryEntry {
  id: string;
  /** The title a person gave, or the file's name. */
  title: string;
  /** What the stored format is called: "PDF", "EPUB". */
  format: string;
  pageCount?: number;
  /** An EPUB has no pages: the sections of its spine. */
  sectionCount?: number;
  sizeBytes?: number;
  /** One line saying what the document is, when one was written. */
  description?: string;
  updated: string;
}

/** A document opened: its facts, what attaches it and what it was made from. */
export interface DocumentDetails
  extends
    DocumentLibraryEntry,
    SharingDisclosure,
    OtherBrainsDisclosure,
    RecordMakerDisclosure {
  visibility: string;
  /** The title a person gave; empty when there is none. */
  title: string;
  /** Who wrote the description: the brain, from the text, or a person. */
  descriptionSource?: "generated" | "owner";
  filename: string;
  contentHash: string;
  /** Of the file with its title and description, which a save is based on. */
  version: string;
  /** The entries that attach the document. */
  usedIn: Array<{ entityType: string; id: string; title: string }>;
  /** The entry a rendered document is a view of. */
  madeFrom?: { entityType: string; id: string; title: string };
  /** An EPUB's table of contents, shown where a browser has no viewer. */
  contents?: Array<{ title: string; depth: number }>;
  /** How far an uploaded document's text was read; a rendered one has none. */
  reading?:
    | { status: "read"; read: number; total: number; unit: string }
    | { status: "no-text" | "failed" | "waiting" };
}

/** An image as the Images view lists it. */
export interface ImageLibraryEntry {
  id: string;
  title: string;
  alt: string;
  altSource: ImageDetails["altSource"];
  updated: string;
}
