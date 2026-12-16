import { toSdkError } from "@brains/contracts";
import {
  actionCounts,
  actionPreview,
  PermissionService,
  serviceOperationsOf,
  type ActionDefinition,
  type ActionItemResult,
  type BoundServiceOperation,
  type Plugin,
  type ReadDefinition,
  type UserPermissionLevel,
} from "@brains/plugins";
import type { z } from "@brains/utils/zod";
import { createCliOperatorContext } from "../cli-operator";

/** Public metadata only. A member means the operation shares its agent tool. */
export interface TestOperation {
  readonly pluginId: string;
  readonly operation: string;
  readonly kind: "read" | "action";
  readonly description: string;
  readonly permission: UserPermissionLevel;
  readonly tool: string;
  readonly member?: string;
  /** Single-item policy. Every multi-item action requires confirmation. */
  readonly confirmation:
    "none" | "batch-only" | "static" | "prepared" | "destructive";
  readonly destructive: boolean;
}

type ReferenceKeys = "kind" | "name" | "input" | "output";
type ReadReference = Pick<ReadDefinition, ReferenceKeys>;
type ActionReference = Pick<ActionDefinition, ReferenceKeys>;
interface CallOptions {
  readonly level?: UserPermissionLevel;
  /** Disambiguate an operation definition bound by more than one service. */
  readonly pluginId?: string;
  readonly signal?: AbortSignal;
}
interface Failure {
  readonly success: false;
  readonly code: string;
  readonly error: string;
}
type Result<T> = { readonly success: true; readonly data: T } | Failure;
type Completion<T> = Result<{
  readonly done: number;
  readonly skipped: number;
  readonly failed: number;
  readonly results: readonly ActionItemResult<T>[];
}>;

/** The approval is opaque. Neither method accepts a replacement caller or batch. */
export type TestActionResult<T = unknown> =
  | Completion<T>
  | {
      readonly needsConfirmation: true;
      readonly summary: string;
      readonly preview: string;
      approve(): Promise<Completion<T>>;
      /** True only when this consumed a live proposal. */
      reject(): boolean;
    };

export interface TestOperations {
  operations(level: UserPermissionLevel): readonly TestOperation[];
  read<T extends ReadReference>(
    definition: T,
    input: z.input<T["input"]>,
    options?: CallOptions,
  ): Promise<Result<z.output<T["output"]>>>;
  action<T extends ActionReference>(
    definition: T,
    input: z.input<T["input"]> | readonly z.input<T["input"]>[],
    options?: CallOptions,
  ): Promise<TestActionResult<z.output<T["output"]>>>;
}

function describe(entry: BoundServiceOperation): TestOperation {
  const { pluginId, kind, operation } = entry;
  const { definition, agentRoute } = operation;
  const action =
    entry.kind === "action" ? entry.operation.definition : undefined;
  return {
    pluginId,
    kind,
    operation: definition.name,
    description: definition.description,
    permission: definition.permission,
    tool: agentRoute?.tool ?? `${pluginId}_${action ? "act" : definition.name}`,
    ...(agentRoute && { member: agentRoute.member }),
    confirmation: action
      ? (action.confirmation?.kind ??
        (action.destructive ? "destructive" : "batch-only"))
      : "none",
    destructive: !!action?.destructive,
  };
}

function failure(error: unknown): Failure {
  const { code, message } = toSdkError(error).toJSON();
  return { success: false, code, error: message };
}

export function createTestOperations(
  plugins: readonly Plugin[],
): TestOperations {
  const entries = (): BoundServiceOperation[] =>
    plugins.flatMap(serviceOperationsOf);
  function resolve(
    reference: ReadReference | ActionReference,
    pluginId?: string,
  ): BoundServiceOperation {
    const matches = entries().filter(
      (entry) =>
        Object.is(entry.operation.definition, reference) &&
        (pluginId === undefined || pluginId === entry.pluginId),
    );
    const [match] = matches;
    if (!match)
      throw new Error(
        `No registered operation for "${reference.name}"${pluginId ? ` in ${pluginId}` : ""}; pass the exact definition bound in operations`,
      );
    if (matches.length > 1)
      throw new Error(
        `Multiple services bind "${reference.name}"; specify pluginId: ${matches.map((entry) => entry.pluginId).join(", ")}`,
      );
    return match;
  }

  function read<T extends ReadReference>(
    definition: T,
    input: z.input<T["input"]>,
    options?: CallOptions,
  ): Promise<Result<z.output<T["output"]>>>;
  async function read(
    definition: ReadReference,
    input: unknown,
    options: CallOptions = {},
  ): Promise<Result<unknown>> {
    const entry = resolve(definition, options.pluginId);
    if (entry.kind !== "read")
      throw new Error(`Use action() for "${definition.name}"`);
    try {
      const data = await entry.operation.run(input, {
        ...createCliOperatorContext(options.level),
        ...(options.signal && { signal: options.signal }),
      });
      return { success: true, data };
    } catch (error) {
      return failure(error);
    }
  }

  function action<T extends ActionReference>(
    definition: T,
    input: z.input<T["input"]> | readonly z.input<T["input"]>[],
    options?: CallOptions,
  ): Promise<TestActionResult<z.output<T["output"]>>>;
  async function action(
    definition: ActionReference,
    input: unknown,
    options: CallOptions = {},
  ): Promise<TestActionResult> {
    const entry = resolve(definition, options.pluginId);
    if (entry.kind !== "action")
      throw new Error(`Use read() for "${definition.name}"`);
    const { operation } = entry;
    const call = {
      ...createCliOperatorContext(options.level),
      ...(options.signal && { signal: options.signal }),
    };
    const items = Array.isArray(input) ? input : [input];
    try {
      const outcome = await operation.run({ items }, call);
      if (outcome.kind === "completed") return completion(outcome.results);
      const { summary, preview } = actionPreview(definition.name, outcome);
      return {
        needsConfirmation: true,
        summary,
        preview,
        reject: () => operation.reject(outcome, call),
        async approve(): Promise<Completion<unknown>> {
          try {
            const approved = await operation.run(
              { items: outcome.items, confirmationToken: outcome.token },
              call,
            );
            if (approved.kind !== "completed")
              throw new Error("Expected a completed action");
            return completion(approved.results);
          } catch (error) {
            return failure(error);
          }
        },
      };
    } catch (error) {
      return failure(error);
    }
  }

  return {
    read,
    action,
    operations(level): TestOperation[] {
      return entries()
        .filter(({ operation }) =>
          PermissionService.hasPermission(
            level,
            operation.definition.permission,
          ),
        )
        .map(describe);
    },
  };
}

function completion(results: ActionItemResult[]): Completion<unknown> {
  return { success: true, data: { ...actionCounts(results), results } };
}
