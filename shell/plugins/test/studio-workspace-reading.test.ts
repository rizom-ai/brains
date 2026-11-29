import { describe, expect, it } from "bun:test";
import { z } from "@brains/utils/zod";
import { createMockShell } from "../src/test/mock-shell";
import {
  defineServicePlugin,
  defineStudioWorkspace,
  instantiatePluginPackageDefinition,
  studioWorkspaceRegisterContract,
  type StudioWorkspaceActor,
  type StudioWorkspaceRegistration,
} from "../src";

// A loader is told why its data is read: for the page a person opened, or
// for the navigation, which counts the page's badge and what needs the
// person without anyone having opened it. A page that remembers a visit
// records one only for the first.
const visits = defineStudioWorkspace({
  id: "visits",
  label: "Visits",
  permission: "trusted",
  data: z.object({ open: z.number() }),
  actions: [],
  badge: ({ data }) => data.open,
  attention: () => [],
  view: () => ({ blocks: [] }),
});

const anchor: StudioWorkspaceActor = {
  interfaceType: "studio",
  userId: "usr_anchor",
  actor: { kind: "user", userId: "usr_anchor" },
  userPermissionLevel: "admin",
  visibilityScope: "restricted",
  isAnchor: true,
};

async function registered(
  readings: string[],
): Promise<StudioWorkspaceRegistration> {
  const shell = createMockShell();
  const workspaces: StudioWorkspaceRegistration[] = [];
  shell
    .getMessageBus()
    .subscribe<StudioWorkspaceRegistration>(
      studioWorkspaceRegisterContract.name,
      (message) => {
        workspaces.push(message.payload);
        return { success: true, data: { workspaceUrl: "/studio/visits" } };
      },
    );
  const [service] = instantiatePluginPackageDefinition(
    defineServicePlugin(
      { id: "fixture-visits", config: z.object({}) },
      {
        studioWorkspaces: (context) => [
          visits.bind(context, {
            load: ({ reading }) => {
              readings.push(reading);
              return { open: 1 };
            },
            actions: [],
          }),
        ],
      },
    ),
    {},
    { name: "@fixture/visits", version: "0.1.0" },
  );
  if (!service) throw new Error("No service plugin");
  await service.register(shell);
  await service.finalizeRegistration?.();
  const [workspace] = workspaces;
  if (!workspace) throw new Error("No workspace registered");
  return workspace;
}

describe("why a workspace's data is read", () => {
  it("is the page, when a person opens it", async () => {
    const readings: string[] = [];
    const workspace = await registered(readings);

    await workspace.dataProvider(anchor, {});

    expect(readings).toEqual(["page"]);
  });

  it("is the navigation, when its badge is counted or its attention listed", async () => {
    const readings: string[] = [];
    const workspace = await registered(readings);

    await workspace.badgeProvider?.(anchor);
    await workspace.attentionProvider?.(anchor);

    expect(readings).toEqual(["navigation", "navigation"]);
  });
});
