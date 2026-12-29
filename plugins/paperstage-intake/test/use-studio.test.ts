import { afterEach, describe, expect, it } from "bun:test";
import {
  createPluginHarness,
  type PluginTestHarness,
  recordStudioWorkspaces,
} from "@brains/plugins/test";
import {
  instantiatePluginPackageDefinition,
  type Plugin,
  type StudioWorkspaceActor,
  type StudioWorkspaceRegistration,
} from "@brains/plugins";
import { USE_EVENTS_PATH } from "@brains/paperstage-format";
import { z } from "@brains/utils/zod";
import { PaperstageUse } from "../src/use";
import { paperstageUseWorkspace } from "../src/use-studio";
import { paperstageUsePackage } from "../src";

const harnesses: PluginTestHarness<Plugin>[] = [];
afterEach(async () => {
  for (const harness of harnesses.splice(0)) await harness.reset();
});

const owner = (): StudioWorkspaceActor => ({
  interfaceType: "studio",
  userId: "owner",
  actor: { kind: "user", userId: "owner" },
  userPermissionLevel: "admin",
  visibilityScope: "restricted",
  isAnchor: true,
});

const viewSchema = z.object({
  view: z.object({
    title: z.string(),
    blocks: z.array(
      z.object({
        type: z.string(),
        id: z.string().optional(),
        text: z.string().optional(),
        rows: z
          .array(
            z.object({
              id: z.string(),
              cells: z.record(z.string(), z.unknown()),
            }),
          )
          .optional(),
      }),
    ),
  }),
});

async function studio(): Promise<{
  workspace: StudioWorkspaceRegistration;
  use: PaperstageUse;
  counts(period?: string): Promise<unknown>;
  view(): Promise<z.output<typeof viewSchema>["view"]>;
}> {
  const harness = createPluginHarness<Plugin>({
    logContext: "paperstage-use-test",
  });
  harnesses.push(harness);
  const shell = harness.getMockShell();
  const { registered: workspaces } = recordStudioWorkspaces(shell, {
    host: () => "/studio/use",
  });
  const plugins = instantiatePluginPackageDefinition(
    paperstageUsePackage,
    {},
    { name: "@brains/paperstage-intake", version: "0.0.0-test" },
    { pluginId: "paperstage-use" },
  );
  for (const plugin of plugins) await harness.installPlugin(plugin);
  for (const plugin of plugins) await plugin.finalizeRegistration?.();
  const workspace = workspaces.find(
    (registered) => registered.id === "paperstage-use:paperstage-use",
  );
  if (!workspace) throw new Error("No Paperstage use workspace");
  return {
    workspace,
    counts: (period) =>
      harness.executeTool("paperstage-use_counts", period ? { period } : {}, {
        interfaceType: "mcp",
        actor: { kind: "user", userId: "owner" },
        userPermissionLevel: "admin",
      }),
    // The web process counts into the same state.
    use: new PaperstageUse({
      state: shell.getRuntimeState(),
      talkAt: async () => undefined,
    }),
    view: async () =>
      viewSchema.parse(
        await workspace.dataProvider(owner(), {}, new AbortController().signal),
      ).view,
  };
}

const event = (kind: string): Request =>
  new Request(`https://paperstage.test${USE_EVENTS_PATH}`, {
    method: "POST",
    headers: {
      origin: "https://paperstage.test",
      "content-type": "application/json",
    },
    body: JSON.stringify({ kind }),
  });

describe("Paperstage use in Studio", () => {
  it("is the owner's page under Publish", async () => {
    const { workspace } = await studio();
    expect(workspace).toMatchObject({
      label: "Paperstage",
      permission: "admin",
      section: "publish",
    });
  });

  it("shows each count as it stands, for all time, a week and a month", async () => {
    const { use, view } = await studio();
    await use.record(event("download"), { remoteAddress: "203.0.113.9" });
    await use.count("signin-code");
    const shown = await view();
    const table = shown.blocks.find((block) => block.id === "paperstage-use");
    const cells = (id: string): Record<string, unknown> | undefined =>
      table?.rows?.find((row) => row.id === id)?.cells;
    expect(cells("download")).toMatchObject({
      total: 1,
      week: 1,
      month: 1,
    });
    expect(cells("signin-code")).toMatchObject({ total: 1 });
    expect(cells("made")).toMatchObject({
      total: 0,
      counted: "From the start",
    });
  });

  it("shows creation, readership and confirmed results separately and switches periods", async () => {
    const { use, workspace } = await studio();
    for (const kind of [
      "editor-open",
      "first-change",
      "create-request",
      "step-changed",
      "link-copied",
    ])
      await use.record(event(kind), { remoteAddress: "203.0.113.9" });
    const show = async (period: string): Promise<string> =>
      JSON.stringify(
        await workspace.dataProvider(
          owner(),
          { period },
          new AbortController().signal,
        ),
      );
    const today = await show("unknown");
    expect(today).toContain('"value":"today"');
    expect(today).toContain('"title":"Changed the draft","count":1');
    expect(today).toContain('"title":"Moved to another step","count":1');
    expect(today).toContain('"label":"Links copied","value":"1"');
    expect(today).toContain('"label":"Links created","value":"0"');
    expect(await show("week")).toContain('"label":"Period","value":"week"');
    expect(await show("month")).toContain('"label":"Period","value":"month"');
    expect(await show("")).toContain('"label":"Period","allLabel":"All"');
  });

  it("says which counts began only now", async () => {
    const { use, view } = await studio();
    await use.start();
    const shown = await view();
    const notice = shown.blocks.find((block) => block.type === "notice");
    expect(notice?.text).toContain("Counting began");
    const table = shown.blocks.find((block) => block.id === "paperstage-use");
    expect(
      String(table?.rows?.find((row) => row.id === "video")?.cells["counted"]),
    ).toStartWith("Since ");
  });
});

describe("the page, drawn from its counts", () => {
  it("lists the most played talks, and says when none was played", () => {
    const view = (
      played: { id: string; title: string; plays: number }[],
    ): ReturnType<typeof paperstageUseWorkspace.view> =>
      paperstageUseWorkspace.view({
        data: { since: null, measures: [], played },
      });
    const empty = view([]).blocks.find(
      (block) => "id" in block && block.id === "paperstage-played",
    );
    expect(empty).toMatchObject({ type: "table", rows: [] });
    const some = view([{ id: "t1", title: "A talk", plays: 3 }]).blocks.find(
      (block) => "id" in block && block.id === "paperstage-played",
    );
    expect(some).toMatchObject({
      rows: [{ id: "t1", cells: { talk: "A talk", plays: 3 } }],
    });
    // Before anything was counted, the page says counting starts with the next visit.
    const notice = view([]).blocks.find((block) => block.type === "notice");
    expect(notice).toMatchObject({ type: "notice" });
  });
});

describe("Paperstage's use for the owner's agent", () => {
  it("reads the counts for the period asked, today by default", async () => {
    const { counts } = await studio();
    expect(await counts()).toMatchObject({
      success: true,
      data: { period: "today" },
    });
    expect(await counts("week")).toMatchObject({
      success: true,
      data: { period: "week" },
    });
  });
});
