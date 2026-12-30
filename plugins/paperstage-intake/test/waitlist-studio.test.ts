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
import { createSilentLogger } from "@brains/test-utils";
import { z } from "@brains/utils/zod";
import { PaidWaitlist, WAITLIST_PATH } from "../src/waitlist";
import { paperstageWaitlistPackage } from "../src";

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
    description: z.string(),
    blocks: z.array(
      z.object({
        type: z.string(),
        items: z
          .array(
            z.object({
              label: z.string(),
              value: z.string(),
              caption: z.string().optional(),
            }),
          )
          .optional(),
        text: z.string().optional(),
      }),
    ),
  }),
});

async function studio(
  joined: { email: string; newsletter: boolean }[],
): Promise<{
  workspace: StudioWorkspaceRegistration;
  counts(): Promise<unknown>;
  view(): Promise<z.output<typeof viewSchema>["view"]>;
}> {
  const harness = createPluginHarness<Plugin>({
    logContext: "paperstage-waitlist-test",
  });
  harnesses.push(harness);
  const shell = harness.getMockShell();
  const { registered: workspaces } = recordStudioWorkspaces(shell, {
    host: () => "/studio/waitlist",
  });
  const plugins = instantiatePluginPackageDefinition(
    paperstageWaitlistPackage,
    {},
    { name: "@brains/paperstage-intake", version: "0.0.0-test" },
    { pluginId: "paperstage-waitlist" },
  );
  for (const plugin of plugins) await harness.installPlugin(plugin);
  for (const plugin of plugins) await plugin.finalizeRegistration?.();
  // Visitors joined on the Pricing page, in the web process.
  for (const [i, { email, newsletter }] of joined.entries()) {
    const waitlist = new PaidWaitlist({
      state: shell.getRuntimeState(),
      logger: createSilentLogger(),
      changeList: async (): Promise<"done" | "unavailable"> =>
        newsletter ? "done" : "unavailable",
    });
    await waitlist.join(
      new Request(`https://paperstage.test${WAITLIST_PATH}`, {
        method: "POST",
        headers: {
          origin: "https://paperstage.test",
          "content-type": "application/json",
        },
        body: JSON.stringify({ email }),
      }),
      { remoteAddress: `198.51.${i}.7` },
    );
    await waitlist.settled();
  }
  const workspace = workspaces.find(
    (registered) => registered.id === "paperstage-waitlist:paid-waitlist",
  );
  if (!workspace) throw new Error("No Paid waitlist workspace");
  return {
    workspace,
    counts: () =>
      harness.executeTool(
        "paperstage-waitlist_counts",
        {},
        {
          interfaceType: "mcp",
          actor: { kind: "user", userId: "owner" },
          userPermissionLevel: "admin",
        },
      ),
    view: async () =>
      viewSchema.parse(
        await workspace.dataProvider(owner(), {}, new AbortController().signal),
      ).view,
  };
}

describe("the paid waitlist in Studio", () => {
  it("is the owner's page", async () => {
    const { workspace } = await studio([]);
    expect(workspace).toMatchObject({
      label: "Paid waitlist",
      permission: "admin",
    });
  });

  it("counts who waits for the paid plan, and how many the newsletter has yet", async () => {
    const { view } = await studio([
      { email: "one@example.com", newsletter: true },
      { email: "two@example.com", newsletter: true },
      { email: "three@example.com", newsletter: false },
    ]);
    const shown = await view();
    expect(shown.title).toBe("Paid waitlist");
    const stats = shown.blocks.find((block) => block.type === "stats");
    expect(stats?.items?.map(({ label, value }) => [label, value])).toEqual([
      ["Waiting", "3"],
      ["On the newsletter", "2"],
      ["Asked to confirm", "0"],
      ["Not added yet", "1"],
    ]);
    // Counts only: no address is shown.
    expect(JSON.stringify(shown)).not.toContain("@example.com");
  });

  it("says nobody waits yet", async () => {
    const shown = await (await studio([])).view();
    expect(
      shown.blocks.find((block) => block.type === "stats")?.items?.[0],
    ).toMatchObject({ label: "Waiting", value: "0" });
  });
});

describe("the paid waitlist for the owner's agent", () => {
  it("counts the same as Studio, without an address", async () => {
    const { counts } = await studio([
      { email: "one@example.com", newsletter: true },
      { email: "two@example.com", newsletter: false },
    ]);
    const read = await counts();
    expect(read).toMatchObject({
      success: true,
      data: { waiting: 2, onNewsletter: 1, confirming: 0, pending: 1 },
    });
    expect(JSON.stringify(read)).not.toContain("@example.com");
  });
});
