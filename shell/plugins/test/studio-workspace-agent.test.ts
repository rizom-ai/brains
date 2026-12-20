import { describe, expect, it } from "bun:test";
import { z } from "@brains/utils/zod";
import { createMockShell } from "../src/test/mock-shell";
import { recordStudioWorkspaces } from "../src/test/record-studio-workspaces";
import {
  defineServicePlugin,
  defineStudioWorkspace,
  defineWorkspaceAction,
  instantiatePluginPackageDefinition,
  type StudioWorkspaceActor,
  type StudioWorkspaceRegistration,
} from "../src";

// The agent reads and acts on a workspace through the same declaration
// Studio draws: its query, its typed data and its actions, never its view.

const finish = defineWorkspaceAction({
  name: "finish",
  label: "Finish",
  input: z.object({ id: z.string() }),
  output: z.object({ finished: z.string() }),
});
const publish = defineWorkspaceAction({
  name: "publish",
  label: "Publish",
  confirmation: { kind: "prepared" },
  input: z.object({ id: z.string() }),
  output: z.object({ published: z.string() }),
});
const drop = defineWorkspaceAction({
  name: "drop",
  label: "Drop",
  destructive: true,
  confirmation: { kind: "static", message: "Drop it for good?" },
  input: z.object({ id: z.string() }),
  output: z.object({ dropped: z.string() }),
});
const revealKey = defineWorkspaceAction({
  name: "reveal-key",
  label: "Reveal key",
  agent: false,
  input: z.object({}),
  output: z.object({ key: z.string() }),
});

const tasksQuery = z.object({
  status: z.enum(["open", "done"]).default("open"),
});

const tasks = defineStudioWorkspace({
  id: "tasks",
  label: "Tasks",
  permission: "trusted",
  query: tasksQuery,
  data: z.object({
    status: z.string(),
    rows: z.array(z.object({ id: z.string() })),
  }),
  actions: [finish, publish, drop, revealKey],
  view: () => ({ blocks: [] }),
});

const studioActor: StudioWorkspaceActor = {
  interfaceType: "studio",
  userId: "usr_anchor",
  actor: { kind: "user", userId: "usr_anchor" },
  userPermissionLevel: "admin",
  visibilityScope: "restricted",
  isAnchor: true,
};
const agentActor: StudioWorkspaceActor = {
  ...studioActor,
  interfaceType: "agent",
};

interface Recorded {
  readings: string[];
  executed: string[];
  conversations: unknown[];
  refs: unknown[];
}

async function registered(
  recorded: Recorded,
): Promise<StudioWorkspaceRegistration> {
  const shell = createMockShell();
  const { registered: workspaces } = recordStudioWorkspaces(shell);
  const [service] = instantiatePluginPackageDefinition(
    defineServicePlugin(
      { id: "fixture-tasks", config: z.object({}) },
      {
        studioWorkspaces: (context) => [
          tasks.bind(context, {
            load: ({ reading, query }) => {
              recorded.readings.push(reading);
              const { status } = query.get(tasksQuery);
              return { status, rows: [{ id: "one" }] };
            },
            actions: [
              finish.bind(context, ({ input, caller }) => {
                recorded.executed.push(`finish:${input.id}`);
                recorded.conversations.push(caller?.conversation);
                recorded.refs.push(caller?.ref);
                return { finished: input.id };
              }),
              publish.bind(
                context,
                ({ input }) => {
                  recorded.executed.push(`publish:${input.id}`);
                  return { published: input.id };
                },
                ({ input }) => ({
                  summary: `Publish ${input.id}?`,
                  revision: "r1",
                }),
              ),
              drop.bind(context, ({ input }) => {
                recorded.executed.push(`drop:${input.id}`);
                return { dropped: input.id };
              }),
              revealKey.bind(context, () => ({ key: "secret" })),
            ],
          }),
        ],
      },
    ),
    {},
    { name: "@fixture/tasks", version: "0.1.0" },
  );
  if (!service) throw new Error("No service plugin");
  await service.register(shell);
  await service.finalizeRegistration?.();
  const [workspace] = workspaces;
  if (!workspace) throw new Error("No workspace registered");
  return workspace;
}

function fresh(): Recorded {
  return { readings: [], executed: [], conversations: [], refs: [] };
}

describe("a workspace's agent surface", () => {
  it("catalogs the actions the agent may run, with their input schemas", async () => {
    const workspace = await registered(fresh());

    const actions = workspace.agent?.actions ?? [];

    expect(actions.map((action) => action.name)).toEqual([
      "finish",
      "publish",
      "drop",
    ]);
    expect(actions[0]).toMatchObject({
      label: "Finish",
      confirmation: "none",
      inputSchema: {
        type: "object",
        properties: { id: { type: "string" } },
      },
    });
    expect(actions[1]).toMatchObject({ confirmation: "prepared" });
    expect(actions[2]).toMatchObject({
      confirmation: "static",
      confirmationMessage: "Drop it for good?",
      destructive: true,
    });
  });

  it("describes the workspace's query", async () => {
    const workspace = await registered(fresh());

    expect(workspace.agent?.querySchema).toMatchObject({
      type: "object",
      properties: { status: { enum: ["open", "done"] } },
    });
  });

  it("loads the typed data through the workspace's loader, as an agent reading", async () => {
    const recorded = fresh();
    const workspace = await registered(recorded);

    const data = await workspace.agent?.dataProvider(agentActor, {
      status: "done",
    });

    expect(data).toEqual({ status: "done", rows: [{ id: "one" }] });
    expect(recorded.readings).toEqual(["agent"]);
  });

  it("refuses a query the workspace's schema does not accept", async () => {
    const workspace = await registered(fresh());

    await expect(
      workspace.agent?.dataProvider(agentActor, { status: "lost" }),
    ).rejects.toThrow();
  });
});

describe("checking an action without running it", () => {
  it("answers checked and runs nothing", async () => {
    const recorded = fresh();
    const workspace = await registered(recorded);

    const checked = await workspace.actionHandler?.(
      { actionId: "finish", input: { id: "one" }, mode: "check" },
      agentActor,
    );

    expect(checked).toEqual({ kind: "checked" });
    expect(recorded.executed).toEqual([]);
  });

  it("carries the summary an action prepares, and that its run needs a prepared confirmation", async () => {
    const workspace = await registered(fresh());

    const checked = await workspace.actionHandler?.(
      { actionId: "publish", input: { id: "one" }, mode: "check" },
      agentActor,
    );

    expect(checked).toEqual({
      kind: "checked",
      summary: "Publish one?",
      prepared: true,
    });
  });

  it("refuses input the action does not accept", async () => {
    const workspace = await registered(fresh());

    await expect(
      workspace.actionHandler?.(
        { actionId: "finish", input: { id: 7 }, mode: "check" },
        agentActor,
      ),
    ).rejects.toThrow("invalid input");
  });
});

describe("an action kept from the agent", () => {
  it("is refused for an agent caller", async () => {
    const workspace = await registered(fresh());

    await expect(
      workspace.actionHandler?.(
        { actionId: "reveal-key", input: {} },
        agentActor,
      ),
    ).rejects.toThrow('does not declare action "reveal-key"');
  });

  it("still runs from Studio", async () => {
    const workspace = await registered(fresh());

    const output = await workspace.actionHandler?.(
      { actionId: "reveal-key", input: {} },
      studioActor,
    );

    expect(output).toEqual({ key: "secret" });
  });
});

describe("an action run by the brain's agent", () => {
  it("knows the conversation it was asked in", async () => {
    const recorded = fresh();
    const workspace = await registered(recorded);
    const conversation = {
      conversationId: "conv-1",
      interfaceType: "matrix",
      channelId: "!room:brain.test",
      channelName: "Team",
    };

    await workspace.actionHandler?.(
      { actionId: "finish", input: { id: "one" } },
      { ...agentActor, conversation },
    );
    await workspace.actionHandler?.(
      { actionId: "finish", input: { id: "two" } },
      studioActor,
    );

    expect(recorded.conversations).toEqual([conversation, undefined]);
  });
});

describe("an action run for a caller with no account", () => {
  it("knows the caller as the brain does", async () => {
    const recorded = fresh();
    const workspace = await registered(recorded);
    const speaker = { kind: "external" as const, externalActorId: "ext_abc" };

    await workspace.actionHandler?.(
      { actionId: "finish", input: { id: "one" } },
      {
        ...agentActor,
        userId: "external:ext_abc",
        actor: speaker,
        userPermissionLevel: "trusted",
        isAnchor: false,
      },
    );

    expect(recorded.refs).toEqual([speaker]);
  });
});
