import {
  SDK_ERROR_MESSAGE_MAX_LENGTH,
  SdkError,
  actorRefKey,
  toSdkError,
} from "@brains/contracts";
import type { Tool, ToolContext, ToolResponse } from "@brains/mcp-service";
import type { UserPermissionLevel } from "@brains/templates";
import { formatZodIssues } from "@brains/utils/zod-issues";
import { z } from "@brains/utils/zod";
import {
  getActionExecutor,
  type AnyActionDefinition,
  type BoundAction,
} from "../operator/action-definition-contract";
import type { AnyEntityDefinition } from "../entity/entity-definition-contract";
import type { AnyAccountSettingsDefinition } from "../operator/account-settings-definition-contract";
import { meetsPermission } from "../operator/contract-assertions";
import { lifecycleStepRefusal } from "../operator/entity-lifecycle";
import type { PreparedConfirmationStore } from "../operator/prepared-confirmation-store";
import type { WorkspaceActionContext } from "../operator/workspace-action-definition-contract";

/** The most items one call takes. */
const MAX_ITEMS = 50;
/** How much of one item a confirmation line shows. */
const MAX_LINE_CHARACTERS = 200;

const preparedSchema = z.object({
  summary: z.string().trim().min(1).max(500),
  revision: z.string().trim().min(1).max(500),
});
const revisionsSchema = z.array(z.string().nullable());
const jsonItemsSchema = z.array(z.json());

/** What one call runs as: the caller's operator context and writes. */
export type ActionRunContext<
  C,
  S extends object,
  A extends AnyAccountSettingsDefinition | undefined,
  O extends AnyEntityDefinition,
> = Omit<WorkspaceActionContext<C, S, A, O, unknown>, "input" | "confirmed">;

interface ItemResult {
  item: number;
  status: "done" | "skipped" | "failed";
  output?: unknown;
  message?: string;
}

/** How the act tool reaches its plugin: who it is and how a call runs. */
export interface ActToolHost<
  C,
  S extends object,
  A extends AnyAccountSettingsDefinition | undefined,
  O extends AnyEntityDefinition,
> {
  readonly publicId: string;
  readonly bindings: readonly Bound<C, S, A, O>[];
  readonly confirmations: PreparedConfirmationStore;
  /** The plugin's shutdown: a call it ends answers cancelled. */
  readonly shutdownSignal: AbortSignal;
  /** The caller's context for this call, its writes ended by `signal`. */
  contextFor(
    toolContext: ToolContext,
    signal: AbortSignal,
  ): Promise<ActionRunContext<C, S, A, O>>;
  /** An entry as the caller sees it, for the lifecycle step an action takes. */
  entryOf(
    toolContext: ToolContext,
    entityType: string,
    id: string,
  ): Promise<{ readonly metadata: Record<string, unknown> } | null>;
  /** Runs `work` as the call it serves, as every tool of the plugin does. */
  runAs<T>(toolContext: ToolContext, work: () => Promise<T>): Promise<T>;
  readonly logger: { debug(message: string, data?: unknown): void };
}

/**
 * The package's actions as the agent's one tool, `<package id>_act`: one
 * action on one to fifty items, checked whole before anything runs, with one
 * confirmation for the batch, then run in order as the caller.
 */
export function createActTool<
  C,
  S extends object,
  A extends AnyAccountSettingsDefinition | undefined,
  O extends AnyEntityDefinition,
>(host: ActToolHost<C, S, A, O>): Tool | undefined {
  const { bindings, publicId } = host;
  if (bindings.length === 0) return undefined;
  const name = `${publicId}_act`;
  const byName = new Map(
    bindings.map((binding) => [binding.definition.name, binding]),
  );
  if (byName.size !== bindings.length) {
    throw new Error(`Service "${publicId}" declares an action more than once`);
  }
  const lowest = bindings
    .map((binding) => binding.definition.permission)
    .reduce((low, permission) =>
      meetsPermission(low, permission) ? permission : low,
    );

  return {
    name,
    description: describe(bindings),
    inputSchema: inputShape(bindings),
    inputSchemaFor: (level): Tool["inputSchema"] | undefined => {
      const permitted = bindings.filter((binding) =>
        meetsPermission(level, binding.definition.permission),
      );
      return permitted.length > 0 ? inputShape(permitted) : undefined;
    },
    visibility: lowest,
    sideEffects: "writes",
    outputSchema: z.object({
      done: z.number(),
      skipped: z.number(),
      failed: z.number(),
      results: z.array(z.looseObject({ item: z.number(), status: z.string() })),
    }),
    handler: async (rawInput, toolContext): Promise<ToolResponse> => {
      const signal = AbortSignal.any(
        [toolContext.signal, host.shutdownSignal].filter(
          (entry): entry is AbortSignal => entry !== undefined,
        ),
      );
      try {
        if (signal.aborted) throw new SdkError("cancelled");
        const call = parseCall(rawInput, byName, toolContext, host);
        return await host.runAs(toolContext, async () => {
          const context = await host.contextFor(toolContext, signal);
          return call.confirmationToken === undefined
            ? propose(host, name, call, context)
            : runConfirmed(host, call, context, signal);
        });
      } catch (error) {
        const failure = toSdkError(
          signal.aborted ? new SdkError("cancelled", { cause: error }) : error,
          "invalid_input",
        ).toJSON();
        host.logger.debug("Declared action failed", {
          tool: name,
          code: failure.code,
        });
        return { success: false, error: failure.message, code: failure.code };
      }
    },
  };
}

/** An action bound to the package, as the act tool runs it. */
type Bound<
  C,
  S extends object,
  A extends AnyAccountSettingsDefinition | undefined,
  O extends AnyEntityDefinition,
> = BoundAction<AnyActionDefinition, C, S, A, O>;

/** One item's input, as its action parsed it. */
type ActionItem = Record<string, unknown>;

interface ActCall<
  C,
  S extends object,
  A extends AnyAccountSettingsDefinition | undefined,
  O extends AnyEntityDefinition,
> {
  readonly binding: Bound<C, S, A, O>;
  readonly items: readonly ActionItem[];
  /** The items as sent, which the confirmation is bound to. */
  readonly sent: z.output<typeof jsonItemsSchema>;
  readonly callerId: string;
  readonly confirmationToken: string | undefined;
  /** Refuses an item whose entry's lifecycle state does not allow the step. */
  readonly checkStep: (input: ActionItem) => Promise<void>;
}

/**
 * The call, admitted: an action the caller may run now, whatever they were
 * offered, and every item in its input. Any refusal runs nothing.
 */
function parseCall<
  C,
  S extends object,
  A extends AnyAccountSettingsDefinition | undefined,
  O extends AnyEntityDefinition,
>(
  rawInput: unknown,
  byName: ReadonlyMap<string, Bound<C, S, A, O>>,
  toolContext: ToolContext,
  host: Pick<ActToolHost<C, S, A, O>, "entryOf">,
): ActCall<C, S, A, O> {
  const envelope = z
    .object({
      action: z.string(),
      items: z.array(z.unknown()).min(1).max(MAX_ITEMS),
      confirmed: z.boolean().optional(),
      confirmationToken: z.string().optional(),
    })
    .safeParse(rawInput);
  if (!envelope.success) {
    throw new SdkError("invalid_input", {
      publicMessage: formatZodIssues(envelope.error, {
        maxLength: SDK_ERROR_MESSAGE_MAX_LENGTH,
      }),
    });
  }
  const binding = byName.get(envelope.data.action);
  if (!binding) {
    throw new SdkError("invalid_input", {
      publicMessage: `There is no action ${envelope.data.action}`,
    });
  }
  const { definition } = binding;
  const granted: UserPermissionLevel =
    toolContext.userPermissionLevel ?? "public";
  if (!meetsPermission(granted, definition.permission)) {
    throw new SdkError("permission_denied", {
      publicMessage: `${definition.name} needs ${definition.permission} permission`,
    });
  }
  const sent = jsonItemsSchema.safeParse(envelope.data.items);
  if (!sent.success) {
    throw new SdkError("invalid_input", {
      publicMessage: "Items must be JSON",
    });
  }
  const items = envelope.data.items.map((item, index) => {
    const parsed = definition.input.safeParse(item);
    if (!parsed.success) {
      throw new SdkError("invalid_input", {
        publicMessage: `Item ${index + 1}: ${formatZodIssues(parsed.error, {
          maxLength: SDK_ERROR_MESSAGE_MAX_LENGTH - 20,
        })}. Nothing ran.`,
      });
    }
    return parsed.data;
  });
  return {
    binding,
    items,
    sent: sent.data,
    callerId: actorRefKey(toolContext.actor),
    confirmationToken: envelope.data.confirmationToken,
    checkStep: async (input): Promise<void> => {
      const { lifecycle } = definition;
      if (!lifecycle) return;
      const refusal = await lifecycleStepRefusal(
        lifecycle,
        definition.name,
        input,
        (entityType, id) => host.entryOf(toolContext, entityType, id),
      );
      if (refusal) {
        throw new SdkError(refusal.code, {
          publicMessage: refusal.publicMessage,
        });
      }
    },
  };
}

/**
 * Every item prepared without running, then one confirmation for the batch,
 * bound to the caller, the action, the items in order and what each was.
 */
async function propose<
  C,
  S extends object,
  A extends AnyAccountSettingsDefinition | undefined,
  O extends AnyEntityDefinition,
>(
  host: ActToolHost<C, S, A, O>,
  toolName: string,
  call: ActCall<C, S, A, O>,
  context: ActionRunContext<C, S, A, O>,
): Promise<ToolResponse> {
  const { definition } = call.binding;
  const prepared: (z.output<typeof preparedSchema> | null)[] = [];
  for (const [index, item] of call.items.entries()) {
    try {
      prepared.push(await prepareItem(call, context, item));
    } catch (error) {
      throw new SdkError(toSdkError(error, "handler_failed").code, {
        publicMessage: `Item ${index + 1}: ${publicMessage(error)}. Nothing ran.`,
        cause: error,
      });
    }
  }
  context.signal.throwIfAborted();
  // One item of an action that asks nothing runs at once, as its button
  // does in Studio; a batch, or one that confirms, asks first.
  if (
    call.items.length === 1 &&
    definition.confirmation === undefined &&
    definition.destructive !== true
  ) {
    return runAll(
      call,
      context,
      context.signal,
      prepared.map((entry) => entry?.revision ?? null),
      false,
    );
  }
  const { token } = host.confirmations.issue({
    callerId: call.callerId,
    actionId: definition.name,
    input: call.sent,
    revision: JSON.stringify(prepared.map((entry) => entry?.revision ?? null)),
  });
  const count = `${call.items.length} ${call.items.length === 1 ? "item" : "items"}`;
  return {
    needsConfirmation: true,
    toolName,
    summary: [
      askOf(definition.name, count, prepared),
      definition.confirmation?.kind === "static"
        ? definition.confirmation.message
        : undefined,
    ]
      .filter(Boolean)
      .join(" "),
    completionSummary: describedByItems(prepared)
      ? `${count} acted on.`
      : `${definition.name} · ${count}.`,
    preview: call.sent
      .map(
        (item, index) =>
          `${index + 1}. ${lineOf(prepared[index]?.summary ?? `${definition.name}: ${JSON.stringify(item)}`)}`,
      )
      .join("\n"),
    args: {
      action: definition.name,
      items: call.sent,
      confirmed: true,
      confirmationToken: token,
    },
  };
}

/** Whether every item says, in its own prepared words, what confirming it means. */
function describedByItems(
  prepared: readonly (z.output<typeof preparedSchema> | null)[],
): prepared is readonly z.output<typeof preparedSchema>[] {
  return prepared.every((entry) => entry !== null);
}

/**
 * What the caller is asked: one prepared item in its own words, several by
 * their lines below, and an action that prepares nothing by its name.
 */
function askOf(
  action: string,
  count: string,
  prepared: readonly (z.output<typeof preparedSchema> | null)[],
): string {
  if (!describedByItems(prepared)) return `${action} · ${count}?`;
  const [only] = prepared;
  return prepared.length === 1 && only
    ? lineOf(only.summary)
    : `${count}, each as listed?`;
}

/** The confirmed batch, in order: an item that fails does not stop the rest. */
async function runConfirmed<
  C,
  S extends object,
  A extends AnyAccountSettingsDefinition | undefined,
  O extends AnyEntityDefinition,
>(
  host: ActToolHost<C, S, A, O>,
  call: ActCall<C, S, A, O>,
  context: ActionRunContext<C, S, A, O>,
  signal: AbortSignal,
): Promise<ToolResponse> {
  const { definition } = call.binding;
  const redeemed = host.confirmations.redeem(call.confirmationToken, {
    callerId: call.callerId,
    actionId: definition.name,
    input: call.sent,
  });
  const revisions = redeemed
    ? revisionsSchema.safeParse(JSON.parse(redeemed.revision))
    : undefined;
  if (!revisions?.success || revisions.data.length !== call.items.length) {
    throw new SdkError("conflict", {
      publicMessage: "The confirmation is no longer current; confirm again",
    });
  }
  return runAll(call, context, signal, revisions.data, true);
}

/** Each item in order, held to its revision: one that fails does not stop the rest. */
async function runAll<
  C,
  S extends object,
  A extends AnyAccountSettingsDefinition | undefined,
  O extends AnyEntityDefinition,
>(
  call: ActCall<C, S, A, O>,
  context: ActionRunContext<C, S, A, O>,
  signal: AbortSignal,
  revisions: readonly (string | null)[],
  confirmed: boolean,
): Promise<ToolResponse> {
  const results: ItemResult[] = [];
  for (const [index, item] of call.items.entries()) {
    const number = index + 1;
    if (signal.aborted) {
      results.push({ item: number, status: "skipped", message: "Cancelled" });
      continue;
    }
    results.push(
      await runItem(call, context, number, item, revisions[index], confirmed),
    );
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

/**
 * One item. A prepared action is prepared again, and runs only while it
 * still prepares as it was confirmed.
 */
async function runItem<
  C,
  S extends object,
  A extends AnyAccountSettingsDefinition | undefined,
  O extends AnyEntityDefinition,
>(
  call: ActCall<C, S, A, O>,
  context: ActionRunContext<C, S, A, O>,
  item: number,
  input: ActionItem,
  revision: string | null | undefined,
  confirmed: boolean,
): Promise<ItemResult> {
  const { binding } = call;
  let current: z.output<typeof preparedSchema> | null;
  try {
    current = await prepareItem(call, context, input);
  } catch (error) {
    return { item, status: "skipped", message: publicMessage(error) };
  }
  if ((current?.revision ?? null) !== (revision ?? null)) {
    return {
      item,
      status: "skipped",
      message: `Changed since you confirmed: ${lineOf(current?.summary ?? "")}`,
    };
  }
  try {
    const raw = await getActionExecutor(binding).execute({
      ...context,
      input,
      confirmed,
    });
    context.signal.throwIfAborted();
    return {
      item,
      status: "done",
      output: binding.definition.output.parse(raw),
    };
  } catch (error) {
    return { item, status: "failed", message: publicMessage(error) };
  }
}

async function prepareItem<
  C,
  S extends object,
  A extends AnyAccountSettingsDefinition | undefined,
  O extends AnyEntityDefinition,
>(
  call: ActCall<C, S, A, O>,
  context: ActionRunContext<C, S, A, O>,
  input: ActionItem,
): Promise<z.output<typeof preparedSchema> | null> {
  await call.checkStep(input);
  context.signal.throwIfAborted();
  const prepare = getActionExecutor(call.binding).prepare;
  if (!prepare) return null;
  const prepared = preparedSchema.parse(await prepare({ ...context, input }));
  context.signal.throwIfAborted();
  return prepared;
}

/** The tool's input, offering these actions. */
function inputShape(
  bindings: readonly { readonly definition: AnyActionDefinition }[],
): Tool["inputSchema"] {
  const [first, ...rest] = bindings.map((binding) => binding.definition);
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
      .max(MAX_ITEMS)
      .describe(
        "One input per item, in the action's input shape; up to 50, run in order after one confirmation.",
      ),
    confirmed: z.boolean().optional(),
    confirmationToken: z.string().optional(),
  };
}

function describe(
  bindings: readonly { readonly definition: AnyActionDefinition }[],
): string {
  return [
    "Run one action on 1 to 50 items, with one confirmation for the batch. Each item runs as you, through the action's own checks; an item that fails does not stop the rest. Actions:",
    ...bindings.map(
      ({ definition }: { definition: AnyActionDefinition }) =>
        `- ${definition.name}: ${definition.description}`,
    ),
  ].join("\n");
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

function publicMessage(error: unknown): string {
  return toSdkError(error, "handler_failed").toJSON().message;
}

function lineOf(text: string): string {
  const line = text.replace(/\s+/g, " ").trim();
  return line.length > MAX_LINE_CHARACTERS
    ? `${line.slice(0, MAX_LINE_CHARACTERS - 1)}…`
    : line;
}
