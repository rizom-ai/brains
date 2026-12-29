import { describe, expect, it } from "bun:test";
import {
  PRIVATE_ELSEWHERE_ERROR,
  type ToolContext,
  type ToolResponse,
} from "@brains/mcp-service";
import {
  StudioWorkspaceRegistry,
  type StudioWorkspaceActor,
  type StudioWorkspaceRegistration,
} from "@brains/plugins";
import { z } from "@brains/utils/zod";
import { createWorkspaceAgentTools } from "../../src/system/workspace-tools";

// The agent reads and runs a workspace as its caller, through the
// workspace's own handlers: the tools add a catalog, a batch and one
// confirmation, never a second way to change anything.

interface Seen {
  actors: StudioWorkspaceActor[];
  requests: { actionId: string; mode: string; input: { id: string } }[];
  queries: unknown[];
}

const actionRequest = z.object({
  actionId: z.string(),
  input: z.looseObject({ id: z.string() }),
  mode: z.enum(["check", "prepare", "execute"]).default("execute"),
  confirmationToken: z.string().optional(),
});

function tasksWorkspace(
  seen: Seen,
  options: {
    permission?: "trusted" | "admin";
    summaryOf?: (id: string) => string;
    failing?: string;
  } = {},
): StudioWorkspaceRegistration {
  const summaryOf =
    options.summaryOf ?? ((id: string): string => `Publish ${id}?`);
  return {
    id: "fixture:tasks",
    pluginId: "fixture",
    label: "Tasks",
    rendererName: "DeclarativeOperatorWorkspace",
    priority: 10,
    permission: options.permission ?? "trusted",
    section: "home",
    accessHandler: () => true,
    dataProvider: async () => ({ view: { blocks: [] } }),
    actionHandler: async (raw, actor): Promise<unknown> => {
      seen.actors.push(actor);
      const request = actionRequest.parse(raw);
      seen.requests.push({
        actionId: request.actionId,
        mode: request.mode,
        input: request.input,
      });
      const id = request.input.id;
      if (id === "missing") throw new Error("No such task: missing");
      if (request.mode === "check") {
        return request.actionId === "publish"
          ? { kind: "checked", summary: summaryOf(id), prepared: true }
          : { kind: "checked" };
      }
      if (request.mode === "prepare") {
        return {
          kind: "prepared-confirmation",
          token: `token-${id}`,
          summary: summaryOf(id),
          expiresAt: "2026-12-13T08:00:00.000Z",
        };
      }
      if (id === options.failing) throw new Error(`Task ${id} is locked`);
      if (request.actionId === "publish") {
        expect(request.confirmationToken).toBe(`token-${id}`);
      }
      return { [request.actionId]: id };
    },
    agent: {
      querySchema: {
        type: "object",
        properties: { status: { type: "string" } },
      },
      actions: [
        {
          name: "finish",
          label: "Finish",
          confirmation: "none",
          inputSchema: { type: "object" },
        },
        {
          name: "publish",
          label: "Publish",
          confirmation: "prepared",
          inputSchema: { type: "object" },
        },
        {
          name: "purge",
          label: "Purge",
          permission: "admin",
          confirmation: "static",
          confirmationMessage: "Purge for good?",
          destructive: true,
          inputSchema: { type: "object" },
        },
      ],
      dataProvider: async (actor, query): Promise<unknown> => {
        seen.actors.push(actor);
        seen.queries.push(query);
        return { rows: [{ id: "one" }, { id: "two" }] };
      },
    },
  };
}

function context(
  permission: "public" | "trusted" | "admin" = "trusted",
): ToolContext {
  return {
    interfaceType: "mcp",
    actor: { kind: "user", userId: "usr_jan" },
    displayName: "Jan",
    userPermissionLevel: permission,
    isAnchor: permission === "admin",
  };
}

function fresh(): Seen {
  return { actors: [], requests: [], queries: [] };
}

function setup(
  seen: Seen,
  options?: Parameters<typeof tasksWorkspace>[1],
): {
  read: (input: unknown, ctx?: ToolContext) => Promise<ToolResponse>;
  run: (input: unknown, ctx?: ToolContext) => Promise<ToolResponse>;
} {
  const registry = new StudioWorkspaceRegistry();
  registry.register(tasksWorkspace(seen, options));
  // A workspace without an agent surface is not the agent's to read.
  registry.register({
    id: "fixture:plain",
    pluginId: "fixture",
    label: "Plain",
    rendererName: "DeclarativeOperatorWorkspace",
    priority: 20,
    accessHandler: () => true,
    dataProvider: async () => ({ view: { blocks: [] } }),
  });
  const tools = createWorkspaceAgentTools(registry);
  const tool = (name: string): (typeof tools)[number] => {
    const found = tools.find((candidate) => candidate.name === name);
    if (!found) throw new Error(`No tool ${name}`);
    return found;
  };
  return {
    read: (input, ctx = context()) =>
      tool("workspace_read").handler(input, ctx),
    run: (input, ctx = context()) => tool("workspace_run").handler(input, ctx),
  };
}

function actionNames(data: Record<string, unknown>): string[] {
  return z
    .array(z.object({ name: z.string() }))
    .parse(data["actions"])
    .map((action) => action.name);
}

function dataOf(response: ToolResponse): Record<string, unknown> {
  if (!("success" in response) || !response.success) {
    throw new Error(`Expected success, got ${JSON.stringify(response)}`);
  }
  return z.record(z.string(), z.unknown()).parse(response.data);
}

describe("workspace_read", () => {
  it("does not advertise surfaces handled by dedicated plugin tools", () => {
    const read = createWorkspaceAgentTools(new StudioWorkspaceRegistry()).find(
      (t) => t.name === "workspace_read",
    );
    if (!read) throw new Error("Missing workspace_read tool");
    expect(read.description).not.toMatch(/board|inbox|opportunities/i);
  });

  it("lists the workspaces the agent may open, with their actions", async () => {
    const { read } = setup(fresh());

    const data = dataOf(await read({}));

    expect(data).toEqual({
      workspaces: [
        {
          id: "fixture:tasks",
          label: "Tasks",
          section: "home",
          actions: ["finish", "publish"],
        },
      ],
    });
  });

  it("reads a workspace's data, query and the actions the caller may run", async () => {
    const seen = fresh();
    const { read } = setup(seen);

    const data = dataOf(
      await read({ workspace: "fixture:tasks", query: { status: "open" } }),
    );

    expect(data["data"]).toEqual({ rows: [{ id: "one" }, { id: "two" }] });
    expect(data["querySchema"]).toMatchObject({ type: "object" });
    expect(actionNames(data)).toEqual(["finish", "publish"]);
    expect(seen.queries).toEqual([{ status: "open" }]);
    expect(seen.actors[0]).toMatchObject({
      interfaceType: "agent",
      userId: "usr_jan",
      displayName: "Jan",
      userPermissionLevel: "trusted",
      visibilityScope: "shared",
      isAnchor: false,
    });
  });

  it("offers an admin the admin's actions", async () => {
    const { read } = setup(fresh());

    const data = dataOf(
      await read({ workspace: "fixture:tasks" }, context("admin")),
    );

    expect(actionNames(data)).toEqual(["finish", "publish", "purge"]);
  });

  it("does not tell a caller the workspace exists when it may not open it", async () => {
    const { read } = setup(fresh(), { permission: "admin" });

    const response = await read({ workspace: "fixture:tasks" });

    expect(response).toEqual({
      success: false,
      error: "Unknown workspace: fixture:tasks. You may open no workspaces.",
    });
  });

  // An agent that guesses a workspace by its label, such as "Tasks", is told
  // the ids it may use, so it can read the one it meant.
  it("names the workspaces the caller may open when the one asked for is unknown", async () => {
    const { read, run } = setup(fresh());

    const error =
      "Unknown workspace: Tasks. Workspaces you may open: fixture:tasks (Tasks).";
    expect(await read({ workspace: "Tasks" })).toEqual({
      success: false,
      error,
    });
    expect(
      await run({
        workspace: "Tasks",
        action: "finish",
        inputs: [{ id: "one" }],
      }),
    ).toEqual({ success: false, error });
  });

  // The level the brain gives a caller decides, as for every other tool: a
  // chat speaker with no account, or a local operator, is served at theirs.
  it("serves a caller with no account at the level the brain gives it", async () => {
    const seen = fresh();
    const { read } = setup(seen);
    const speaker: ToolContext = {
      ...context(),
      actor: { kind: "external", externalActorId: "ext_abc" },
    };

    const response = await read({ workspace: "fixture:tasks" }, speaker);

    expect(dataOf(response)).toHaveProperty("workspace");
    expect(seen.actors.at(-1)).toMatchObject({
      userId: "external:ext_abc",
      actor: { kind: "external", externalActorId: "ext_abc" },
      userPermissionLevel: "trusted",
    });
  });

  it("serves a public caller nothing a workspace keeps from the public", async () => {
    const { read } = setup(fresh(), { permission: "trusted" });

    const response = await read(
      { workspace: "fixture:tasks" },
      {
        ...context("public"),
        actor: { kind: "external", externalActorId: "ext_abc" },
      },
    );

    expect(response).toMatchObject({ success: false });
  });
});

describe("workspace_run", () => {
  it("asks once for the whole batch, listing every item, and runs nothing yet", async () => {
    const seen = fresh();
    const { run } = setup(seen);

    const response = await run({
      workspace: "fixture:tasks",
      action: "publish",
      inputs: [{ id: "one" }, { id: "two" }],
    });

    expect(response).toMatchObject({
      needsConfirmation: true,
      toolName: "workspace_run",
      summary: "Publish — 2 items in Tasks?",
      preview: "1. Publish one?\n2. Publish two?",
    });
    expect(seen.requests.map((request) => request.mode)).toEqual([
      "check",
      "check",
    ]);
  });

  it("runs the confirmed batch through the workspace, preparing what needs it", async () => {
    const seen = fresh();
    const { run } = setup(seen);
    const asked = await run({
      workspace: "fixture:tasks",
      action: "publish",
      inputs: [{ id: "one" }, { id: "two" }],
    });
    if (!("needsConfirmation" in asked)) throw new Error("Expected a request");
    seen.requests.length = 0;

    const data = dataOf(await run(asked.args));

    expect(seen.requests.map((r) => `${r.mode}:${r.input.id}`)).toEqual([
      "prepare:one",
      "execute:one",
      "prepare:two",
      "execute:two",
    ]);
    expect(data).toEqual({
      done: 2,
      skipped: 0,
      failed: 0,
      results: [
        { item: 1, status: "done", output: { publish: "one" } },
        { item: 2, status: "done", output: { publish: "two" } },
      ],
    });
  });

  it("describes an item without a prepared summary by its action and input", async () => {
    const { run } = setup(fresh());

    const response = await run({
      workspace: "fixture:tasks",
      action: "finish",
      inputs: [{ id: "one" }, { id: "two" }],
    });

    expect(response).toMatchObject({
      summary: "Finish — 2 items in Tasks?",
      preview: '1. Finish: {"id":"one"}\n2. Finish: {"id":"two"}',
    });
  });

  it("shows a fixed confirmation message with the batch", async () => {
    const { run } = setup(fresh());

    const response = await run(
      { workspace: "fixture:tasks", action: "purge", inputs: [{ id: "one" }] },
      context("admin"),
    );

    expect(response).toMatchObject({
      summary: "Purge — 1 item in Tasks? Purge for good?",
    });
  });

  it("refuses the whole batch when one item is refused, naming it", async () => {
    const seen = fresh();
    const { run } = setup(seen);

    const response = await run({
      workspace: "fixture:tasks",
      action: "finish",
      inputs: [{ id: "one" }, { id: "missing" }],
    });

    expect(response).toMatchObject({ success: false });
    expect(JSON.stringify(response)).toContain("Item 2");
    expect(seen.requests.some((r) => r.mode === "execute")).toBeFalse();
  });

  it("refuses an action the caller may not run", async () => {
    const { run } = setup(fresh());

    const response = await run({
      workspace: "fixture:tasks",
      action: "purge",
      inputs: [{ id: "one" }],
    });

    expect(response).toEqual({
      success: false,
      error: "Tasks has no action purge",
    });
  });

  it("keeps going when one item fails, and reports it", async () => {
    const seen = fresh();
    const { run } = setup(seen, { failing: "two" });
    const asked = await run({
      workspace: "fixture:tasks",
      action: "finish",
      inputs: [{ id: "one" }, { id: "two" }, { id: "three" }],
    });
    if (!("needsConfirmation" in asked)) throw new Error("Expected a request");

    const response = await run(asked.args);
    const data = dataOf(response);

    expect(data).toMatchObject({ done: 2, skipped: 0, failed: 1 });
    // The chat says what ran under the confirmation it was approved with.
    expect(
      "completionDetail" in response ? response.completionDetail : undefined,
    ).toMatch(/^2 done, 1 failed\.\nItem 2: /);
    expect(z.array(z.unknown()).parse(data["results"])[1]).toMatchObject({
      item: 2,
      status: "failed",
    });
  });

  it("skips an item whose prepared summary changed since it was confirmed", async () => {
    const seen = fresh();
    let version = 1;
    const { run } = setup(seen, {
      summaryOf: (id) => `Publish ${id} (v${version})?`,
    });
    const asked = await run({
      workspace: "fixture:tasks",
      action: "publish",
      inputs: [{ id: "one" }],
    });
    if (!("needsConfirmation" in asked)) throw new Error("Expected a request");
    version = 2;
    seen.requests.length = 0;

    const data = dataOf(await run(asked.args));

    expect(data).toMatchObject({ done: 0, skipped: 1, failed: 0 });
    expect(seen.requests.map((r) => r.mode)).toEqual(["prepare"]);
  });

  it("refuses confirmed arguments that were not the ones asked about", async () => {
    const seen = fresh();
    const { run } = setup(seen);
    const asked = await run({
      workspace: "fixture:tasks",
      action: "finish",
      inputs: [{ id: "one" }, { id: "two" }],
    });
    if (!("needsConfirmation" in asked)) throw new Error("Expected a request");
    seen.requests.length = 0;

    const response = await run({
      ...z.record(z.string(), z.unknown()).parse(asked.args),
      inputs: [{ id: "other" }, { id: "two" }],
    });

    expect(response).toMatchObject({ success: false });
    expect(seen.requests).toEqual([]);
  });
});

describe("workspace_run on one item", () => {
  it("runs an action Studio runs in one click at once, as Studio does", async () => {
    const seen = fresh();
    const { run } = setup(seen);

    const response = await run({
      workspace: "fixture:tasks",
      action: "finish",
      inputs: [{ id: "one" }],
    });

    expect(dataOf(response)).toMatchObject({ done: 1, skipped: 0, failed: 0 });
    expect(seen.requests.map((request) => request.mode)).toEqual([
      "check",
      "execute",
    ]);
  });

  it("still asks before an action that confirms in Studio", async () => {
    const { run } = setup(fresh());

    const response = await run({
      workspace: "fixture:tasks",
      action: "publish",
      inputs: [{ id: "one" }],
    });

    expect(response).toMatchObject({ needsConfirmation: true });
  });

  it("acts in the conversation it was asked in", async () => {
    const seen = fresh();
    const { run } = setup(seen);

    await run(
      { workspace: "fixture:tasks", action: "finish", inputs: [{ id: "one" }] },
      {
        ...context(),
        conversationId: "matrix:!room",
        channelId: "!room",
        channelName: "Team",
        interfaceType: "matrix",
      },
    );

    expect(seen.actors.at(-1)?.conversation).toEqual({
      conversationId: "matrix:!room",
      interfaceType: "matrix",
      channelId: "!room",
      channelName: "Team",
    });
  });
});

describe("the success data each tool declares", () => {
  it("fits what each tool answers", async () => {
    const tools = createWorkspaceAgentTools(new StudioWorkspaceRegistry());
    const schemaOf = (name: string): z.ZodType => {
      const schema = tools.find((tool) => tool.name === name)?.outputSchema;
      if (!schema) throw new Error(`No output schema for ${name}`);
      return schema;
    };
    const { read, run } = setup(fresh());
    const asked = await run({
      workspace: "fixture:tasks",
      action: "publish",
      inputs: [{ id: "one" }, { id: "two" }],
    });
    if (!("needsConfirmation" in asked)) throw new Error("Expected a request");

    expect(
      schemaOf("workspace_read").safeParse(dataOf(await read({}))),
    ).toMatchObject({ success: true });
    expect(
      schemaOf("workspace_read").safeParse(
        dataOf(await read({ workspace: "fixture:tasks" })),
      ),
    ).toMatchObject({ success: true });
    expect(
      schemaOf("workspace_run").safeParse(dataOf(await run(asked.args))),
    ).toMatchObject({ success: true });
  });
});

describe("workspace tools in a shared place, for an admin", () => {
  const inTeamChannel: ToolContext = {
    ...context("trusted"),
    actorPermissionLevel: "admin",
    conversationId: "discord-general",
    channelId: "discord:guild:general",
  };
  const inPublicChannel: ToolContext = {
    ...inTeamChannel,
    userPermissionLevel: "public",
  };

  it("lists only what the place may see", async () => {
    const { read } = setup(fresh());
    const data = dataOf(
      await read({ workspace: "fixture:tasks" }, inTeamChannel),
    );
    expect(actionNames(data)).toEqual(["finish", "publish"]);
  });

  it("runs an action the place may see with its outcome, as the asker", async () => {
    const seen = fresh();
    const { run } = setup(seen);
    const data = dataOf(
      await run(
        {
          workspace: "fixture:tasks",
          action: "finish",
          inputs: [{ id: "one" }],
        },
        inTeamChannel,
      ),
    );
    expect(data["results"]).toEqual([
      { item: 1, status: "done", output: { finish: "one" } },
    ]);
    expect(seen.actors[0]).toMatchObject({
      userPermissionLevel: "trusted",
      actorPermissionLevel: "admin",
      visibilityScope: "shared",
    });
  });

  it("runs one above the place without showing it, and keeps no address there", async () => {
    const seen = fresh();
    const { run } = setup(seen, { permission: "admin" });
    const response = await run(
      {
        workspace: "fixture:tasks",
        action: "finish",
        inputs: [{ id: "one" }],
      },
      inPublicChannel,
    );
    expect(response).toMatchObject({ success: true });
    expect(JSON.stringify(response)).not.toContain("finish");
    expect(seen.requests.map(({ mode }) => mode)).toEqual(["check", "execute"]);
    expect(seen.actors.map(({ conversation }) => conversation)).toEqual([
      undefined,
      undefined,
    ]);
  });

  it("runs nothing that needs an approval the place may not see", async () => {
    const seen = fresh();
    const { run } = setup(seen);
    const response = await run(
      {
        workspace: "fixture:tasks",
        action: "purge",
        inputs: [{ id: "one" }],
      },
      inTeamChannel,
    );
    expect(response).toEqual({
      success: false,
      error: PRIVATE_ELSEWHERE_ERROR,
    });
    expect(seen.requests.map(({ mode }) => mode)).toEqual(["check"]);
  });
});
