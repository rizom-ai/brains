import { describe, expect, it } from "bun:test";
import { createSilentLogger } from "@brains/test-utils";
import { z } from "@brains/utils/zod";
import { createPluginHarness } from "../src/test/harness";
import {
  defineRead,
  defineServicePlugin,
  instantiatePluginPackageDefinition,
  type OperatorCaller,
  type PluginCapabilities,
  type ToolContext,
} from "../src";

const caller: ToolContext = {
  interfaceType: "agent",
  actor: { kind: "user", userId: "usr_tide" },
  userPermissionLevel: "admin",
  isAnchor: true,
};

const tides = defineRead({
  name: "list",
  description: "List the tides that need the operator, with their ids.",
  permission: "admin",
  input: z.object({ limit: z.number().int().min(1).max(10).default(3) }),
  output: z.object({
    tides: z.array(z.object({ id: z.string() })),
    readBy: z.string(),
  }),
});

type TidesOutput = z.input<typeof tides.output>;

async function install(
  load: (context: {
    readonly input: z.output<typeof tides.input>;
    readonly caller: OperatorCaller | null;
  }) => TidesOutput,
): Promise<PluginCapabilities> {
  const definition = defineServicePlugin(
    { id: "tides", config: z.object({}) },
    { operations: (context) => [tides.bind(context, load)] },
  );
  const [plugin] = instantiatePluginPackageDefinition(
    definition,
    {},
    { name: "@fixture/tides", version: "0.1.0" },
  );
  if (!plugin) throw new Error("No service plugin");
  return createPluginHarness({ logger: createSilentLogger() }).installPlugin(
    plugin,
  );
}

function toolOf(
  capabilities: PluginCapabilities,
  name: string,
): PluginCapabilities["tools"][number] {
  const tool = capabilities.tools.find((entry) => entry.name === name);
  if (!tool) throw new Error(`No tool ${name}`);
  return tool;
}

describe("a package's read", () => {
  it("is the agent's tool <package id>_<name>, at the read's permission", async () => {
    const capabilities = await install(() => ({ tides: [], readBy: "" }));

    const tool = toolOf(capabilities, "tides_list");

    expect(tool.description).toBe(tides.description);
    expect(tool.visibility).toBe("admin");
    expect(tool.sideEffects).toBe("none");
    expect(Object.keys(tool.inputSchema)).toEqual(["limit"]);
  });

  it("loads with its parsed input, as the caller", async () => {
    const capabilities = await install(({ input, caller: operator }) => ({
      tides: Array.from({ length: input.limit }, (_, index) => ({
        id: `tide-${index + 1}`,
      })),
      readBy: `${operator?.actor.id} at ${operator?.permission}`,
    }));

    const response = await toolOf(capabilities, "tides_list").handler(
      { limit: 2 },
      caller,
    );

    expect(response).toEqual({
      success: true,
      data: {
        tides: [{ id: "tide-1" }, { id: "tide-2" }],
        readBy: "usr_tide at admin",
      },
    });
  });

  it("refuses input outside its schema, saying what to fix", async () => {
    let loaded = false;
    const capabilities = await install(() => {
      loaded = true;
      return { tides: [], readBy: "" };
    });

    const response = await toolOf(capabilities, "tides_list").handler(
      { limit: 50 },
      caller,
    );

    expect(response).toMatchObject({ success: false });
    expect(JSON.stringify(response)).toContain("limit");
    expect(loaded).toBe(false);
  });

  it("does not answer with data outside its output schema", async () => {
    const capabilities = await install(() =>
      JSON.parse('{"tides":[{"id":7}],"readBy":"x"}'),
    );

    const response = await toolOf(capabilities, "tides_list").handler(
      {},
      caller,
    );

    expect(response).toMatchObject({ success: false });
  });
});
