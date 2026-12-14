import type { UserPermissionLevel } from "@brains/sdk/interfaces";

import { STUDIO_ACCOUNT_WORKSPACE_ID } from "@brains/contracts";

export { STUDIO_ACCOUNT_WORKSPACE_ID };
export const STUDIO_ACCOUNT_WORKSPACE_RENDERER = "StudioAccountWorkspace";
export const STUDIO_CONNECTIONS_ID = "studio:connections";
export const STUDIO_CONNECTIONS_RENDERER = "StudioConnections";

const connections: StudioPrivateWorkspaceDescriptor = {
  id: STUDIO_CONNECTIONS_ID,
  pluginId: "studio",
  label: "Connections",
  rendererName: STUDIO_CONNECTIONS_RENDERER,
  priority: 40,
  permission: "admin",
  entityTypes: [],
  section: "brain",
};

interface StudioAccountWorkspaceDefinition {
  readonly id: typeof STUDIO_ACCOUNT_WORKSPACE_ID;
  readonly pluginId: "studio";
  readonly label: string;
  readonly rendererName: typeof STUDIO_ACCOUNT_WORKSPACE_RENDERER;
  readonly priority: number;
  readonly permission: UserPermissionLevel;
  readonly entityTypes: readonly [];
}

interface StudioPrivateWorkspaceDescriptor extends Omit<
  StudioAccountWorkspaceDefinition,
  "id" | "rendererName"
> {
  readonly section: "brain";
  readonly id:
    typeof STUDIO_ACCOUNT_WORKSPACE_ID | typeof STUDIO_CONNECTIONS_ID;
  readonly rendererName:
    | typeof STUDIO_ACCOUNT_WORKSPACE_RENDERER
    | typeof STUDIO_CONNECTIONS_RENDERER;
}

/**
 * Host-owned because its passkey ceremony needs fixed browser code. It is still
 * a normal Studio workspace for routing, navigation, and admission.
 */
export const STUDIO_ACCOUNT_WORKSPACE: StudioAccountWorkspaceDefinition = {
  id: STUDIO_ACCOUNT_WORKSPACE_ID,
  pluginId: "studio",
  label: "Account",
  rendererName: STUDIO_ACCOUNT_WORKSPACE_RENDERER,
  priority: 0,
  permission: "public",
  entityTypes: [],
};

const permissionRank: Record<UserPermissionLevel, number> = {
  public: 0,
  trusted: 1,
  admin: 2,
};

export function listBuiltInStudioWorkspaces(
  permissionLevel: UserPermissionLevel,
  hasChat = false,
): StudioPrivateWorkspaceDescriptor[] {
  if (
    permissionRank[permissionLevel] <
    permissionRank[STUDIO_ACCOUNT_WORKSPACE.permission]
  ) {
    return [];
  }
  return [
    {
      id: STUDIO_ACCOUNT_WORKSPACE.id,
      pluginId: STUDIO_ACCOUNT_WORKSPACE.pluginId,
      label: STUDIO_ACCOUNT_WORKSPACE.label,
      rendererName: STUDIO_ACCOUNT_WORKSPACE.rendererName,
      priority: STUDIO_ACCOUNT_WORKSPACE.priority,
      permission: STUDIO_ACCOUNT_WORKSPACE.permission,
      entityTypes: STUDIO_ACCOUNT_WORKSPACE.entityTypes,
      // Reached from the account menu, not from a section's list.
      section: "brain",
    },
    ...(hasChat && permissionLevel === "admin" ? [connections] : []),
  ];
}
