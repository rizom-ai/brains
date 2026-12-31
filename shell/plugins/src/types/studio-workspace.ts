import type { UserPermissionLevel } from "@brains/templates";
import type { EntityLifecycle } from "../operator/entity-lifecycle";
import type {
  DECLARATIVE_STUDIO_WORKSPACE_RENDERER,
  StudioSection,
  StudioWorkspaceAlias,
  StudioWorkspaceOpens,
} from "../contracts/studio-workspace-contracts";

export {
  DECLARATIVE_STUDIO_WORKSPACE_RENDERER,
  STUDIO_SECTIONS,
  type StudioAttentionItem,
  type StudioPaletteAction,
  type StudioSection,
  type StudioWorkspaceActor,
  type StudioWorkspaceAttentionProvider,
  type StudioWorkspaceAlias,
  type StudioWorkspaceOpens,
  type StudioWorkspaceRegistration,
  type StudioWorkspaceRegistrationResult,
  type StudioWorkspaceUnregistration,
} from "../contracts/studio-workspace-contracts";

/**
 * Source-owned authorization for workspace providers: capabilities enforce
 * admin themselves instead of trusting the hosting surface's access gate.
 */
export function assertStudioWorkspaceAdmin(
  actor: { userPermissionLevel?: UserPermissionLevel | undefined },
  capability: string,
): void {
  if (actor.userPermissionLevel !== "admin") {
    throw new Error(`${capability} requires admin permission`);
  }
}

/** Optional server-side capability hosted by the first-party Studio. */
export type StudioWorkspaceRendererName =
  typeof DECLARATIVE_STUDIO_WORKSPACE_RENDERER;

/** Serializable registration fields exposed to the Studio browser. */
export interface StudioWorkspaceDescriptor {
  id: string;
  pluginId: string;
  label: string;
  /** What the page is for; its section's map says it. */
  description?: string | undefined;
  rendererName: StudioWorkspaceRendererName;
  priority: number;
  permission: UserPermissionLevel;
  urlQuery?: true | undefined;
  aliases?: readonly StudioWorkspaceAlias[] | undefined;
  /** The kind of entry this is the page for. */
  opens?: StudioWorkspaceOpens | undefined;
  /** The brain reads what the page shows, so it can be asked about it. */
  asks?: true | undefined;
  presentTool?: string | undefined;
  entityTypes: string[];
  /** The covered entity types' states and the steps between them. */
  lifecycle?: EntityLifecycle | undefined;
  /** The Studio section the workspace belongs to. */
  section: StudioSection;
  badge?: number | undefined;
}
