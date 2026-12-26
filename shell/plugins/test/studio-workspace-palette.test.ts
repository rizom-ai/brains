import { describe, expect, it } from "bun:test";
import { z } from "@brains/utils/zod";
import { createMockShell } from "../src/test/mock-shell";
import {
  defineServicePlugin,
  defineStudioWorkspace,
  defineWorkspaceAction,
  instantiatePluginPackageDefinition,
  type StudioWorkspaceRegistration,
} from "../src";
import { recordStudioWorkspaces } from "../src/test/record-studio-workspaces";

// ⌘K runs an action a workspace offers there, from any page: one that
// needs nothing filled in and nothing confirmed.
const buildPreview = defineWorkspaceAction({
  name: "build-preview",
  label: "Build preview",
  permission: "trusted",
  palette: true,
  input: z.object({}),
  output: z.object({}),
});
// One that asks for something is offered too: ⌘K opens its page with its form.
const invite = defineWorkspaceAction({
  name: "invite",
  label: "Invite someone",
  permission: "trusted",
  palette: true,
  input: z.object({ name: z.string() }),
  output: z.object({}),
});
const buildProduction = defineWorkspaceAction({
  name: "build-production",
  label: "Build production",
  permission: "admin",
  input: z.object({}),
  output: z.object({}),
});

const site = defineStudioWorkspace({
  id: "site",
  label: "Site",
  keywords: ["  Website preview  "],
  description: "Not a search term",
  permission: "trusted",
  opens: { entityType: "page", queryKey: "page" },
  query: z.object({ page: z.string().optional() }),
  data: z.object({}),
  actions: [buildPreview, buildProduction, invite],
  view: () => ({ blocks: [] }),
});

async function registered(): Promise<StudioWorkspaceRegistration> {
  const shell = createMockShell();
  const { registered: workspaces } = recordStudioWorkspaces(shell, {
    host: () => "/studio/site",
  });
  const [service] = instantiatePluginPackageDefinition(
    defineServicePlugin(
      { id: "fixture-site", config: z.object({}) },
      {
        studioWorkspaces: (context) => [
          site.bind(context, {
            load: () => ({}),
            actions: [
              buildPreview.bind(context, () => ({})),
              buildProduction.bind(context, () => ({})),
              invite.bind(context, () => ({})),
            ],
          }),
        ],
      },
    ),
    {},
    { name: "@fixture/site", version: "0.1.0" },
  );
  if (!service) throw new Error("No service plugin");
  await service.register(shell);
  await service.finalizeRegistration?.();
  const [workspace] = workspaces;
  if (!workspace) throw new Error("No workspace registered");
  return workspace;
}

it("says of the page of a kind of entry that it shows that kind, so it follows its changes", async () => {
  expect((await registered()).entityTypes).toEqual(["page"]);
});

describe("palette actions", () => {
  it("registers the actions a workspace offers to ⌘K, and only those", async () => {
    const workspace = await registered();
    expect(workspace.keywords).toEqual(["Website preview"]);
    expect(workspace.paletteActions).toEqual([
      { name: "build-preview", label: "Build preview", permission: "trusted" },
      {
        name: "invite",
        label: "Invite someone",
        permission: "trusted",
        opens: true,
      },
    ]);
  });

  it("rejects empty and oversized workspace search terms at definition time", () => {
    for (const keywords of [
      ["  "],
      ["x".repeat(81)],
      Array<string>(13).fill("term"),
    ]) {
      expect(() => defineStudioWorkspace({ ...site, keywords })).toThrow();
    }
  });

  it("refuses to offer an action that sends the browser away", () => {
    expect(() =>
      defineWorkspaceAction({
        name: "connect",
        label: "Connect",
        palette: true,
        launch: { origins: ["https://example.test"] },
        input: z.object({}),
      }),
    ).toThrow(/launches nothing/);
  });
});
