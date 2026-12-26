import {
  SDK_ERROR_MESSAGE_MAX_LENGTH,
  SdkError,
  actorRefKey,
  toSdkError,
  type JsonValue,
} from "@brains/contracts";
import { truncateText } from "@brains/utils/string-utils";
import { formatZodIssues } from "@brains/utils/zod-issues";
import { z } from "@brains/utils/zod";
import {
  MAX_ACTION_ITEMS,
  type ActionItemResult,
  type ActionOperation,
  type ActionOutcome,
  type OperationCall,
} from "../contracts/operation";
import type { AnyEntityDefinition } from "../entity/entity-definition-contract";
import type { AnyAccountSettingsDefinition } from "../operator/account-settings-definition-contract";
import {
  getActionExecutor,
  type AnyActionDefinition,
  type BoundAction,
} from "../operator/action-definition-contract";
import { meetsPermission } from "../operator/contract-assertions";
import { routeOf } from "../operator/agent-capability";
import {
  lifecycleStateOf,
  lifecycleStepRefusal,
  lifecycleStepWords,
  type EntityLifecycle,
} from "../operator/entity-lifecycle";
import type { PreparedConfirmationStore } from "../operator/prepared-confirmation-store";
import type { WorkspaceActionContext } from "../operator/workspace-action-definition-contract";

const preparedSchema = z.object({
  confirmInChat: z.boolean().optional(),
  summary: z.string().trim().min(1).max(500),
  revision: z.string().trim().min(1).max(500),
});
const revisionsSchema = z.array(z.string().nullable());
const itemsSchema = z.array(z.unknown()).min(1).max(MAX_ACTION_ITEMS);
const jsonItemsSchema = z.array(z.json());
type Prepared = z.output<typeof preparedSchema> | null;
type Item = Record<string, unknown>;

export type ActionRunContext<
  C,
  S extends object,
  A extends AnyAccountSettingsDefinition | undefined,
  O extends AnyEntityDefinition,
> = Omit<WorkspaceActionContext<C, S, A, O, unknown>, "input" | "confirmed">;

/** An entry an action names, with the title people know it by. */
interface ActionEntry {
  readonly title: string;
  readonly metadata: Record<string, unknown>;
}

interface ActionHost<
  C,
  S extends object,
  A extends AnyAccountSettingsDefinition | undefined,
  O extends AnyEntityDefinition,
> {
  readonly publicId: string;
  readonly confirmations: PreparedConfirmationStore;
  readonly shutdownSignal: AbortSignal;
  contextFor(
    call: OperationCall,
    signal: AbortSignal,
  ): Promise<ActionRunContext<C, S, A, O>>;
  entryOf(
    call: OperationCall,
    entityType: string,
    id: string,
  ): Promise<ActionEntry | null>;
  runAs<T>(call: OperationCall, work: () => Promise<T>): Promise<T>;
  readonly logger: { debug(message: string, data?: unknown): void };
}

/** Resolve executors once. Every route gets the same checked operations, not
 * the raw bindings, the confirmation store or a way to bypass preflight. */
export function createActionOperations<
  C,
  S extends object,
  A extends AnyAccountSettingsDefinition | undefined,
  O extends AnyEntityDefinition,
>(
  bindings: readonly BoundAction<AnyActionDefinition, C, S, A, O>[],
  host: ActionHost<C, S, A, O>,
): ActionOperation[] {
  const names = new Set<string>();
  return bindings.map((binding): ActionOperation => {
    const { definition } = binding;
    if (names.has(definition.name)) {
      throw new Error(
        `Service "${host.publicId}" declares an action more than once`,
      );
    }
    names.add(definition.name);
    const executor = getActionExecutor(binding);
    return {
      definition,
      agentRoute: routeOf(binding),
      reject(proposal, call): boolean {
        return !!host.confirmations.redeem(proposal.token, {
          callerId: actorRefKey(call.actor),
          actionId: definition.name,
          input: proposal.items,
        });
      },
      async run(
        { items, confirmationToken, agent = false },
        call,
      ): Promise<ActionOutcome> {
        const signal = call.signal
          ? AbortSignal.any([call.signal, host.shutdownSignal])
          : host.shutdownSignal;
        try {
          signal.throwIfAborted();
          if (
            !meetsPermission(
              call.userPermissionLevel ?? "public",
              definition.permission,
            )
          ) {
            throw new SdkError("permission_denied", {
              publicMessage: `${definition.name} needs ${definition.permission} permission`,
            });
          }
          const parsed = parseItems(items, definition);
          return await host.runAs(call, async () => {
            const context = await host.contextFor(call, signal);
            signal.throwIfAborted();
            return runBatch({
              ...parsed,
              agent,
              definition,
              callerId: actorRefKey(call.actor),
              confirmations: host.confirmations,
              confirmationToken,
              signal,
              async prepare(input): Promise<Prepared> {
                signal.throwIfAborted();
                const { lifecycle } = definition;
                const stepping = new Set<ActionEntry>();
                if (lifecycle) {
                  const refusal = await lifecycleStepRefusal(
                    lifecycle,
                    definition.name,
                    input,
                    async (entityType, id) => {
                      const entry = await host.entryOf(call, entityType, id);
                      if (entry) stepping.add(entry);
                      return entry;
                    },
                  );
                  if (refusal)
                    throw new SdkError(refusal.code, {
                      publicMessage: refusal.publicMessage,
                    });
                }
                signal.throwIfAborted();
                if (!executor.prepare) {
                  const [entry] = stepping;
                  return lifecycle && entry
                    ? preparedStep(lifecycle, definition.name, entry)
                    : null;
                }
                const prepared = preparedSchema.parse(
                  await executor.prepare({ ...context, input }),
                );
                signal.throwIfAborted();
                return prepared;
              },
              async execute(input, confirmed): Promise<unknown> {
                signal.throwIfAborted();
                const output = await executor.execute({
                  ...context,
                  input,
                  confirmed,
                });
                signal.throwIfAborted();
                return definition.output.parse(output);
              },
            });
          });
        } catch (error) {
          const failure = signal.aborted
            ? new SdkError("cancelled", { cause: error })
            : toSdkError(error, "invalid_input");
          host.logger.debug("Declared action failed", {
            operation: definition.name,
            code: failure.code,
          });
          throw failure;
        }
      },
    };
  });
}

/** A step nobody described: which entry, and from where to where. */
function preparedStep(
  lifecycle: EntityLifecycle,
  action: string,
  entry: ActionEntry,
): Prepared {
  const state = lifecycleStateOf(lifecycle, entry.metadata);
  const words = lifecycleStepWords(lifecycle, state, action);
  return words === undefined
    ? null
    : {
        summary: `${truncateText(entry.title, 120)} — ${words}`,
        revision: state,
      };
}

/** Bind approval to original JSON, not values after defaults and transforms. */
function parseItems(
  raw: unknown,
  definition: AnyActionDefinition,
): { sent: JsonValue[]; items: Item[] } {
  const batch = itemsSchema.safeParse(raw);
  if (!batch.success) {
    throw new SdkError("invalid_input", {
      publicMessage: formatZodIssues(batch.error, {
        maxLength: SDK_ERROR_MESSAGE_MAX_LENGTH,
      }),
    });
  }
  const sent = jsonItemsSchema.safeParse(batch.data);
  if (!sent.success)
    throw new SdkError("invalid_input", {
      publicMessage: "Items must be JSON",
    });
  const items = batch.data.map((item, index) => {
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
  return { items, sent: sent.data };
}

interface Batch {
  readonly agent: boolean;
  readonly definition: AnyActionDefinition;
  readonly callerId: string;
  readonly sent: JsonValue[];
  readonly items: readonly Item[];
  readonly confirmations: PreparedConfirmationStore;
  readonly confirmationToken: string | undefined;
  readonly signal: AbortSignal;
  prepare(input: Item): Promise<Prepared>;
  execute(input: Item, confirmed: boolean): Promise<unknown>;
}

/** Check all items before proposing anything. Replay consumes one token for
 * this exact ordered batch, then checks each item against its saved revision. */
async function runBatch(batch: Batch): Promise<ActionOutcome> {
  const { definition, items, confirmations, confirmationToken, signal } = batch;
  const claim = {
    callerId: batch.callerId,
    actionId: definition.name,
    input: batch.sent,
  };
  let revisions: (string | null)[];
  if (confirmationToken !== undefined) {
    const redeemed = confirmations.redeem(confirmationToken, claim);
    const stored = redeemed
      ? revisionsSchema.safeParse(JSON.parse(redeemed.revision))
      : undefined;
    if (!stored?.success || stored.data.length !== items.length) {
      throw new SdkError("conflict", {
        publicMessage: "The confirmation is no longer current; confirm again",
      });
    }
    revisions = stored.data;
  } else {
    const prepared: Prepared[] = [];
    for (const [index, item] of items.entries()) {
      try {
        prepared.push(await batch.prepare(item));
      } catch (error) {
        const failure = toSdkError(error, "handler_failed").toJSON();
        throw new SdkError(failure.code, {
          publicMessage: `Nothing ran${items.length > 1 ? ", for none of the items" : ""}. Item ${index + 1}: ${failure.message.replace(/\.$/, "")}.${items.length > 1 ? " Send the others again without it." : ""}`,
          cause: error,
        });
      }
    }
    signal.throwIfAborted();
    revisions = prepared.map((entry) => entry?.revision ?? null);
    if (
      items.length > 1 ||
      definition.confirmation ||
      definition.destructive ||
      (batch.agent && prepared.some((entry) => entry?.confirmInChat))
    ) {
      const { token } = confirmations.issue({
        ...claim,
        revision: JSON.stringify(revisions),
      });
      return {
        kind: "confirmation",
        token,
        items: batch.sent,
        summaries: prepared.map((entry) => entry?.summary ?? null),
        ...(definition.confirmation?.kind === "static" && {
          message: definition.confirmation.message,
        }),
      };
    }
  }

  const results: ActionItemResult[] = [];
  for (const [index, item] of items.entries()) {
    const number = index + 1;
    if (signal.aborted) {
      results.push({ item: number, status: "skipped", message: "Cancelled" });
      continue;
    }
    results.push(await runItem(batch, number, item, revisions[index] ?? null));
  }
  return { kind: "completed", results };
}

/** A changed or refused item does not prevent another confirmed item running. */
async function runItem(
  batch: Batch,
  item: number,
  input: Item,
  revision: string | null,
): Promise<ActionItemResult> {
  let current: Prepared;
  try {
    current = await batch.prepare(input);
  } catch (error) {
    return {
      item,
      status: "skipped",
      message: toSdkError(error).toJSON().message,
    };
  }
  if ((current?.revision ?? null) !== revision) {
    return {
      item,
      status: "skipped",
      message: `Changed since you confirmed: ${actionSummaryLine(current?.summary ?? "")}`,
    };
  }
  try {
    const output = await batch.execute(
      input,
      batch.confirmationToken !== undefined,
    );
    return { item, status: "done", output };
  } catch (error) {
    return {
      item,
      status: "failed",
      message: toSdkError(error).toJSON().message,
    };
  }
}

/** Bound the public preview and the explanation when that preview changed. */
export function actionSummaryLine(text: string): string {
  const line = text.replace(/\s+/g, " ").trim();
  return line.length > 200 ? `${line.slice(0, 199)}…` : line;
}
