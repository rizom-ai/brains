import { describe, expect, it } from "bun:test";
import { MCPService } from "@brains/mcp-service";
import { createSilentLogger } from "@brains/test-utils";
import { z } from "@brains/utils/zod";
import {
  analytics,
  capacityDetail,
  connections,
  createAgentCapabilityTools,
  defineAction,
  defineAgentCapability,
  defineRead,
  defineServicePlugin,
  instantiatePluginPackageDefinition,
  transition,
  type Plugin,
  type ToolContext,
} from "../src";
import {
  createPluginScopedShell,
  PluginResourceScope,
} from "../src/manager/plugin-resource-scope";
import { createMockShell } from "../src/test/mock-shell";

const admin: ToolContext = {
  interfaceType: "agent",
  actor: { kind: "user", userId: "owner" },
  userPermissionLevel: "admin",
  isAnchor: true,
};
const trusted: ToolContext = { ...admin, userPermissionLevel: "trusted" };
const family = {
  name: "counts",
  kind: "read",
  description: "Count the collection.",
  input: z.object({ limit: z.number().positive().default(3) }),
  output: z.object({ count: z.number(), reader: z.string() }),
} as const;
const counts = defineAgentCapability(family);
const archive = defineAgentCapability({
  name: "archive",
  kind: "action",
  description: "Archive entries.",
  input: z.object({ id: z.string().min(1) }),
  output: z.object({ archived: z.string() }),
});

function provider(
  id: string,
  member: string,
  permission: "trusted" | "admin",
  capability = counts,
): Plugin {
  const read = defineRead({
    name: "count",
    description: `Count ${id} records.`,
    permission,
    input: capability.input,
    output: capability.output,
  });
  const move = defineAction({
    name: "file",
    description: `Archive ${id} records.`,
    permission,
    input: archive.input,
    output: archive.output,
    confirmation: { kind: "static", message: "Archive?" },
  });
  const service = defineServicePlugin(
    { id, config: z.object({}) },
    {
      operations: (context) => [
        capability.bind(
          member,
          read.bind(context, ({ input, caller }) => ({
            count: input.limit,
            reader: caller?.actor.id ?? "",
          })),
        ),
        archive.bind(
          id,
          move.bind(context, ({ input }) => ({ archived: input.id })),
        ),
      ],
    },
  );
  const [plugin] = instantiatePluginPackageDefinition(
    service,
    {},
    { name: `@fixture/${id}`, version: "0.1.0" },
  );
  if (!plugin) throw new Error("Missing fixture plugin");
  return plugin;
}

async function composition(): Promise<{
  mcp: MCPService;
  shell: ReturnType<typeof createMockShell>;
}> {
  const shell = createMockShell();
  const mcp = MCPService.createFresh(
    shell.getMessageBus(),
    createSilentLogger(),
  );
  for (const plugin of [
    provider("books", "books", "trusted"),
    provider("reviews", "private", "admin"),
  ]) {
    const { tools } = await plugin.register(shell);
    for (const tool of tools) mcp.registerTool(plugin.id, tool);
  }
  for (const tool of createAgentCapabilityTools(
    shell.getAgentCapabilityRegistry(),
  ))
    mcp.registerTool("system", tool);
  return { mcp, shell };
}

describe("agent capability contracts", () => {
  it("registers before projection, filters both catalogues, and retains direct names", async () => {
    const { mcp, shell } = await composition();
    expect(
      shell
        .getAgentCapabilityRegistry()
        .describe("trusted")
        .map(({ pluginId }) => pluginId),
    ).toEqual(["books", "books"]);
    expect(mcp.listAgentToolsForPermissionLevel("public")).toHaveLength(0);
    const agent = mcp
      .listAgentToolsForPermissionLevel("trusted")
      .map(({ tool }) => tool);
    expect(agent.map(({ name }) => name).sort()).toEqual([
      "capability_archive",
      "capability_counts",
    ]);
    for (const tool of agent) {
      expect(tool.description).not.toContain("reviews");
      expect(
        JSON.stringify(z.toJSONSchema(z.object(tool.inputSchema))),
      ).not.toMatch(/private|reviews/);
    }
    expect(mcp.listProtocolToolsForPermissionLevel("trusted", "debug")).toEqual(
      [],
    );
    expect(
      mcp
        .listProtocolToolsForPermissionLevel("admin", "debug")
        .map(({ tool }) => tool.name)
        .sort(),
    ).toEqual(["books_act", "books_count", "reviews_act", "reviews_count"]);
    const read = agent.find(({ name }) => name === "capability_counts");
    if (!read) throw new Error("Missing read");
    expect(
      agent
        .filter(({ changesByItself }) => changesByItself)
        .map(({ name }) => name),
    ).toEqual(["capability_counts"]);
    const input = { member: "books", params: {} };
    expect(await read.handler(input, trusted)).toMatchObject({
      success: true,
      data: { count: 3, reader: "owner" },
    });
    expect(
      await read.handler({ member: "private", params: {} }, trusted),
    ).toMatchObject({ code: "permission_denied" });
    expect(
      await read.handler({ member: "books", params: { limit: 0 } }, trusted),
    ).toMatchObject({ code: "invalid_input" });
    expect(
      await read.handler(input, { ...trusted, signal: AbortSignal.abort() }),
    ).toMatchObject({ code: "cancelled" });
  });

  it("checks the original action, item batch, actor and token even when the member is an alias", async () => {
    const { mcp } = await composition();
    const tool = mcp
      .listAgentToolsForPermissionLevel("admin")
      .find(({ tool }) => tool.name === "capability_archive")?.tool;
    if (!tool) throw new Error("Missing archive action");
    const request = {
      action: "reviews",
      items: [{ id: "one" }],
      confirmed: true,
    };
    expect(await tool.handler(request, trusted)).toMatchObject({
      code: "permission_denied",
    });
    expect(
      await tool.handler({ ...request, items: [{ id: "one" }, {}] }, admin),
    ).toMatchObject({ code: "invalid_input" });
    const proposal = await tool.handler(request, admin);
    if (!("needsConfirmation" in proposal))
      throw new Error("Expected a proposal");
    expect(proposal).toMatchObject({
      toolName: "capability_archive",
      args: request,
    });
    expect(
      await tool.handler(
        {
          ...z.record(z.string(), z.unknown()).parse(proposal.args),
          action: "books",
        },
        admin,
      ),
    ).toMatchObject({ code: "conflict" });
    expect(
      await tool.handler(proposal.args, {
        ...admin,
        actor: { kind: "user", userId: "someone" },
      }),
    ).toMatchObject({ code: "conflict" });
    const second = await tool.handler(request, admin);
    if (!("needsConfirmation" in second))
      throw new Error("Expected another proposal");
    expect(await tool.handler(second.args, admin)).toMatchObject({
      success: true,
      data: { done: 1, failed: 0 },
    });
    expect(await tool.handler(second.args, admin)).toMatchObject({
      code: "conflict",
    });
  });

  it("diagnoses duplicate members and competing contracts and rolls back a partial registration", async () => {
    const shell = createMockShell();
    const registry = shell.getAgentCapabilityRegistry();
    const scope = new PluginResourceScope();
    await provider("books", "list", "trusted").register(
      createPluginScopedShell(shell, scope),
    );
    for (const [member, capability, message] of [
      [
        "list",
        counts,
        /Duplicate capability_counts\.list in books\.count and reviews\.count; choose a unique member/,
      ],
      [
        "other",
        defineAgentCapability(family),
        /Conflicting contracts for capability_counts: books\.count and reviews\.count must import the same/,
      ],
    ] as const) {
      const failed = new PluginResourceScope();
      const failure = await provider("reviews", member, "admin", capability)
        .register(createPluginScopedShell(shell, failed))
        .catch((error: unknown) => error);
      expect(failure).toBeInstanceOf(Error);
      expect(String(failure)).toContain(
        'Service "reviews" package "@fixture/reviews"',
      );
      expect(String(failure)).toMatch(message);
      await failed.close();
      expect(registry.describe("admin")).toHaveLength(2);
    }
    await scope.close();
    expect(registry.describe("admin")).toEqual([]);
    await provider("worker", "list", "admin").register(shell, {
      executionOnly: true,
    });
    expect(registry.describe("admin")).toEqual([]);
  });

  it("rejects ambiguous bindings, mismatched schemas and invalid built-in contributions", () => {
    const context = { config: {}, state: {}, accountSettings: undefined };
    const definition = {
      name: "status",
      description: "Count records.",
      permission: "trusted",
      input: counts.input,
      output: counts.output,
    } as const;
    const load = (): { count: number; reader: string } => ({
      count: 1,
      reader: "x",
    });
    const read = defineRead(definition);
    expect(() =>
      counts.bind(
        "list",
        defineRead({ ...definition, input: counts.input.clone() }).bind(
          context,
          load,
        ),
      ),
    ).toThrow(/capability_counts\.list.*status.*input schemas.*family\.input/);
    expect(() =>
      counts.bind(
        "list",
        defineRead({ ...definition, output: counts.output.clone() }).bind(
          context,
          load,
        ),
      ),
    ).toThrow(/status.*output schemas.*family\.output/);
    expect(() =>
      counts.bind(
        "list",
        analytics.report("review-count", read.bind(context, load)),
      ),
    ).toThrow(
      /already has an agent route system_analytics\.review-count.*capability_counts\.list/,
    );
    expect(() =>
      analytics.report(
        "review-count",
        counts.bind("list", read.bind(context, load)),
      ),
    ).toThrow(/already has an agent route/);
    expect(() =>
      analytics.report("bad name", read.bind(context, load)),
    ).toThrow(/system_analytics.*status.*bad name.*kebab-case/);
    expect(() =>
      defineAgentCapability({ ...family, name: "Bad_Family" }),
    ).toThrow(/capability name.*Bad_Family.*50 characters/);
    const loose = defineRead({ ...definition, input: z.looseObject({}) }).bind(
      context,
      load,
    );
    expect(() => capacityDetail("books", loose)).toThrow(
      /system_capacity\.books.*status.*z\.object/,
    );
    expect(() =>
      counts.bind("list", counts.bind("other", read.bind(context, load))),
    ).toThrow(/already has an agent route/);
    const action = defineAction({
      ...definition,
      input: z.object({}),
      output: z.object({ disconnected: z.boolean() }),
    }).bind(context, () => ({ disconnected: true }));
    expect(() => transition(action)).toThrow(/lifecycle/);
    expect(() => transition("move", action)).toThrow(
      /Transition move requires a lifecycle/,
    );
    expect(() => connections.disconnect("test", action)).toThrow(
      /confirmation/,
    );
    const detail = defineRead({ ...definition, input: z.object({}) }).bind(
      context,
      load,
    );
    expect(() => capacityDetail("test", detail)).toThrow(/admin/);
  });
});
