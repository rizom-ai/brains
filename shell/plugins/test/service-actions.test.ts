import { afterEach, describe, expect, it, mock, setSystemTime } from "bun:test";
import { Client } from "@modelcontextprotocol/client";
import { InMemoryTransport } from "@modelcontextprotocol/server";
import { MCPService, PRIVATE_ELSEWHERE_ERROR } from "@brains/mcp-service";
import { createSilentLogger } from "@brains/test-utils";
import { z } from "@brains/utils/zod";
import { createPluginHarness } from "../src/test/harness";
import {
  defineAction,
  defineServicePlugin,
  instantiatePluginPackageDefinition,
  type Plugin,
  type PluginCapabilities,
  type ToolContext,
  type ToolResponse,
} from "../src";

const admin: ToolContext = {
  interfaceType: "agent",
  actor: { kind: "user", userId: "usr_admin" },
  userPermissionLevel: "admin",
  isAnchor: true,
};
const trusted: ToolContext = {
  interfaceType: "agent",
  actor: { kind: "user", userId: "usr_trusted" },
  userPermissionLevel: "trusted",
};

const tideInput = z.object({ id: z.string().min(1) });

const close = defineAction({
  name: "close",
  description: "Close a tide the operator has dealt with.",
  permission: "trusted",
  confirmation: { kind: "prepared" },
  input: tideInput,
  output: z.object({ closed: z.string() }),
});

const purge = defineAction({
  name: "purge",
  description: "Remove a tide for good.",
  permission: "admin",
  confirmation: { kind: "static", message: "Purged tides cannot return." },
  destructive: true,
  input: tideInput,
  output: z.object({ purged: z.string() }),
});

interface Tides {
  /** Each open tide by id, with the title its confirmation shows. */
  readonly open: Map<string, string>;
  readonly ran: string[];
  readonly confirmed: boolean[];
  onPrepare?: (signal: AbortSignal) => void | Promise<void>;
  onExecute?: (signal: AbortSignal) => void;
}

async function install(): Promise<{
  readonly tides: Tides;
  readonly plugin: Plugin;
  readonly capabilities: PluginCapabilities;
}> {
  const tides: Tides = {
    open: new Map([
      ["t1", "Spring tide"],
      ["t2", "Neap tide"],
      ["t3", "King tide"],
    ]),
    ran: [],
    confirmed: [],
  };
  const definition = defineServicePlugin(
    { id: "tides", config: z.object({}) },
    {
      operations: (context) => [
        close.bind(
          context,
          ({ input, caller, confirmed, signal }) => {
            tides.onExecute?.(signal);
            if (input.id === "t3") throw new Error("The king tide holds");
            if (!tides.open.delete(input.id)) throw new Error("Not open");
            tides.ran.push(`close ${input.id} as ${caller?.actor.id}`);
            tides.confirmed.push(confirmed);
            return { closed: input.id };
          },
          async ({ input, signal }) => {
            await tides.onPrepare?.(signal);
            const title = tides.open.get(input.id);
            if (!title) throw new Error(`No open tide ${input.id}`);
            return { summary: `Close "${title}"?`, revision: title };
          },
        ),
        purge.bind(context, ({ input }) => {
          tides.ran.push(`purge ${input.id}`);
          return { purged: input.id };
        }),
      ],
    },
  );
  const [plugin] = instantiatePluginPackageDefinition(
    definition,
    {},
    { name: "@fixture/tides", version: "0.1.0" },
  );
  if (!plugin) throw new Error("No service plugin");
  const harness = createPluginHarness({ logger: createSilentLogger() });
  const capabilities = await harness.installPlugin(plugin);
  return { tides, plugin, capabilities };
}

function actTool(
  capabilities: PluginCapabilities,
): PluginCapabilities["tools"][number] {
  const tool = capabilities.tools.find((entry) => entry.name === "tides_act");
  if (!tool) throw new Error("No tides_act");
  return tool;
}

/** The args the interface replays once the caller confirms. */
function replayOf(response: ToolResponse): Record<string, unknown> {
  if (!("needsConfirmation" in response)) {
    throw new Error(`Expected a confirmation, got ${JSON.stringify(response)}`);
  }
  return z.record(z.string(), z.unknown()).parse(response.args);
}

function actionsOffered(
  capabilities: PluginCapabilities,
  level: "public" | "trusted" | "admin",
): unknown {
  const schema = actTool(capabilities).inputSchemaFor?.(level);
  const action = schema?.["action"];
  return action instanceof z.ZodEnum ? action.options : schema;
}

afterEach(() => {
  setSystemTime();
});

describe("a package's actions", () => {
  it("are the agent's one tool <package id>_act, offering each caller only what they may run", async () => {
    const { capabilities } = await install();
    const tool = actTool(capabilities);

    expect(tool.visibility).toBe("trusted");
    expect(tool.sideEffects).toBe("writes");
    expect(actionsOffered(capabilities, "admin")).toEqual(["close", "purge"]);
    expect(actionsOffered(capabilities, "trusted")).toEqual(["close"]);
    const describe = actTool(capabilities).descriptionFor;
    expect(describe?.("trusted")).not.toContain("purge");
    expect(describe?.("admin")).toContain("purge");
    expect(actionsOffered(capabilities, "public")).toBeUndefined();
  });

  it("asks once for the batch, in each item's prepared words, and runs nothing", async () => {
    const { capabilities, tides } = await install();

    const response = await actTool(capabilities).handler(
      { action: "close", items: [{ id: "t1" }, { id: "t2" }] },
      trusted,
    );

    expect(response).toMatchObject({
      needsConfirmation: true,
      toolName: "tides_act",
      summary: "2 items, each as listed?",
      completionSummary: "2 items acted on.",
      preview: '1. Close "Spring tide"?\n2. Close "Neap tide"?',
    });
    expect(tides.ran).toEqual([]);
  });

  it("runs the confirmed batch in order as the caller; a failed item does not stop the rest", async () => {
    const { capabilities, tides } = await install();
    const tool = actTool(capabilities);
    const items = [{ id: "t1" }, { id: "t3" }, { id: "t2" }];

    const asked = await tool.handler({ action: "close", items }, trusted);
    const response = await tool.handler(replayOf(asked), trusted);

    expect(response).toMatchObject({
      success: true,
      data: {
        done: 2,
        skipped: 0,
        failed: 1,
        results: [
          { item: 1, status: "done", output: { closed: "t1" } },
          { item: 2, status: "failed" },
          { item: 3, status: "done", output: { closed: "t2" } },
        ],
      },
    });
    expect(tides.ran).toEqual([
      "close t1 as usr_trusted",
      "close t2 as usr_trusted",
    ]);
    expect(tides.confirmed).toEqual([true, true]);
  });

  it("asks for one prepared item in its own words", async () => {
    const { capabilities } = await install();

    const response = await actTool(capabilities).handler(
      { action: "close", items: [{ id: "t2" }] },
      trusted,
    );

    expect(response).toMatchObject({
      summary: 'Close "Neap tide"?',
      completionSummary: 'Close "Neap tide"',
    });
  });

  it("refuses the whole batch when one item cannot be prepared, and runs nothing", async () => {
    const { capabilities, tides } = await install();

    const response = await actTool(capabilities).handler(
      { action: "close", items: [{ id: "t1" }, { id: "gone" }] },
      trusted,
    );

    expect(response).toMatchObject({ success: false });
    expect(JSON.stringify(response)).toContain("Item 2");
    expect(tides.ran).toEqual([]);
    expect([...tides.open.keys()]).toEqual(["t1", "t2", "t3"]);
  });

  it("refuses an item outside the action's input, and runs nothing", async () => {
    const { capabilities, tides } = await install();

    const response = await actTool(capabilities).handler(
      { action: "close", items: [{ id: "t1" }, { id: "" }] },
      trusted,
    );

    expect(response).toMatchObject({ success: false, code: "invalid_input" });
    expect(tides.ran).toEqual([]);
  });

  it("refuses a forged call to an action above the caller, and runs nothing", async () => {
    const { capabilities, tides } = await install();

    const response = await actTool(capabilities).handler(
      { action: "purge", items: [{ id: "t1" }] },
      trusted,
    );

    expect(response).toMatchObject({
      success: false,
      code: "permission_denied",
    });
    expect(tides.ran).toEqual([]);
  });

  it("refuses a confirmed replay by a caller who may no longer run it", async () => {
    const { capabilities, tides } = await install();
    const tool = actTool(capabilities);

    const asked = await tool.handler(
      { action: "purge", items: [{ id: "t1" }] },
      admin,
    );
    const replayed = await tool.handler(replayOf(asked), {
      ...admin,
      userPermissionLevel: "trusted",
    });

    expect(replayed).toMatchObject({
      success: false,
      code: "permission_denied",
    });
    expect(tides.ran).toEqual([]);
  });

  it("runs a static confirmation's batch once confirmed, with its message asked", async () => {
    const { capabilities, tides } = await install();
    const tool = actTool(capabilities);

    const asked = await tool.handler(
      { action: "purge", items: [{ id: "t1" }] },
      admin,
    );
    expect(asked).toMatchObject({
      summary: "purge · 1 item? Purged tides cannot return.",
    });
    await tool.handler(replayOf(asked), admin);

    expect(tides.ran).toEqual(["purge t1"]);
  });

  it("honors a confirmation once", async () => {
    const { capabilities, tides } = await install();
    const tool = actTool(capabilities);
    const replay = replayOf(
      await tool.handler({ action: "close", items: [{ id: "t1" }] }, trusted),
    );

    await tool.handler(replay, trusted);
    tides.open.set("t1", "Spring tide");
    const again = await tool.handler(replay, trusted);

    expect(again).toMatchObject({ success: false, code: "conflict" });
    expect(tides.ran).toEqual(["close t1 as usr_trusted"]);
  });

  it("refuses a confirmation replayed by another caller", async () => {
    const { capabilities, tides } = await install();
    const tool = actTool(capabilities);
    const replay = replayOf(
      await tool.handler({ action: "close", items: [{ id: "t1" }] }, trusted),
    );

    const response = await tool.handler(replay, {
      ...trusted,
      actor: { kind: "user", userId: "usr_other" },
    });

    expect(response).toMatchObject({ success: false, code: "conflict" });
    expect(tides.ran).toEqual([]);
  });

  it.each([
    ["changed", [{ id: "t1" }, { id: "t3" }]],
    ["reordered", [{ id: "t2" }, { id: "t1" }]],
    ["shortened", [{ id: "t1" }]],
  ])("refuses a confirmation whose items were %s", async (_, items) => {
    const { capabilities, tides } = await install();
    const tool = actTool(capabilities);
    const replay = replayOf(
      await tool.handler(
        { action: "close", items: [{ id: "t1" }, { id: "t2" }] },
        trusted,
      ),
    );

    const response = await tool.handler({ ...replay, items }, trusted);

    expect(response).toMatchObject({ success: false, code: "conflict" });
    expect(tides.ran).toEqual([]);
  });

  it("refuses a confirmation after five minutes", async () => {
    const { capabilities, tides } = await install();
    const tool = actTool(capabilities);
    // The five minutes start at issuance, after asynchronous preparation.
    const asked = Date.now();
    setSystemTime(new Date(asked));
    const replay = replayOf(
      await tool.handler({ action: "close", items: [{ id: "t1" }] }, trusted),
    );

    setSystemTime(new Date(asked + 5 * 60 * 1_000 + 1));
    const response = await tool.handler(replay, trusted);

    expect(response).toMatchObject({ success: false, code: "conflict" });
    expect(tides.ran).toEqual([]);
  });

  it("skips an item that changed since it was confirmed, and runs the rest", async () => {
    const { capabilities, tides } = await install();
    const tool = actTool(capabilities);
    const replay = replayOf(
      await tool.handler(
        { action: "close", items: [{ id: "t1" }, { id: "t2" }] },
        trusted,
      ),
    );

    tides.open.set("t1", "Spring tide, renamed");
    const response = await tool.handler(replay, trusted);

    expect(response).toMatchObject({
      success: true,
      data: {
        done: 1,
        skipped: 1,
        failed: 0,
        results: [
          {
            item: 1,
            status: "skipped",
            message:
              'Changed since you confirmed: Close "Spring tide, renamed"?',
          },
          { item: 2, status: "done" },
        ],
      },
    });
    expect(tides.ran).toEqual(["close t2 as usr_trusted"]);
  });

  it("does not accept a confirmed flag as authorization or a token for another action", async () => {
    const { capabilities, tides } = await install();
    const tool = actTool(capabilities);
    const asked = await tool.handler(
      { action: "close", items: [{ id: "t1" }], confirmed: true },
      admin,
    );
    const replay = replayOf(asked);
    expect(
      await tool.handler({ ...replay, action: "purge" }, admin),
    ).toMatchObject({ success: false, code: "conflict" });
    expect(await tool.handler(replay, admin)).toMatchObject({
      success: false,
      code: "conflict",
    });
    expect(tides.ran).toEqual([]);
  });

  it("checks batch bounds and original JSON before preflight", async () => {
    const { capabilities, tides } = await install();
    const prepare = mock(() => {});
    tides.onPrepare = prepare;
    for (const items of [
      [],
      Array.from({ length: 51 }, () => ({ id: "t1" })),
      [{ id: "t1", extra: 1n }],
    ]) {
      expect(
        await actTool(capabilities).handler(
          { action: "close", items },
          trusted,
        ),
      ).toMatchObject({ success: false, code: "invalid_input" });
    }
    expect(prepare).not.toHaveBeenCalled();
  });

  it.each(["request", "shutdown"])(
    "stops preflight on %s cancellation, even if prepare ignores the signal",
    async (source) => {
      const { capabilities, plugin, tides } = await install();
      const controller = new AbortController();
      const signals: AbortSignal[] = [];
      tides.onPrepare = async (signal): Promise<void> => {
        signals.push(signal);
        if (source === "request") controller.abort();
        else await plugin.shutdown?.();
      };
      const response = await actTool(capabilities).handler(
        { action: "close", items: [{ id: "t1" }, { id: "t2" }] },
        { ...trusted, signal: controller.signal },
      );
      expect(response).toMatchObject({ success: false, code: "cancelled" });
      expect(signals.map((signal) => signal.aborted)).toEqual([true]);
      expect(tides.ran).toEqual([]);
    },
  );

  it("does not start another item after a confirmed call is cancelled", async () => {
    const { capabilities, tides } = await install();
    const tool = actTool(capabilities);
    const request = new AbortController();
    const replay = replayOf(
      await tool.handler(
        { action: "close", items: [{ id: "t1" }, { id: "t2" }] },
        trusted,
      ),
    );
    tides.onExecute = (): void => request.abort();
    const response = await tool.handler(replay, {
      ...trusted,
      signal: request.signal,
    });
    expect(response).toMatchObject({
      success: true,
      data: { failed: 1, skipped: 1, done: 0 },
    });
    expect(tides.ran).toEqual(["close t1 as usr_trusted"]);
  });

  it("forgets its confirmations when the plugin shuts down", async () => {
    const { capabilities, plugin, tides } = await install();
    const tool = actTool(capabilities);
    const replay = replayOf(
      await tool.handler({ action: "close", items: [{ id: "t1" }] }, trusted),
    );

    await plugin.shutdown?.();
    const response = await tool.handler(replay, trusted);

    expect(response).toMatchObject({ success: false });
    expect(tides.ran).toEqual([]);
  });
});

describe("actions with different inputs", () => {
  it("pairs permitted actions with their own items for strict agents and keeps the direct MCP wire shape", async () => {
    const transform = mock((text: string) => text.toUpperCase());
    const note = defineAction({
      name: "note",
      description: "Note a tide.",
      permission: "trusted",
      input: z.object({ text: z.string().transform(transform) }),
      output: z.object({ noted: z.string() }),
    });
    const ran: string[] = [];
    const definition = defineServicePlugin(
      { id: "tides", config: z.object({}) },
      {
        operations: (context) => [
          close.bind(
            context,
            ({ input }) => ({ closed: input.id }),
            () => ({ summary: "Close?", revision: "r1" }),
          ),
          purge.bind(context, ({ input }) => ({ purged: input.id })),
          note.bind(context, ({ input }) => {
            ran.push(input.text);
            return { noted: input.text };
          }),
        ],
      },
    );
    const [plugin] = instantiatePluginPackageDefinition(
      definition,
      {},
      { name: "@fixture/tides", version: "0.1.0" },
    );
    if (!plugin) throw new Error("No service plugin");
    const harness = createPluginHarness({ logger: createSilentLogger() });
    const tool = actTool(await harness.installPlugin(plugin));
    const mcp = MCPService.createFresh(
      harness.getMockShell().getMessageBus(),
      createSilentLogger(),
    );
    mcp.setProtocolMode("debug");
    mcp.registerTool(plugin.id, tool);
    const agent = mcp
      .listAgentToolsForPermissionLevel("trusted")
      .find(({ tool }) => tool.name === "tides_act")?.tool;
    if (!agent?.modelInput) throw new Error("Missing model input");
    const schema = z.strictObject(agent.modelInput.inputSchema());
    expect(
      JSON.stringify(z.toJSONSchema(schema, { io: "input" })),
    ).not.toContain("purge");
    const mixed = {
      action: "close",
      items: [{ id: "t1" }, { text: "waiting" }],
    };
    expect(schema.safeParse({ batch: mixed }).success).toBe(false);
    expect(await agent.handler(mixed, trusted)).toMatchObject({
      success: false,
      code: "invalid_input",
    });
    const batch = { action: "note", items: [{ text: "one" }, { text: "two" }] };
    const replay = replayOf(
      await agent.handler(agent.modelInput.toToolInput({ batch }), trusted),
    );
    expect(replay["items"]).toEqual(batch.items);
    expect(transform).toHaveBeenCalledTimes(2);
    expect(
      await agent.handler(
        { ...replay, items: [{ text: "ONE" }, { text: "two" }] },
        trusted,
      ),
    ).toMatchObject({ success: false, code: "conflict" });
    expect(ran).toEqual([]);
    transform.mockClear();
    expect(mcp.listProtocolToolsForPermissionLevel("trusted", "debug")).toEqual(
      [],
    );
    const server = mcp.createMcpServer("admin");
    const client = new Client({ name: "action-test", version: "1.0.0" });
    const [local, remote] = InMemoryTransport.createLinkedPair();
    await server.connect(remote);
    await client.connect(local);
    try {
      const { tools } = await client.listTools();
      const listed = tools.find(({ name }) => name === "tides_act");
      expect(Object.keys(listed?.inputSchema.properties ?? {})).toContain(
        "items",
      );
      expect(JSON.stringify(listed)).toContain("purge");
      await client.callTool({
        name: "tides_act",
        arguments: { action: "note", items: [{ text: "hello" }] },
      });
      expect(ran).toEqual(["HELLO"]);
      expect(transform).toHaveBeenCalledTimes(1);
    } finally {
      await client.close();
      await server.close();
    }
  });
});

describe("an action that is a lifecycle step", () => {
  const lifecycle = {
    entityType: "card",
    initial: "open",
    states: [
      { id: "open", label: "To do" },
      { id: "doing", label: "Doing" },
      { id: "done", label: "Done" },
    ],
    steps: [
      { action: "start", label: "Start", from: ["open"], to: "doing" },
      {
        action: "finish",
        label: "Finish",
        from: ["open", "doing"],
        to: "done",
      },
    ],
  };
  const start = defineAction({
    name: "start",
    description: "Start a card.",
    permission: "trusted",
    lifecycle,
    input: z.object({ entityType: z.string(), entityId: z.string() }),
    output: z.object({ started: z.string() }),
  });
  const finish = defineAction({
    name: "finish",
    description: "Finish a card.",
    permission: "trusted",
    lifecycle,
    input: z.object({ entityType: z.string(), entityId: z.string() }),
    output: z.object({}),
  });

  async function installCards(statuses: Record<string, string>): Promise<{
    readonly tool: PluginCapabilities["tools"][number];
    readonly started: string[];
    readonly setStatus: (id: string, status: string) => Promise<void>;
  }> {
    const started: string[] = [];
    const definition = defineServicePlugin(
      { id: "cards", config: z.object({}) },
      {
        operations: (context) => [
          start.bind(context, ({ input, confirmed }) => {
            started.push(`${input.entityId}${confirmed ? " confirmed" : ""}`);
            return { started: input.entityId };
          }),
          finish.bind(context, () => ({})),
        ],
      },
    );
    const [plugin] = instantiatePluginPackageDefinition(
      definition,
      {},
      { name: "@fixture/cards", version: "0.1.0" },
    );
    if (!plugin) throw new Error("No service plugin");
    const harness = createPluginHarness({ logger: createSilentLogger() });
    const entities = harness.getEntityService();
    const setStatus = async (id: string, status: string): Promise<void> => {
      const entity = {
        id,
        entityType: "card",
        content: "",
        metadata: { status, title: `Card ${id}` },
        visibility: "public" as const,
      };
      const current = await entities.getEntity({ entityType: "card", id });
      if (current) {
        await entities.updateEntity({ entity: { ...current, ...entity } });
      } else {
        await entities.createEntity({ entity });
      }
    };
    for (const [id, status] of Object.entries(statuses)) {
      await setStatus(id, status);
    }
    const capabilities = await harness.installPlugin(plugin);
    const tool = capabilities.tools.find((entry) => entry.name === "cards_act");
    if (!tool) throw new Error("No cards_act");
    return { tool, started, setStatus };
  }

  const card = (id: string): { entityType: string; entityId: string } => ({
    entityType: "card",
    entityId: id,
  });

  it("runs one item that asks nothing at once, unconfirmed", async () => {
    const { tool, started } = await installCards({ c1: "open" });

    const response = await tool.handler(
      { action: "start", items: [card("c1")] },
      trusted,
    );

    expect(response).toMatchObject({ success: true, data: { done: 1 } });
    expect(started).toEqual(["c1"]);
  });

  it("asks about several by their names, and what happens to each", async () => {
    const { tool } = await installCards({ c1: "open", c2: "doing" });

    const asked = await tool.handler(
      { action: "finish", items: [card("c1"), card("c2")] },
      trusted,
    );

    expect(asked).toMatchObject({
      needsConfirmation: true,
      summary: "2 items, each as listed?",
      preview: "1. Card c1 — To do → Done\n2. Card c2 — Doing → Done",
    });
  });

  it("refuses the batch when one entry's state does not allow the step, and runs nothing", async () => {
    const { tool, started } = await installCards({ c1: "open", c2: "done" });

    const response = await tool.handler(
      { action: "start", items: [card("c1"), card("c2")] },
      trusted,
    );

    expect(response).toMatchObject({ success: false, code: "conflict" });
    // What did not happen comes first, and what to do about the rest last.
    expect(response).toMatchObject({
      error:
        "Nothing ran, for none of the items. Item 2: Start isn't possible while it's done. Send the others again without it.",
    });
    expect(started).toEqual([]);
  });

  it("skips an entry whose state moved on since the batch was confirmed", async () => {
    const { tool, started, setStatus } = await installCards({
      c1: "open",
      c2: "open",
    });
    const asked = await tool.handler(
      { action: "start", items: [card("c1"), card("c2")] },
      trusted,
    );

    await setStatus("c1", "done");
    const response = await tool.handler(replayOf(asked), trusted);

    expect(response).toMatchObject({
      success: true,
      data: {
        done: 1,
        skipped: 1,
        results: [
          {
            item: 1,
            status: "skipped",
            message: "Start isn't possible while it's done",
          },
          { item: 2, status: "done" },
        ],
      },
    });
    expect(started).toEqual(["c2 confirmed"]);
  });

  it("is refused at definition when the lifecycle has no step it takes", () => {
    expect(() =>
      defineAction({
        name: "archive",
        description: "Archive a card.",
        permission: "trusted",
        lifecycle,
        input: z.object({ entityType: z.string(), entityId: z.string() }),
        output: z.object({}),
      }),
    ).toThrow("no step it takes");
  });
});

describe("a package's actions in a shared place, for an admin", () => {
  const inTeamChannel: ToolContext = {
    ...trusted,
    actor: admin.actor,
    actorPermissionLevel: "admin",
  };

  it("asks for and runs what the place may see", async () => {
    const { capabilities, tides } = await install();
    const tool = actTool(capabilities);
    const asked = await tool.handler(
      { action: "close", items: [{ id: "t1" }] },
      inTeamChannel,
    );
    expect(asked).toMatchObject({ summary: 'Close "Spring tide"?' });
    await tool.handler(replayOf(asked), inTeamChannel);
    expect(tides.ran).toEqual(["close t1 as usr_admin"]);
  });

  it("refuses to put an approval above the place up for all to read", async () => {
    const { capabilities, tides } = await install();
    const tool = actTool(capabilities);
    const items = [{ id: "t1" }];
    expect(
      await tool.handler({ action: "purge", items }, inTeamChannel),
    ).toEqual({ success: false, error: PRIVATE_ELSEWHERE_ERROR });
    // Closing is for trusted people, so a public place is too open for it.
    const inPublicChannel: ToolContext = {
      ...inTeamChannel,
      userPermissionLevel: "public",
    };
    const response = await tool.handler(
      { action: "close", items },
      inPublicChannel,
    );
    expect(JSON.stringify(response)).not.toContain("Spring tide");
    expect(tides.ran).toEqual([]);
  });

  /** The tool as a turn gets it: registered, so its answer is checked. */
  async function installBells(): Promise<{
    readonly rung: string[];
    readonly ring: (id: string) => Promise<ToolResponse>;
  }> {
    const rung: string[] = [];
    const ring = defineAction({
      name: "ring",
      description: "Ring a bell.",
      permission: "admin",
      input: tideInput,
      output: z.object({ rung: z.string() }),
    });
    const [plugin] = instantiatePluginPackageDefinition(
      defineServicePlugin(
        { id: "tides", config: z.object({}) },
        {
          operations: (context) => [
            ring.bind(context, ({ input }) => {
              if (input.id.startsWith("cracked"))
                throw new Error(`${input.id} is the vault's bell`);
              rung.push(input.id);
              return { rung: input.id };
            }),
          ],
        },
      ),
      {},
      { name: "@fixture/tides", version: "0.1.0" },
    );
    if (!plugin) throw new Error("No service plugin");
    const harness = createPluginHarness({ logger: createSilentLogger() });
    const mcp = MCPService.createFresh(
      harness.getMockShell().getMessageBus(),
      createSilentLogger(),
    );
    mcp.registerTool(plugin.id, actTool(await harness.installPlugin(plugin)));
    const agent = mcp
      .listAgentToolsForPermissionLevel("admin")
      .find(({ tool }) => tool.name === "tides_act")?.tool;
    if (!agent) throw new Error("No tides_act for the agent");
    return {
      rung,
      ring: (id) =>
        agent.handler({ action: "ring", items: [{ id }] }, inTeamChannel),
    };
  }

  it("says that an action above the place ran", async () => {
    const { rung, ring } = await installBells();

    expect(await ring("b1")).toEqual({
      success: true,
      message: expect.stringContaining("It ran."),
      data: {},
    });
    expect(rung).toEqual(["b1"]);
  });

  it("says that an action above the place did not work when nothing was done", async () => {
    const { rung, ring } = await installBells();

    const none = await ring("cracked-1");
    expect(none).toEqual({
      success: false,
      error: expect.stringContaining("It did not work."),
    });
    expect(JSON.stringify(none)).not.toMatch(/cracked|vault/);
    expect(rung).toEqual([]);
  });
});
