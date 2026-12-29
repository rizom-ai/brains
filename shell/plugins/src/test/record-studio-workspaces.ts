import type { IShell } from "../interfaces";
import {
  studioWorkspaceRegistrationSchema,
  type StudioWorkspaceRegistration,
  type StudioWorkspaceUnregistration,
} from "../contracts/studio-workspace-contracts";

export interface RecordStudioWorkspacesOptions {
  /**
   * Mount a Studio host, so registrations answer a URL: `true` (the default)
   * serves each at `/studio/workspaces/<encoded id>`, a function at its own
   * URL, and `false` mounts none, as in a brain without Studio.
   */
  host?: boolean | ((workspaceId: string) => string);
}

export interface RecordedStudioWorkspaces {
  /** Each registration, parsed as the registry stores it, in order. */
  readonly registered: StudioWorkspaceRegistration[];
  /** Each withdrawal a plugin asked for, in order. */
  readonly withdrawn: StudioWorkspaceUnregistration[];
}

/**
 * Record what plugins register into a mock shell's Studio workspace
 * registry, and mount a Studio host on it unless told not to. Registrations
 * still land in the registry, so Studio and the agent tools read them.
 */
export function recordStudioWorkspaces(
  shell: Pick<IShell, "getStudioWorkspaceRegistry">,
  options: RecordStudioWorkspacesOptions = {},
): RecordedStudioWorkspaces {
  const registry = shell.getStudioWorkspaceRegistry();
  const recorded: RecordedStudioWorkspaces = { registered: [], withdrawn: [] };
  const host = options.host ?? true;
  if (host !== false) {
    registry.mountHost({
      pluginId: "studio",
      workspaceUrl:
        typeof host === "function"
          ? host
          : (id): string => `/studio/workspaces/${encodeURIComponent(id)}`,
      reservedIds: [],
    });
  }
  const register = registry.register.bind(registry);
  const withdraw = registry.withdraw.bind(registry);
  registry.register = (input): ReturnType<typeof register> => {
    const stored = register(input);
    recorded.registered.push(studioWorkspaceRegistrationSchema.parse(input));
    return stored;
  };
  registry.withdraw = (pluginId, workspaceId): boolean => {
    recorded.withdrawn.push({
      pluginId,
      ...(workspaceId !== undefined ? { workspaceId } : {}),
    });
    return withdraw(pluginId, workspaceId);
  };
  return recorded;
}
