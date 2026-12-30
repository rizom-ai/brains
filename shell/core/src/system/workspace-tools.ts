import { actorRefKey, toSdkError } from "@brains/contracts";
import { permissionToVisibilityScope } from "@brains/entity-service";
import {
  actingPermissionLevel,
  createConfirmationGate,
  runAtPlaceLevel,
  type ConfirmationGate,
  type Tool,
  type ToolContext,
  type ToolResponse,
} from "@brains/mcp-service";
import type {
  StoredStudioWorkspace,
  StudioWorkspaceActor,
  StudioWorkspaceAgentAction,
  StudioWorkspaceAgentSurface,
  StudioWorkspaceRegistry,
} from "@brains/plugins";
import type { UserPermissionLevel } from "@brains/templates";
import { z } from "@brains/utils/zod";

/** The most data one read hands the agent, as JSON text. */
const MAX_READ_CHARACTERS = 100_000;
/** The most items one run takes. */
const MAX_RUN_ITEMS = 50;
/** How much of one item a confirmation line shows. */
const MAX_LINE_CHARACTERS = 200;

const PERMISSION_RANK: Record<UserPermissionLevel, number> = {
  public: 0,
  trusted: 1,
  admin: 2,
};

const itemInputSchema = z.record(z.string(), z.unknown());

const readInputShape = {
  workspace: z
    .string()
    .trim()
    .min(1)
    .max(200)
    .optional()
    .describe(
      "The workspace id, as listed. Leave out to list the workspaces you may open.",
    ),
  query: z
    .record(z.string(), z.unknown())
    .optional()
    .describe("Filters for the workspace, in the shape its querySchema gives."),
};
const readInputSchema = z.object(readInputShape);

/** What the confirmation found for one item, carried to the confirmed run. */
const checkSchema = z.object({
  summary: z.string().max(500).optional(),
  prepared: z.literal(true).optional(),
});

const runInputShape = {
  workspace: z.string().trim().min(1).max(200).describe("The workspace id."),
  action: z
    .string()
    .trim()
    .min(1)
    .max(120)
    .describe("The action name, as workspace_read lists it."),
  inputs: z
    .array(itemInputSchema)
    .min(1)
    .max(MAX_RUN_ITEMS)
    .describe(
      "One input per item, each in the shape of the action's inputSchema; up to 50, run in order.",
    ),
  checks: z.array(checkSchema).max(MAX_RUN_ITEMS).optional(),
  confirmed: z.boolean().optional(),
  confirmationToken: z.string().optional(),
};
const runInputSchema = z.object(runInputShape);

const checkedSchema = z.object({
  kind: z.literal("checked"),
  summary: z.string().optional(),
  prepared: z.literal(true).optional(),
});
const preparedSchema = z.object({
  kind: z.literal("prepared-confirmation"),
  token: z.string(),
  summary: z.string(),
});

type AgentWorkspace = StoredStudioWorkspace & {
  agent: StudioWorkspaceAgentSurface;
};

interface ItemResult {
  item: number;
  status: "done" | "skipped" | "failed";
  output?: unknown;
  message?: string;
}

/**
 * The agent's way into Studio's workspaces: `workspace_read` lists them and
 * reads one's data and actions, `workspace_run` runs one action on a batch
 * after one confirmation. Both act as the caller, through the workspace's own
 * handlers, so its permissions, lifecycle and confirmations hold as in
 * Studio.
 */
export function createWorkspaceAgentTools(
  registry: StudioWorkspaceRegistry,
): Tool[] {
  const confirmations = createConfirmationGate({
    label: "workspace run",
    requestNoun: "the run",
  });

  const readTool: Tool = {
    name: "workspace_read",
    description:
      "Read Studio workspaces without dedicated plugin tools. Prefer a plugin's own list and action tools when available; they are separate from this catalog. Without a workspace, list those you may open and their actions. With one, return its data, its query schema and the actions you may run on it with their input schemas; use workspace_run to act.",
    inputSchema: readInputShape,
    visibility: "trusted",
    sideEffects: "none",
    changesByItself: true,
    outputSchema: z.union([
      z.object({
        workspaces: z.array(
          z.object({
            id: z.string(),
            label: z.string(),
            section: z.string(),
            actions: z.array(z.string()),
          }),
        ),
      }),
      z.looseObject({
        workspace: z.object({ id: z.string(), label: z.string() }),
        actions: z.array(z.looseObject({ name: z.string() })),
        data: z.unknown(),
      }),
    ]),
    handler: async (rawInput, context): Promise<ToolResponse> => {
      const actor = agentActorOf(context);
      const input = readInputSchema.safeParse(rawInput);
      if (!input.success) {
        return { success: false, error: "Invalid workspace read" };
      }
      if (input.data.workspace === undefined) {
        const workspaces = await registry.listForAgent(actor);
        return {
          success: true,
          data: {
            workspaces: workspaces.map((workspace) => ({
              id: workspace.id,
              label: workspace.label,
              section: workspace.section ?? "brain",
              actions: actionsFor(workspace, actor).map(
                (action) => action.name,
              ),
            })),
          },
        };
      }
      const workspace = await admittedWorkspace(
        registry,
        input.data.workspace,
        actor,
      );
      if (!workspace) {
        return unknownWorkspace(
          input.data.workspace,
          await registry.listForAgent(actor),
        );
      }
      try {
        const data = await workspace.agent.dataProvider(
          actor,
          input.data.query ?? {},
          context.signal,
        );
        if (JSON.stringify(data).length > MAX_READ_CHARACTERS) {
          return {
            success: false,
            error: `${workspace.label} holds too much to read at once; narrow it with a query.`,
          };
        }
        return {
          success: true,
          data: {
            workspace: { id: workspace.id, label: workspace.label },
            ...(workspace.agent.querySchema
              ? { querySchema: workspace.agent.querySchema }
              : {}),
            actions: actionsFor(workspace, actor),
            data,
          },
        };
      } catch (error) {
        return { success: false, error: publicMessage(error, context) };
      }
    },
  };

  const runTool: Tool = {
    name: "workspace_run",
    description:
      "Run one action of a Studio workspace on up to 50 items, as workspace_read lists it, with one confirmation for the whole batch. Each item runs through the workspace's own action, under its permissions and lifecycle; an item that fails does not stop the rest.",
    inputSchema: runInputShape,
    visibility: "trusted",
    sideEffects: "writes",
    keepsToPlace: true,
    outputSchema: z.object({
      done: z.number(),
      skipped: z.number(),
      failed: z.number(),
      results: z.array(z.looseObject({ item: z.number(), status: z.string() })),
    }),
    handler: async (rawInput, context): Promise<ToolResponse> => {
      const input = runInputSchema.safeParse(rawInput);
      if (!input.success) {
        return { success: false, error: "Invalid workspace run" };
      }
      // An action the place may not see runs as the asker, reporting only
      // whether it ran.
      const placeActor = agentActorOf(context);
      const workspaceHere = await admittedWorkspace(
        registry,
        input.data.workspace,
        placeActor,
      );
      const runsHere =
        workspaceHere !== undefined &&
        actionsFor(workspaceHere, placeActor).some(
          (action) => action.name === input.data.action,
        );
      return runsHere
        ? run(rawInput, input.data, context)
        : runAtPlaceLevel(actingPermissionLevel(context), context, (given) =>
            run(rawInput, input.data, given),
          );
    },
  };

  const run = async (
    rawInput: unknown,
    input: z.output<typeof runInputSchema>,
    context: ToolContext,
  ): Promise<ToolResponse> => {
    const actor = agentActorOf(context);
    const workspace = await admittedWorkspace(registry, input.workspace, actor);
    if (!workspace) {
      return unknownWorkspace(
        input.workspace,
        await registry.listForAgent(actor),
      );
    }
    const action = actionsFor(workspace, actor).find(
      (candidate) => candidate.name === input.action,
    );
    const handle = workspace.actionHandler;
    if (!action || !handle) {
      return {
        success: false,
        error: `${workspace.label} has no action ${input.action}`,
      };
    }
    const target: RunTarget = {
      workspaceId: workspace.id,
      workspaceLabel: workspace.label,
      action,
      context,
      call: (request) =>
        handle({ actionId: action.name, ...request }, actor, context.signal),
    };
    if (input.confirmationToken === undefined) {
      return proposeRun(target, input.inputs, confirmations);
    }
    const refused = confirmations.validateConfirmed(
      input.confirmationToken,
      rawInput,
    );
    if (refused) return refused;
    return runConfirmed(target, input.inputs, input.checks ?? []);
  };

  return [readTool, runTool];
}

/** One action of one workspace, called as the caller. */
interface RunTarget {
  readonly workspaceId: string;
  readonly workspaceLabel: string;
  readonly action: StudioWorkspaceAgentAction;
  readonly context: ToolContext;
  readonly call: (request: Record<string, unknown>) => Promise<unknown>;
}

type ItemCheck = z.output<typeof checkSchema>;

/**
 * Every item checked without running, then one confirmation for the batch:
 * what each item means, in its source's words where it has them.
 */
async function proposeRun(
  target: RunTarget,
  inputs: Record<string, unknown>[],
  confirmations: ConfirmationGate,
): Promise<ToolResponse> {
  const checks: ItemCheck[] = [];
  for (const [index, item] of inputs.entries()) {
    try {
      const checked = checkedSchema.parse(
        await target.call({ input: item, mode: "check" }),
      );
      checks.push({
        ...(checked.summary ? { summary: checked.summary } : {}),
        ...(checked.prepared ? { prepared: true as const } : {}),
      });
    } catch (error) {
      return {
        success: false,
        error: `Item ${index + 1}: ${publicMessage(error, target.context)}. Nothing ran.`,
      };
    }
  }
  // One item of an action Studio runs in one click runs as it does there; a
  // batch, or an action that confirms in Studio, asks first.
  const [only] = checks;
  if (
    inputs.length === 1 &&
    only?.prepared !== true &&
    target.action.confirmation === "none" &&
    target.action.destructive !== true
  ) {
    return runConfirmed(target, inputs, checks);
  }
  const { action, workspaceLabel } = target;
  const count = `${inputs.length} ${inputs.length === 1 ? "item" : "items"}`;
  return {
    needsConfirmation: true,
    toolName: "workspace_run",
    summary: [
      `${action.label} — ${count} in ${workspaceLabel}?`,
      action.confirmationMessage,
    ]
      .filter(Boolean)
      .join(" "),
    completionSummary: `${action.label} — ${count} in ${workspaceLabel}.`,
    preview: inputs
      .map(
        (item, index) =>
          `${index + 1}. ${lineOf(checks[index]?.summary ?? `${action.label}: ${JSON.stringify(item)}`)}`,
      )
      .join("\n"),
    args: confirmations.buildArgs((confirmationToken) => ({
      workspace: target.workspaceId,
      action: action.name,
      inputs,
      checks,
      confirmed: true,
      confirmationToken,
    })),
  };
}

/** The confirmed batch, in order: a failed item does not stop the rest. */
async function runConfirmed(
  target: RunTarget,
  inputs: Record<string, unknown>[],
  checks: ItemCheck[],
): Promise<ToolResponse> {
  const results: ItemResult[] = [];
  for (const [index, item] of inputs.entries()) {
    results.push(await runItem(target, index + 1, item, checks[index]));
  }
  const count = (status: ItemResult["status"]): number =>
    results.filter((result) => result.status === status).length;
  return {
    success: true,
    completionDetail: tallyOf(results),
    data: {
      done: count("done"),
      skipped: count("skipped"),
      failed: count("failed"),
      results,
    },
  };
}

/** What ran, then each item that did not, with why. */
function tallyOf(results: readonly ItemResult[]): string {
  const tally = (["done", "skipped", "failed"] as const)
    .map(
      (status) =>
        [status, results.filter((r) => r.status === status).length] as const,
    )
    .filter(([, n]) => n > 0)
    .map(([status, n]) => `${n} ${status}`)
    .join(", ");
  const notDone = results.flatMap((result) =>
    result.status === "done" ? [] : [`Item ${result.item}: ${result.message}`],
  );
  return [`${tally}.`, ...notDone].join("\n");
}

/**
 * One item. One that needs a prepared confirmation is prepared again and
 * runs only while its source still describes it as it was confirmed.
 */
async function runItem(
  target: RunTarget,
  item: number,
  input: Record<string, unknown>,
  check: ItemCheck | undefined,
): Promise<ItemResult> {
  try {
    if (!check?.prepared) {
      return { item, status: "done", output: await target.call({ input }) };
    }
    const prepared = preparedSchema.parse(
      await target.call({ input, mode: "prepare" }),
    );
    if (prepared.summary !== check.summary) {
      return {
        item,
        status: "skipped",
        message: `Changed since you confirmed: ${lineOf(prepared.summary)}`,
      };
    }
    return {
      item,
      status: "done",
      output: await target.call({ input, confirmationToken: prepared.token }),
    };
  } catch (error) {
    return {
      item,
      status: "failed",
      message: publicMessage(error, target.context),
    };
  }
}

/**
 * The caller as a workspace knows its operator, acting through the agent at
 * the permission the brain gives them, as every other tool does: a person,
 * or a caller with no account, such as a chat speaker or a local operator.
 */
function agentActorOf(context: ToolContext): StudioWorkspaceActor {
  const permission = context.userPermissionLevel ?? "public";
  return {
    interfaceType: "agent",
    // A person by their account; a caller with none, such as a chat speaker
    // or a local operator, by the key the brain knows them by.
    userId:
      context.actor.kind === "user"
        ? context.actor.userId
        : actorRefKey(context.actor),
    ...(context.displayName ? { displayName: context.displayName } : {}),
    actor: context.actor,
    userPermissionLevel: permission,
    ...(context.actorPermissionLevel && {
      actorPermissionLevel: context.actorPermissionLevel,
    }),
    visibilityScope: permissionToVisibilityScope(permission),
    isAnchor: context.isAnchor ?? false,
    ...conversationOf(context),
  };
}

/** The conversation the agent was asked in, when the call carries one. */
function conversationOf(
  context: ToolContext,
): Pick<StudioWorkspaceActor, "conversation"> {
  const { conversationId, channelId, channelName, interfaceType } = context;
  if (!conversationId || !channelId) return {};
  return {
    conversation: {
      conversationId,
      interfaceType,
      channelId,
      ...(channelName ? { channelName } : {}),
    },
  };
}

async function admittedWorkspace(
  registry: StudioWorkspaceRegistry,
  id: string,
  actor: StudioWorkspaceActor,
): Promise<AgentWorkspace | undefined> {
  const workspace = registry.get(id);
  if (!workspace?.agent) return undefined;
  if (!(await workspace.accessHandler(actor))) return undefined;
  return { ...workspace, agent: workspace.agent };
}

/** The actions a caller may run, at the permission each asks. */
function actionsFor(
  workspace: AgentWorkspace,
  actor: StudioWorkspaceActor,
): StudioWorkspaceAgentAction[] {
  return workspace.agent.actions.filter(
    (action) =>
      PERMISSION_RANK[actor.userPermissionLevel] >=
      PERMISSION_RANK[action.permission ?? "trusted"],
  );
}

/**
 * A workspace the caller may not open is not told apart from none. The ones
 * they may open are named, so an agent that guessed an id or used a label
 * can read the one it meant.
 */
function unknownWorkspace(
  id: string,
  open: readonly { id: string; label: string }[],
): ToolResponse {
  const known =
    open.length === 0
      ? "You may open no workspaces."
      : `Workspaces you may open: ${open
          .map((workspace) => `${workspace.id} (${workspace.label})`)
          .join(", ")}.`;
  return { success: false, error: `Unknown workspace: ${id}. ${known}` };
}

/** A failure in its public form; the diagnostic stays in the brain's log. */
function publicMessage(error: unknown, context: ToolContext): string {
  return toSdkError(
    error,
    context.signal?.aborted ? "cancelled" : "handler_failed",
  ).toJSON().message;
}

function lineOf(text: string): string {
  const flat = text.replace(/\s+/g, " ").trim();
  return flat.length > MAX_LINE_CHARACTERS
    ? `${flat.slice(0, MAX_LINE_CHARACTERS - 1)}…`
    : flat;
}
