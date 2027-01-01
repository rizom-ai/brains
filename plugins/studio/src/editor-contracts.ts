import type { PageOrders } from "./page-reference";
import type {
  AppendAuthAuditEventInput,
  AuthPrincipal,
  EntityStarter,
} from "@brains/contracts";
import type { ActorRef } from "@brains/contracts";
import type { ContentVisibility } from "@brains/sdk/internal/service-runtime";
import type { EntityTypeClassification } from "@brains/sdk/entities";
import type { StudioEntityDisplayMap, StudioTypeHierarchy } from "./config";
import type { GroupingDefinitionsSnapshot } from "./grouping-definitions-contract";
import type { StudioWorkspaceRegistry } from "@brains/sdk/internal/service-runtime";
import type { ChangeFeed } from "./change-feed";
import type { StudioContext } from "./studio-context";
import type { StudioHome } from "./home-contract";
import type { RoomPlan } from "./room-plan";
import type { SectionPage, SectionQuery } from "./section-contract";
import type { RoomPreferences } from "./room-preferences";
import type { RoomAssignments } from "./room-assignments";

export const STUDIO_ENTITY_PAGE_LIMIT = 25;

export interface StudioRequestAccess {
  principal: AuthPrincipal;
  actor: Extract<ActorRef, { kind: "user" }>;
  permissionLevel: AuthPrincipal["permissionLevel"];
  visibilityScope: ContentVisibility;
  isAnchor: boolean;
}

export interface StudioTypeCapabilities {
  canRead: boolean;
  canCreate: boolean;
  canUpdate: boolean;
  canDelete: boolean;
  canExtract: boolean;
  canPublish: boolean;
  canAssist: boolean;
}

/** One entity type in Studio's type list. */
export interface StudioEntityTypeInfo {
  entityType: string;
  classification: EntityTypeClassification;
  /** What the collection is called, e.g. "Notes". */
  label: string;
  /** What one entry is called, e.g. "Note"; singletons use it as their name. */
  singularLabel: string;
  isSingleton: boolean;
  hasBody: boolean;
  count: number;
  capabilities: StudioTypeCapabilities;
  hierarchy: StudioTypeHierarchy;
  /**
   * Whether an entry's fields are its own, as a site text's are its
   * section's; the editor asks for them by the entry's id.
   */
  fieldsPerEntry?: boolean;
  /**
   * Set where a person who may create an entry cannot do it in the form: the
   * brain makes it, or a page of its own. New does not offer it.
   */
  createdElsewhere?: true;
  /** Fields an entry must fill before it can be queued or published. */
  publishRequires?: string[] | undefined;
  /** Draft destinations before narrowing to the source note's audience. */
  noteDraftAudiences?: string[];
  /** Whether its entries collect others, such as a series or a topic; Studio lists their members. */
  collection?: boolean;
  /** The type this one lives in; Studio shows it inside that type, not on its own. */
  containedIn?: string | undefined;
  /**
   * The type this one's entries are refined into, for a caller who may
   * delete them and create that type; Studio offers Refine on the collection.
   */
  refinesInto?: { entityType: string; label: string } | undefined;
  /**
   * What a new entry can start from, offered by installed packages, for a
   * caller who may create one; the Library's New and the palette offer them.
   */
  starters?: EntityStarter[] | undefined;
}

/** Counts at the caller's visibility. An absent key means no Library page. */
export interface StudioMediaCounts {
  documents?: number;
  images?: number;
}

export type SharedChatHandler = (
  request: Request,
  access: StudioRequestAccess,
  requireAccess: (request: Request) => Promise<StudioRequestAccess | Response>,
) => Promise<Response>;

export interface EditorRouteOptions {
  defaultNoteVisibility?: "public" | "shared" | undefined;
  /** Base route the editor is served from, e.g. "/studio". */
  routePath: string;
  getContext: () => StudioContext;
  /** What changed in the brain, for the pages that are open. */
  changes?: ChangeFeed | undefined;
  push?: (request: Request, principal: AuthPrincipal) => Promise<Response>;
  sharedChat?: SharedChatHandler | undefined;
  libraryReader?:
    | { handle(request: Request, owner: AuthPrincipal): Promise<Response> }
    | undefined;
  assignments?: RoomAssignments | undefined;
  roomPreferences?: RoomPreferences | undefined;
  roomPlan?: RoomPlan | undefined;
  resolveAuthPrincipal: (
    request: Request,
  ) => Promise<AuthPrincipal | undefined>;
  getEntityDisplay: () => StudioEntityDisplayMap | undefined;
  workspaceRegistry: StudioWorkspaceRegistry;
  pageOrders?: PageOrders | undefined;
  getGroupingDefinitions?: () => GroupingDefinitionsSnapshot;
  recordAuditEvent?:
    ((event: AppendAuthAuditEventInput) => Promise<void>) | undefined;
  /** The brain's members, who people fields are assigned from. */
  listMembers?: (() => Promise<StudioMember[]>) | undefined;
  /** Home for one person: what needs them, what they were doing, what went out. */
  loadHome?:
    | ((
        access: StudioRequestAccess,
        signal?: AbortSignal,
      ) => Promise<StudioHome>)
    | undefined;
  /** A section's own page for one person. */
  loadSection?:
    | ((
        access: StudioRequestAccess,
        query: SectionQuery,
        signal?: AbortSignal,
      ) => Promise<SectionPage>)
    | undefined;
}

/** A brain member as people fields offer them: an id and a name. */
export interface StudioMember {
  id: string;
  name: string;
}

export type StudioRequestAccessResolution =
  | { state: "allowed"; access: StudioRequestAccess }
  | { state: "unauthenticated" };
