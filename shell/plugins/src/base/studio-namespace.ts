import type {
  StudioWorkspaceRegistration,
  StudioWorkspaceRegistrationResult,
} from "../contracts/studio-workspace-contracts";
import type { StudioWorkspaceRegistry } from "../operator/studio-workspace-registry";

export interface IStudioNamespace {
  /**
   * Whether workspaces can be registered in this process: in every serving
   * process, Studio or not, and never in a job worker.
   */
  isAvailable(): boolean;

  /**
   * Register a Studio workspace, for Studio and the brain's agent. The reply
   * carries its URL when a Studio is mounted; false in a job worker.
   */
  registerWorkspace(
    workspace: Omit<StudioWorkspaceRegistration, "pluginId">,
  ): Promise<StudioWorkspaceRegistrationResult | false>;

  /** Withdraw one workspace or every workspace owned by this plugin. */
  unregisterWorkspace(workspaceId?: string): Promise<boolean>;
}

export function createStudioNamespace(
  registry: StudioWorkspaceRegistry,
  pluginId: string,
  executionOnly: boolean,
): IStudioNamespace {
  return {
    isAvailable: (): boolean => !executionOnly,
    async registerWorkspace(
      workspace,
    ): Promise<StudioWorkspaceRegistrationResult | false> {
      if (executionOnly) return false;
      const { id } = registry.register({ ...workspace, pluginId });
      const workspaceUrl = registry.workspaceUrlOf(id);
      return workspaceUrl === undefined ? {} : { workspaceUrl };
    },

    async unregisterWorkspace(workspaceId): Promise<boolean> {
      return registry.withdraw(pluginId, workspaceId);
    },
  };
}
