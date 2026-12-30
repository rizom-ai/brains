import { beforeEach, describe, expect, it, mock } from "bun:test";
import { Client } from "@modelcontextprotocol/client";
import { InMemoryTransport } from "@modelcontextprotocol/server";
import { MCPService } from "@brains/mcp-service";
import { createSilentLogger } from "@brains/test-utils";
import { z } from "@brains/utils/zod";
import {
  createPluginHarness,
  type PluginTestHarness,
} from "../src/test/harness";
import {
  analytics,
  createAgentCapabilityTools,
  defineRead,
  defineServicePlugin,
  instantiatePluginPackageDefinition,
  type OperatorCaller,
  type Plugin,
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

interface Installed {
  readonly capabilities: PluginCapabilities;
  readonly plugin: Plugin;
  readonly harness: PluginTestHarness;
}

async function installWith(
  definition: Parameters<typeof instantiatePluginPackageDefinition>[0],
): Promise<Installed> {
  const [plugin] = instantiatePluginPackageDefinition(
    definition,
    {},
    { name: "@fixture/tides", version: "0.1.0" },
  );
  if (!plugin) throw new Error("No service plugin");
  const harness = createPluginHarness({ logger: createSilentLogger() });
  const capabilities = await harness.installPlugin(plugin);
  return { capabilities, plugin, harness };
}

async function install(
  load: (context: {
    readonly input: z.output<typeof tides.input>;
    readonly caller: OperatorCaller | null;
    readonly signal: AbortSignal;
  }) => TidesOutput | Promise<TidesOutput>,
): Promise<PluginCapabilities> {
  const installed = await installWith(
    defineServicePlugin(
      { id: "tides", config: z.object({}) },
      { operations: (context) => [tides.bind(context, load)] },
    ),
  );
  return installed.capabilities;
}

/** A promise the test settles, standing in for slow work a loader awaits. */
function deferred<T>(): {
  readonly promise: Promise<T>;
  readonly resolve: (value: T) => void;
} {
  let resolve: (value: T) => void = () => undefined;
  const promise = new Promise<T>((settle) => {
    resolve = settle;
  });
  return { promise, resolve };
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
    expect(tool.changesByItself).toBe(true);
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

  it("refuses a caller below its permission when called, and does not load", async () => {
    const load = mock(() => ({ tides: [], readBy: "" }));
    const capabilities = await install(load);

    const response = await toolOf(capabilities, "tides_list").handler(
      {},
      { ...caller, userPermissionLevel: "trusted" },
    );

    expect(response).toMatchObject({
      success: false,
      code: "permission_denied",
    });
    expect(load).not.toHaveBeenCalled();
  });
});

describe("a cancelled read", () => {
  const answer: TidesOutput = { tides: [{ id: "tide-1" }], readBy: "x" };

  it("returns no data when its request is aborted, though its loader ignores the signal", async () => {
    const work = deferred<TidesOutput>();
    const started = deferred<void>();
    const capabilities = await install(() => {
      started.resolve();
      return work.promise;
    });
    const request = new AbortController();

    const response = toolOf(capabilities, "tides_list").handler(
      {},
      { ...caller, signal: request.signal },
    );
    await started.promise;
    request.abort();
    work.resolve(answer);

    expect(await response).toMatchObject({
      success: false,
      code: "cancelled",
    });
  });

  it("hands its loader the request's signal, so the loader can stop", async () => {
    const capabilities = await install(
      ({ signal }) =>
        new Promise<TidesOutput>((_resolve, reject) => {
          signal.addEventListener("abort", () => reject(signal.reason));
        }),
    );
    const request = new AbortController();

    const response = toolOf(capabilities, "tides_list").handler(
      {},
      { ...caller, signal: request.signal },
    );
    request.abort();

    expect(await response).toMatchObject({
      success: false,
      code: "cancelled",
    });
  });

  it("returns no data when its plugin shuts down mid-read, and aborts its loader's signal", async () => {
    const work = deferred<TidesOutput>();
    const started = deferred<AbortSignal>();
    const { capabilities, plugin } = await installWith(
      defineServicePlugin(
        { id: "tides", config: z.object({}) },
        {
          operations: (context) => [
            tides.bind(context, ({ signal }) => {
              started.resolve(signal);
              return work.promise;
            }),
          ],
        },
      ),
    );

    const response = toolOf(capabilities, "tides_list").handler({}, caller);
    const signal = await started.promise;
    await plugin.shutdown?.();
    work.resolve(answer);

    expect(signal.aborted).toBe(true);
    expect(await response).toMatchObject({
      success: false,
      code: "cancelled",
    });
  });

  it("does not start once its request is already aborted", async () => {
    const load = mock(() => answer);
    const capabilities = await install(load);

    const response = await toolOf(capabilities, "tides_list").handler(
      {},
      { ...caller, signal: AbortSignal.abort() },
    );

    expect(response).toMatchObject({ success: false, code: "cancelled" });
    expect(load).not.toHaveBeenCalled();
  });
});

describe("a read's transforms", () => {
  const countIn = mock((n: number) => n + 1);
  const countOut = mock((n: number) => n * 10);
  const read = defineRead({
    name: "count",
    description: "Count the tides from a starting number.",
    permission: "admin",
    input: z.object({ from: z.number().transform(countIn) }),
    output: z.object({ counted: z.number().transform(countOut) }),
  });

  beforeEach(() => {
    countIn.mockClear();
    countOut.mockClear();
  });

  it("run once each when the read is called directly", async () => {
    const loaded = mock((from: number) => from);
    const { capabilities } = await installWith(
      defineServicePlugin(
        { id: "tides", config: z.object({}) },
        {
          operations: (context) => [
            read.bind(context, ({ input: parsed }) => ({
              counted: loaded(parsed.from),
            })),
          ],
        },
      ),
    );

    const response = await toolOf(capabilities, "tides_count").handler(
      { from: 1 },
      caller,
    );

    expect(response).toEqual({ success: true, data: { counted: 20 } });
    expect(loaded).toHaveBeenCalledWith(2);
    expect(countIn).toHaveBeenCalledTimes(1);
    expect(countOut).toHaveBeenCalledTimes(1);
  });

  it("run once through a report, independently of the direct tool and as the original caller", async () => {
    const { capabilities, harness, plugin } = await installWith(
      defineServicePlugin(
        { id: "tides", config: z.object({}) },
        {
          operations: (context) => [
            analytics.report(
              "tide-count",
              read.bind(context, ({ input, caller: operator }) => {
                expect(operator?.actor.id).toBe("usr_tide");
                return { counted: input.from };
              }),
            ),
          ],
        },
      ),
    );
    const routes = harness.getMockShell().getAgentCapabilityRegistry();
    expect(routes.describe("trusted")).toEqual([]);
    expect(routes.describe("admin")).toEqual([
      {
        tool: "system_analytics",
        member: "tide-count",
        kind: "read",
        pluginId: "tides",
        operation: "count",
        permission: "admin",
      },
    ]);
    // The existing analytics catalogue owns the projection, not a second tool.
    expect(createAgentCapabilityTools(routes)).toEqual([]);
    const registry = harness.getMockShell().getAnalyticsRegistry();
    const direct = toolOf(capabilities, "tides_count");
    expect(direct.agentTool).toBe(false);
    expect(registry.getDefinitions("admin")).toEqual([]);
    const request = {
      type: "tide-count",
      params: { from: 1 },
      permission: "admin",
      agentCaller: caller,
      entityService: harness.getEntityService(),
    } as const;
    const denied = await registry
      .run({
        ...request,
        agentCaller: { ...caller, userPermissionLevel: "trusted" },
      })
      .catch((error: unknown) => error);
    expect(denied).toMatchObject({ code: "permission_denied" });
    expect(countIn).not.toHaveBeenCalled();
    expect(await registry.run(request)).toEqual({ counted: 20 });
    expect(countIn).toHaveBeenCalledTimes(1);
    expect(countOut).toHaveBeenCalledTimes(1);
    await plugin.shutdown?.();
    // The harness retains the registration. Even a stale call must stop.
    const stale = await registry.run(request).catch((error: unknown) => error);
    expect(stale).toMatchObject({ code: "cancelled" });
    expect(countIn).toHaveBeenCalledTimes(1);
  });

  it("run once each when the read is called over the MCP protocol", async () => {
    const loaded = mock((from: number) => from);
    const { capabilities, plugin, harness } = await installWith(
      defineServicePlugin(
        { id: "tides", config: z.object({}) },
        {
          operations: (context) => [
            read.bind(context, ({ input: parsed }) => ({
              counted: loaded(parsed.from),
            })),
          ],
        },
      ),
    );
    const mcp = MCPService.createFresh(
      harness.getMockShell().getMessageBus(),
      createSilentLogger(),
    );
    mcp.setProtocolMode("debug");
    mcp.registerTool(plugin.id, toolOf(capabilities, "tides_count"));
    const server = mcp.createMcpServer("admin");
    const client = new Client({ name: "read-test", version: "1.0.0" });
    const [local, remote] = InMemoryTransport.createLinkedPair();
    await server.connect(remote);
    await client.connect(local);
    try {
      const answer = await client.callTool({
        name: "tides_count",
        arguments: { from: 1 },
      });

      expect(answer.structuredContent).toEqual({
        success: true,
        data: { counted: 20 },
      });
      expect(loaded).toHaveBeenCalledWith(2);
      expect(countIn).toHaveBeenCalledTimes(1);
      expect(countOut).toHaveBeenCalledTimes(1);
    } finally {
      await client.close();
      await server.close();
    }
  });
});
