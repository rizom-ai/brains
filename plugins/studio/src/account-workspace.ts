import type {
  CapabilityType,
  ConnectionType,
} from "@brains/contracts/owner-connection";
import type { StudioWorkspaceDescriptor } from "@brains/sdk/internal/service-runtime";
import type { StudioContext } from "./studio-context";
import type { UserPermissionLevel } from "@brains/sdk/interfaces";

import {
  STUDIO_ACCOUNT_WORKSPACE_ID,
  STUDIO_SHARED_WORKSPACE_ID,
} from "@brains/contracts";

export { STUDIO_ACCOUNT_WORKSPACE_ID, STUDIO_SHARED_WORKSPACE_ID };
export const STUDIO_ACCOUNT_WORKSPACE_RENDERER = "StudioAccountWorkspace";
export const STUDIO_SHARED_RENDERER = "StudioSharedWithMe";
/** A Public reader's Library shelf of one type's published records. */
export const STUDIO_PUBLISHED_RENDERER = "StudioPublishedShelf";
export const STUDIO_PUBLISHED_PREFIX = "studio:published:";
export const STUDIO_CONNECTIONS_ID = "studio:connections";
export const STUDIO_CONNECTIONS_RENDERER = "StudioConnections";
export const STUDIO_APPEARANCE_ID = "studio:appearance";
export const STUDIO_APPEARANCE_RENDERER = "StudioAppearance";
export const STUDIO_MODELS_ID = "studio:models";
export const STUDIO_MODELS_RENDERER = "StudioModels";
export const STUDIO_CAPABILITIES_ID = "studio:capabilities";
export const STUDIO_CAPABILITIES_RENDERER = "StudioCapabilities";

const connections: StudioPrivateWorkspaceDescriptor = {
  id: STUDIO_CONNECTIONS_ID,
  pluginId: "studio",
  label: "Connections",
  description: "The bots, email and services this brain uses.",
  rendererName: STUDIO_CONNECTIONS_RENDERER,
  priority: 40,
  permission: "admin",
  entityTypes: [],
  section: "settings",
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
  readonly section: StudioWorkspaceDescriptor["section"];
  readonly description?: string;
  readonly connections?: readonly ConnectionType[];
  readonly capabilities?: readonly CapabilityType[];
  readonly id:
    | typeof STUDIO_SHARED_WORKSPACE_ID
    | typeof STUDIO_ACCOUNT_WORKSPACE_ID
    | typeof STUDIO_CONNECTIONS_ID
    | typeof STUDIO_APPEARANCE_ID
    | typeof STUDIO_MODELS_ID
    | typeof STUDIO_CAPABILITIES_ID;
  readonly rendererName:
    | typeof STUDIO_SHARED_RENDERER
    | typeof STUDIO_ACCOUNT_WORKSPACE_RENDERER
    | typeof STUDIO_CONNECTIONS_RENDERER
    | typeof STUDIO_APPEARANCE_RENDERER
    | typeof STUDIO_MODELS_RENDERER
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

/** The connections installed; only the Anchor is offered a form's next step. */
export function studioConnections(
  context: Pick<StudioContext, "ownerSurfaces">,
  isAnchor = false,
): ConnectionType[] {
  return context
    .ownerSurfaces()
    .filter((item) => item.kind === "connection")
    .map((item) => (isAnchor ? item : { ...item, next: undefined }));
}

export function studioCapabilities(context: StudioContext): CapabilityType[] {
  return context.ownerSurfaces().filter((item) => item.kind === "capability");
}
export function listBuiltInStudioWorkspaces(
  permissionLevel: UserPermissionLevel,
  available: readonly ConnectionType[] = [],
  capabilities: readonly CapabilityType[] = [],
  models = false,
  dashboard = false,
): StudioPrivateWorkspaceDescriptor[] {
  if (
    permissionRank[permissionLevel] <
    permissionRank[STUDIO_ACCOUNT_WORKSPACE.permission]
  ) {
    return [];
  }
  const shared = available.filter((type) => type.workspace !== "models");
  return [
    {
      id: STUDIO_ACCOUNT_WORKSPACE.id,
      pluginId: STUDIO_ACCOUNT_WORKSPACE.pluginId,
      label: STUDIO_ACCOUNT_WORKSPACE.label,
      rendererName: STUDIO_ACCOUNT_WORKSPACE.rendererName,
      priority: STUDIO_ACCOUNT_WORKSPACE.priority,
      permission: STUDIO_ACCOUNT_WORKSPACE.permission,
      entityTypes: STUDIO_ACCOUNT_WORKSPACE.entityTypes,
      description: "Your sign-in, devices and apps, and how Studio looks.",
      section: "settings",
    },
    // Grants widen what Public and Trusted readers see; an Admin reads all.
    ...(permissionLevel === "admin"
      ? []
      : [
          {
            id: STUDIO_SHARED_WORKSPACE_ID,
            pluginId: "studio",
            label: "Shared with me",
            description: "What others gave you to read.",
            rendererName: STUDIO_SHARED_RENDERER,
            priority: 1,
            permission: "public",
            entityTypes: [],
            section: "library",
          } satisfies StudioPrivateWorkspaceDescriptor,
        ]),
    ...(dashboard && permissionLevel === "admin"
      ? [
          {
            ...connections,
            id: STUDIO_APPEARANCE_ID,
            rendererName: STUDIO_APPEARANCE_RENDERER,
            // Apart from Account's Appearance, which is this device's light or dark.
            label: "Dashboard appearance",
            description: "What visitors see on the brain's dashboard.",
            priority: 38,
            // Behind the Site's •••: what visitors see is set where the site is.
            section: "publish",
          } satisfies StudioPrivateWorkspaceDescriptor,
        ]
      : []),
    ...(models && permissionLevel === "admin"
      ? [
          {
            ...connections,
            id: STUDIO_MODELS_ID,
            rendererName: STUDIO_MODELS_RENDERER,
            label: "Models",
            description: "The AI services the brain thinks with.",
            connections: available.filter(
              (type) => type.workspace === "models",
            ),
            priority: 39,
          } satisfies StudioPrivateWorkspaceDescriptor,
        ]
      : []),
    ...(shared.length && permissionLevel === "admin"
      ? [{ ...connections, connections: shared }]
      : []),
    ...(capabilities.length && permissionLevel === "admin"
      ? [
          {
            ...connections,
            id: STUDIO_CAPABILITIES_ID,
            rendererName: STUDIO_CAPABILITIES_RENDERER,
            label: "Capabilities",
            description: "What the brain may do by itself.",
            priority: 41,
            section: "brain",
            capabilities,
          } satisfies StudioPrivateWorkspaceDescriptor,
        ]
      : []),
  ];
}
