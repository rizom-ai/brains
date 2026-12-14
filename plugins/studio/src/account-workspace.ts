import {
  connectionIds,
  type ConnectionId,
} from "@brains/contracts/owner-connection";
import {
  capabilityIds,
  type CapabilityId,
} from "@brains/contracts/owner-capability";
import type { StudioContext } from "./studio-context";
import type { UserPermissionLevel } from "@brains/sdk/interfaces";

import { STUDIO_ACCOUNT_WORKSPACE_ID } from "@brains/contracts";

export { STUDIO_ACCOUNT_WORKSPACE_ID };
export const STUDIO_ACCOUNT_WORKSPACE_RENDERER = "StudioAccountWorkspace";
export const STUDIO_CONNECTIONS_ID = "studio:connections";
export const STUDIO_CONNECTIONS_RENDERER = "StudioConnections";
export const STUDIO_CAPABILITIES_ID = "studio:capabilities";
export const STUDIO_CAPABILITIES_RENDERER = "StudioCapabilities";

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
  readonly connections?: readonly (ConnectionId | "discord")[];
  readonly capabilities?: readonly CapabilityId[];
  readonly id:
    | typeof STUDIO_ACCOUNT_WORKSPACE_ID
    | typeof STUDIO_CONNECTIONS_ID
    | typeof STUDIO_CAPABILITIES_ID;
  readonly rendererName:
    | typeof STUDIO_ACCOUNT_WORKSPACE_RENDERER
    | typeof STUDIO_CONNECTIONS_RENDERER
    | typeof STUDIO_CAPABILITIES_RENDERER;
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

export function studioConnections(
  context: StudioContext,
): (ConnectionId | "discord")[] {
  return [
    ...(context.hasPlugin("chat") ? ["discord" as const] : []),
    ...connectionIds.filter((id) => context.routeByRole(`connection-${id}`)),
  ];
}

export function studioCapabilities(context: StudioContext): CapabilityId[] {
  return capabilityIds.filter((id) => context.routeByRole(`capability-${id}`));
}
export function listBuiltInStudioWorkspaces(
  permissionLevel: UserPermissionLevel,
  available: readonly (ConnectionId | "discord")[] = [],
  capabilities: readonly CapabilityId[] = [],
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
    ...(available.length && permissionLevel === "admin"
      ? [{ ...connections, connections: available }]
      : []),
    ...(capabilities.length && permissionLevel === "admin"
      ? [
          {
            ...connections,
            id: STUDIO_CAPABILITIES_ID,
            rendererName: STUDIO_CAPABILITIES_RENDERER,
            label: "Capabilities",
            priority: 41,
            capabilities,
          } satisfies StudioPrivateWorkspaceDescriptor,
        ]
      : []),
  ];
}
