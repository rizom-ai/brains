import {
  SDK_ERROR_MESSAGE_MAX_LENGTH,
  SdkError,
  toSdkError,
} from "@brains/contracts";
import {
  runAtPlaceLevel,
  type Tool,
  type ToolResponse,
} from "@brains/mcp-service";
import type { UserPermissionLevel } from "@brains/templates";
import { isPlainRecord } from "@brains/utils/predicates";
import { formatZodIssues } from "@brains/utils/zod-issues";
import { z } from "@brains/utils/zod";
import {
  MAX_ACTION_ITEMS,
  type ActionItemResult,
  type ActionOperation,
  type ActionOutcome,
  type ActionProposal,
} from "../contracts/operation";
import { meetsPermission } from "../operator/contract-assertions";
import { actionSummaryLine } from "./action-operation";

// Only read routing fields here. The chosen operation validates each original
// item, not the union used to advertise all the package's actions.
const envelope = z.object({
  action: z.string(),
  items: z.unknown(),
  confirmed: z.boolean().optional(),
  confirmationToken: z.string().optional(),
});

/** One agent and direct MCP tool for a package's already-bound actions. */
export function createActTool(
  name: string,
  operations: readonly ActionOperation[],
  agentOperations: readonly ActionOperation[] = operations,
  prefix = "",
): Tool | undefined {
  if (!operations.length) return undefined;
  const byName = new Map(
    operations.map((operation) => [operation.definition.name, operation]),
  );
  const lowest = operations
    .map(({ definition }) => definition.permission)
    .reduce((low, permission) =>
      meetsPermission(low, permission) ? permission : low,
    );
  const permittedAt = (level: UserPermissionLevel): ActionOperation[] =>
    operations.filter(({ definition }) =>
      meetsPermission(level, definition.permission),
    );
  const tool: Tool = {
    name,
    description: prefix + describe(operations),
    descriptionFor: (level) => prefix + describe(permittedAt(level)),
    inputSchema: inputShape(operations),
    inputSchemaFor: (level): Tool["inputSchema"] | undefined => {
      const permitted = permittedAt(level);
      return permitted.length > 0 ? inputShape(permitted) : undefined;
    },
    agentVariant: (level) => {
      const permitted = permittedAt(level).filter((operation) =>
        agentOperations.includes(operation),
      );
      if (!permitted.length) return null;
      const modelInput = batchModelInput(permitted);
      const routed = agentOperations.length !== operations.length;
      const checks = new Map(
        permitted.flatMap(({ definition }) =>
          definition.agentRequest
            ? [[definition.name, definition.agentRequest] as const]
            : [],
        ),
      );
      return {
        handler: agentHandler,
        ...(checks.size && {
          agentRequest: ({ action, items }): string | undefined => {
            const check =
              typeof action === "string" ? checks.get(action) : undefined;
            return typeof check === "function" ? check(items) : check;
          },
        }),
        description: prefix + describe(permitted, routed || !!prefix),
        inputSchema: inputShape(permitted),
        ...(modelInput && { modelInput }),
      };
    },
    visibility: lowest,
    sideEffects: "writes",
    keepsToPlace: true,
    outputSchema: z.object({
      done: z.number(),
      skipped: z.number(),
      failed: z.number(),
      results: z.array(z.looseObject({ item: z.number(), status: z.string() })),
    }),
    handler: (input, call) => handle(input, call, false),
  };
  const agentHandler: Tool["handler"] = (input, call) =>
    handle(input, call, true);
  async function handle(
    rawInput: unknown,
    call: Parameters<Tool["handler"]>[1],
    agent: boolean,
  ): Promise<ToolResponse> {
    try {
      if (call.signal?.aborted) throw new SdkError("cancelled");
      const parsed = envelope.safeParse(rawInput);
      if (!parsed.success) {
        throw new SdkError("invalid_input", {
          publicMessage: formatZodIssues(parsed.error, {
            maxLength: SDK_ERROR_MESSAGE_MAX_LENGTH,
          }),
        });
      }
      const { action, items, confirmationToken } = parsed.data;
      const operation = byName.get(action);
      if (!operation || (agent && !agentOperations.includes(operation))) {
        throw new SdkError("invalid_input", {
          publicMessage: `There is no action ${action}`,
        });
      }
      return await runAtPlaceLevel(
        operation.definition.permission,
        call,
        async (given) =>
          actionResponse(
            name,
            action,
            await operation.run({ items, confirmationToken, agent }, given),
          ),
      );
    } catch (error) {
      const failure = toSdkError(error, "invalid_input").toJSON();
      return { success: false, error: failure.message, code: failure.code };
    }
  }
  return tool;
}

export function actionResponse(
  name: string,
  action: string,
  outcome: ActionOutcome,
): ToolResponse {
  return outcome.kind === "confirmation"
    ? confirmation(name, action, outcome)
    : completion(outcome.results);
}

/** The ordinary items union allows a note in a block batch. For strict models
 * choose the action once, outside the array, so every item has its shape.
 * Actions sharing a schema (often lifecycle steps) need just one branch. */
function batchModelInput(
  operations: readonly ActionOperation[],
): Tool["modelInput"] {
  const groups = new Map<z.ZodObject, string[]>();
  for (const {
    definition: { input, name },
  } of operations) {
    const names = groups.get(input);
    if (names) names.push(name);
    else groups.set(input, [name]);
  }
  if (
    groups.size < 2 ||
    operations.every(
      ({ definition }) => Object.keys(definition.input.shape).length === 0,
    )
  )
    return undefined;
  return {
    preserveInput: true,
    inputSchema: (): Tool["inputSchema"] => {
      const [first, ...rest] = Array.from(groups, ([input, names]) =>
        z.strictObject({
          action: z.enum(names),
          items: z
            .array(input.def.catchall ? input : input.strict())
            .min(1)
            .max(MAX_ACTION_ITEMS),
        }),
      );
      if (!first) throw new Error("No action inputs");
      return { batch: z.discriminatedUnion("action", [first, ...rest]) };
    },
    toToolInput: ({ batch }): Record<string, unknown> => {
      if (!isPlainRecord(batch)) throw new Error("Expected an action batch");
      return batch;
    },
  };
}

function confirmation(
  toolName: string,
  action: string,
  proposal: ActionProposal,
): ToolResponse {
  const { items, token } = proposal;
  return {
    needsConfirmation: true,
    toolName,
    ...actionPreview(action, proposal),
    args: { action, items, confirmed: true, confirmationToken: token },
  };
}

export function actionPreview(
  action: string,
  proposal: ActionProposal,
): {
  summary: string;
  completionSummary: string;
  preview: string;
} {
  const { items, summaries, message } = proposal;
  const count = `${items.length} ${items.length === 1 ? "item" : "items"}`;
  const described = summaries.every((summary) => summary !== null);
  const [only] = summaries;
  const ask = !described
    ? `${action} · ${count}?`
    : items.length === 1 && only
      ? actionSummaryLine(only)
      : `${count}, each as listed?`;
  return {
    summary: message ? `${ask} ${message}` : ask,
    completionSummary: !described
      ? `${action} · ${count}.`
      : items.length === 1 && only
        ? actionSummaryLine(only).replace(/[?？]+$/u, "")
        : `${count} acted on.`,
    preview: items
      .map(
        (item, index) =>
          `${index + 1}. ${actionSummaryLine(summaries[index] ?? `${action}: ${JSON.stringify(item)}`)}`,
      )
      .join("\n"),
  };
}

export function actionCounts(results: readonly ActionItemResult[]): {
  done: number;
  skipped: number;
  failed: number;
} {
  const counts = { done: 0, skipped: 0, failed: 0 };
  for (const { status } of results) counts[status]++;
  return counts;
}

function completion(results: readonly ActionItemResult[]): ToolResponse {
  const counts = actionCounts(results);
  const tally = Object.entries(counts)
    .filter(([, n]) => n > 0)
    .map(([status, n]) => `${n} ${status}`)
    .join(", ");
  const notDone = results.flatMap((result) =>
    result.status === "done" ? [] : [`Item ${result.item}: ${result.message}`],
  );
  return {
    success: true,
    completionDetail: [`${tally}.`, ...notDone].join("\n"),
    data: { ...counts, results },
  };
}

function inputShape(
  operations: readonly ActionOperation[],
): Tool["inputSchema"] {
  const [first, ...rest] = operations.map(({ definition }) => definition);
  if (!first) throw new Error("An act tool offers at least one action");
  const names: [string, ...string[]] = [
    first.name,
    ...rest.map((action) => action.name),
  ];
  const [one, two, ...more] = [first, ...rest].map((action) => action.input);
  const item = one && two ? z.union([one, two, ...more]) : first.input;
  return {
    action: z.enum(names).describe("The action to run, as listed."),
    items: z
      .array(item)
      .min(1)
      .max(MAX_ACTION_ITEMS)
      .describe(
        "One input per item, in the action's input shape; up to 50, run in order after one confirmation.",
      ),
    confirmed: z.boolean().optional(),
    confirmationToken: z.string().optional(),
  };
}

function describe(
  operations: readonly ActionOperation[],
  agent = false,
): string {
  return [
    agent
      ? "One action on 1–50 items. Batches and sensitive changes require confirmation. Actions:"
      : "Run one action on 1 to 50 items, with one confirmation for the batch. Each item runs as you, through the action's own checks; an item that fails does not stop the rest. Actions:",
    ...operations.map(
      ({ definition }) => `- ${definition.name}: ${definition.description}`,
    ),
  ].join("\n");
}
