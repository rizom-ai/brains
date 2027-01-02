import {
  createBuiltInStudioWorkspaceRegistration,
  type StudioWorkspaceRegistration,
} from "@brains/plugins";
import {
  createServicePluginContext,
  type createPluginHarness,
} from "@brains/plugins/test";
import { registerMemoryWorkspace } from "../../../src/lib/studio/memory-workspace";

/**
 * The Memory page as a brain registers it with Studio, over a test harness
 * that has the conversation-memory package installed.
 */
export async function registeredMemory(
  harness: ReturnType<typeof createPluginHarness>,
  options: { now?: () => Date; projectKey?: string } = {},
): Promise<StudioWorkspaceRegistration> {
  const shell = harness.getMockShell();
  const context = createServicePluginContext(shell, "conversation-memory");
  let registration: StudioWorkspaceRegistration | undefined;
  await registerMemoryWorkspace(
    {
      studio: {
        isAvailable: () => true,
        source: (input) =>
          createBuiltInStudioWorkspaceRegistration({ ...input, context }),
        register: async (registered): Promise<string> => {
          registration = { ...registered, pluginId: "conversation-memory" };
          return "/studio/workspaces/conversation-memory%3Amemory";
        },
        unregister: async () => true,
      },
      classRuntimeState: shell.getRuntimeState(),
      assignableMembers: async () => [
        { id: "usr_jo", name: "Jo" },
        { id: "usr_niels", name: "Niels" },
      ],
    },
    {
      entityService: harness.getEntityService(),
      projects: async () =>
        options.projectKey
          ? {
              key: options.projectKey,
              field: options.projectKey,
              types: ["decision", "insight"],
              reads: harness.getEntityService(),
            }
          : undefined,
    },
    options,
  );
  if (!registration) throw new Error("Memory was not registered");
  return registration;
}
