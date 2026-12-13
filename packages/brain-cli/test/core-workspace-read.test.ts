import { afterEach, describe, expect, it } from "bun:test";
import { mkdir, mkdtemp, rm } from "node:fs/promises";
import { join } from "node:path";
import type { App } from "@brains/app";
import type { Shell } from "@brains/core";
import type { ToolContext } from "@brains/mcp-service";
import { z } from "@brains/utils/zod";
import { createFullPresetApp } from "./helpers/full-preset-app";

/**
 * A core-only brain has no Studio, yet its Inbox is a workspace the agent
 * reads: the shell keeps the workspace registry and serves workspace_read
 * in every brain.
 */

const apps: App[] = [];
const directories: string[] = [];
afterEach(async () => {
  for (const app of apps.splice(0).reverse()) await app.stop();
  for (const directory of directories.splice(0))
    await rm(directory, { recursive: true, force: true });
});

const coreOnlyYaml = `brain: brain
bundleContract: capability-bundles-v1
anchor: person
kind: professional
bundles: [core]
plugins:
  directory-sync:
    autoSync: false
    initialSync: false
    seedContent: false
`;

async function bootCoreBrain(): Promise<Shell> {
  const cache = join(import.meta.dir, "..", ".cache");
  await mkdir(cache, { recursive: true });
  const directory = await mkdtemp(join(cache, "core-workspace-read-"));
  directories.push(directory);
  const app = createFullPresetApp(directory, coreOnlyYaml);
  apps.push(app);
  await app.migrate();
  await app.initialize(
    { mode: "startup-check" },
    { migrationsCompleted: true },
  );
  return app.getShell();
}

const operator: ToolContext = {
  interfaceType: "mcp",
  actor: { kind: "user", userId: "operator" },
  userPermissionLevel: "admin",
};

async function callTool(
  shell: Shell,
  name: string,
  input: Record<string, unknown>,
): Promise<unknown> {
  const registered = shell
    .getMCPService()
    .listTools()
    .find(({ tool }) => tool.name === name);
  if (!registered) throw new Error(`No tool ${name}`);
  return registered.tool.handler(input, operator);
}

const listed = z.object({
  success: z.literal(true),
  data: z.object({
    workspaces: z.array(z.looseObject({ id: z.string() })),
  }),
});

describe("a core-only brain", () => {
  it("reads its Inbox workspace through workspace_read, without Studio", async () => {
    const shell = await bootCoreBrain();
    expect(shell.hasPlugin("studio")).toBe(false);
    expect(shell.hasPlugin("unified-inbox")).toBe(true);
    const tools = shell
      .getMCPService()
      .listTools()
      .map(({ tool }) => tool.name);
    expect(tools).toContain("workspace_read");
    expect(tools).toContain("workspace_run");
    expect(tools).not.toContain("inbox_list");

    const { data } = listed.parse(await callTool(shell, "workspace_read", {}));
    expect(data.workspaces.map(({ id }) => id)).toContain(
      "unified-inbox:inbox",
    );

    expect(
      await callTool(shell, "workspace_read", {
        workspace: "unified-inbox:inbox",
      }),
    ).toMatchObject({
      success: true,
      data: { workspace: { id: "unified-inbox:inbox" } },
    });
  }, 120_000);
});
