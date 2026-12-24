import type { UserPermissionLevel } from "@brains/templates";
import type { z } from "@brains/utils/zod";
import type { AnyEntityDefinition } from "../entity/entity-definition-contract";
import type { AgentRequest, OperationSignature } from "../contracts/operation";
import { assertIdentifier } from "../package-definition";
import type { AnyAccountSettingsDefinition } from "./account-settings-definition-contract";
import { assertPermission, assertText } from "./contract-assertions";
import {
  entityLifecycleSchema,
  type EntityLifecycle,
  type EntityLifecycleInput,
} from "./entity-lifecycle";
import type {
  OperatorBaseContext,
  OperatorBindingBrand,
  OperatorBindingContext,
  OperatorSchema,
} from "./operator-context-contract";
import type { ReadInputSchema } from "./read-definition-contract";
import {
  defineWorkspaceAction,
  type WorkspaceActionConfirmation,
  type WorkspaceActionContext,
  type WorkspaceActionDefinition,
  type WorkspacePreparedConfirmation,
} from "./workspace-action-definition-contract";

/**
 * What a package lets its callers do, in its own terms: the brain's agent
 * runs it as the caller through `<package id>_act` or a shared capability.
 * A Studio page offers it through `workspaceActionOf`.
 * Its `input` is one item's.
 */
export interface ActionDefinition<
  TName extends string = string,
  TInputSchema extends ReadInputSchema = ReadInputSchema,
  TOutputSchema extends OperatorSchema = OperatorSchema,
> extends OperationSignature<TName, TInputSchema, TOutputSchema> {
  readonly kind: "rizom-action";
  /** An explicit request to check independently before a chat tool runs.
   * Does not change permission, approval, Studio or direct MCP behaviour. */
  readonly agentRequest?: AgentRequest;
  /**
   * What confirming means. The agent confirms every batch; Studio asks as
   * declared. A `conditional` prepared confirmation lets Studio run it
   * without one, and `execute` learns whether one covered the run.
   */
  readonly confirmation?: WorkspaceActionConfirmation | undefined;
  /** The action destroys or revokes something (deletes, cancels, revokes). */
  readonly destructive?: true | undefined;
  /**
   * The lifecycle the action is a step of. Its input names the entry,
   * `{ entityType, entityId }`, and a step the entry's state does not allow
   * is refused before it runs, as Studio refuses it.
   */
  readonly lifecycle?: EntityLifecycle | undefined;
  bind<
    TConfig,
    TState extends object,
    TAccountSettings extends AnyAccountSettingsDefinition | undefined,
    TOwned extends AnyEntityDefinition = never,
  >(
    context: OperatorBindingContext<TConfig, TState, TAccountSettings, TOwned>,
    execute: ActionExecute<
      ActionDefinition<TName, TInputSchema, TOutputSchema>,
      TConfig,
      TState,
      TAccountSettings,
      TOwned
    >,
    prepare?: ActionPrepare<
      ActionDefinition<TName, TInputSchema, TOutputSchema>,
      TConfig,
      TState,
      TAccountSettings
    >,
  ): BoundAction<
    ActionDefinition<TName, TInputSchema, TOutputSchema>,
    TConfig,
    TState,
    TAccountSettings,
    TOwned
  >;
}

export type AnyActionDefinition = ActionDefinition<
  string,
  ReadInputSchema,
  OperatorSchema
>;

export type ActionExecute<
  TDefinition extends AnyActionDefinition,
  TConfig,
  TState extends object,
  TAccountSettings extends AnyAccountSettingsDefinition | undefined,
  TOwned extends AnyEntityDefinition,
> = (
  context: WorkspaceActionContext<
    TConfig,
    TState,
    TAccountSettings,
    TOwned,
    z.output<TDefinition["input"]>
  >,
) => z.input<TDefinition["output"]> | Promise<z.input<TDefinition["output"]>>;

/**
 * What confirming the action on one item means, from current state: a
 * summary the caller confirms and a revision the run is held to. It also
 * refuses an item the action cannot run on, before anything runs.
 */
type PreparedAction = WorkspacePreparedConfirmation & {
  /** Require approval for an agent proposal even when one direct item runs immediately. */
  readonly confirmInChat?: boolean;
};

export type ActionPrepare<
  TDefinition extends AnyActionDefinition,
  TConfig,
  TState extends object,
  TAccountSettings extends AnyAccountSettingsDefinition | undefined,
> = (
  context: OperatorBaseContext<TConfig, TState, TAccountSettings> & {
    readonly input: z.output<TDefinition["input"]>;
  },
) => PreparedAction | Promise<PreparedAction>;

const actionExecutor: unique symbol = Symbol("rizom.action-executor");

interface ActionExecutor<
  TDefinition extends AnyActionDefinition,
  TConfig,
  TState extends object,
  TAccountSettings extends AnyAccountSettingsDefinition | undefined,
  TOwned extends AnyEntityDefinition,
> {
  readonly execute: ActionExecute<
    TDefinition,
    TConfig,
    TState,
    TAccountSettings,
    TOwned
  >;
  readonly prepare?:
    ActionPrepare<TDefinition, TConfig, TState, TAccountSettings> | undefined;
}

export type BoundAction<
  TDefinition extends AnyActionDefinition = AnyActionDefinition,
  TConfig = unknown,
  TState extends object = object,
  TAccountSettings extends AnyAccountSettingsDefinition | undefined =
    AnyAccountSettingsDefinition | undefined,
  TOwned extends AnyEntityDefinition = never,
> = {
  readonly kind: "rizom-action-binding";
  readonly definition: TDefinition;
  readonly [actionExecutor]?:
    | ActionExecutor<TDefinition, TConfig, TState, TAccountSettings, TOwned>
    | undefined;
} & OperatorBindingBrand<TConfig, TState, TAccountSettings>;

export function getActionExecutor<
  TDefinition extends AnyActionDefinition,
  TConfig,
  TState extends object,
  TAccountSettings extends AnyAccountSettingsDefinition | undefined,
  TOwned extends AnyEntityDefinition,
>(
  binding: BoundAction<TDefinition, TConfig, TState, TAccountSettings, TOwned>,
): ActionExecutor<TDefinition, TConfig, TState, TAccountSettings, TOwned> {
  const executor = binding[actionExecutor];
  if (!executor) {
    throw new Error(
      `Action "${binding.definition.name}" was not bound by defineAction().bind()`,
    );
  }
  return executor;
}

export function isBoundAction(binding: {
  readonly kind: string;
}): binding is BoundAction {
  return binding.kind === "rizom-action-binding";
}

export function defineAction<
  const TName extends string,
  TInputSchema extends ReadInputSchema,
  TOutputSchema extends OperatorSchema,
>(definition: {
  readonly name: TName;
  readonly description: string;
  readonly permission: UserPermissionLevel;
  readonly agentRequest?: AgentRequest;
  readonly confirmation?: WorkspaceActionConfirmation | undefined;
  readonly destructive?: true | undefined;
  readonly lifecycle?: EntityLifecycleInput | undefined;
  readonly input: TInputSchema;
  readonly output: TOutputSchema;
}): ActionDefinition<TName, TInputSchema, TOutputSchema> {
  assertIdentifier(definition.name, "Action name");
  assertText(definition.description, `Action "${definition.name}" description`);
  assertPermission(definition.permission, `Action "${definition.name}"`);
  if (definition.confirmation?.kind === "static") {
    assertText(
      definition.confirmation.message,
      `Action "${definition.name}" confirmation`,
    );
  }
  const { lifecycle: declaredLifecycle, ...declared } = definition;
  const lifecycle = declaredLifecycle
    ? entityLifecycleSchema.parse(declaredLifecycle)
    : undefined;
  if (
    lifecycle &&
    !lifecycle.steps.some((step) => step.action === definition.name)
  ) {
    throw new Error(
      `Action "${definition.name}" names a lifecycle with no step it takes`,
    );
  }
  const action: ActionDefinition<TName, TInputSchema, TOutputSchema> = {
    kind: "rizom-action",
    ...declared,
    ...(lifecycle ? { lifecycle } : {}),
    bind(_context, execute, prepare) {
      if (action.confirmation?.kind === "prepared" && !prepare) {
        throw new Error(
          `Action "${action.name}" requires a prepared confirmation callback`,
        );
      }
      return Object.freeze({
        kind: "rizom-action-binding",
        definition: action,
        [actionExecutor]: Object.freeze({
          execute,
          ...(prepare ? { prepare } : {}),
        }),
      });
    },
  };
  return Object.freeze(action);
}

/**
 * The action as a Studio page offers it: the same name, input, output,
 * permission and confirmation, with what only Studio draws. The agent runs
 * it through `<package id>_act`, never through the page.
 */
export function workspaceActionOf<
  TName extends string,
  TInputSchema extends ReadInputSchema,
  TOutputSchema extends OperatorSchema,
>(
  action: ActionDefinition<TName, TInputSchema, TOutputSchema>,
  studio: {
    readonly label: string;
    readonly catalog?: true | undefined;
    readonly palette?: true | undefined;
  },
): WorkspaceActionDefinition<TName, TInputSchema, TOutputSchema> {
  return defineWorkspaceAction({
    name: action.name,
    label: studio.label,
    ...(studio.catalog ? { catalog: true } : {}),
    ...(studio.palette ? { palette: true } : {}),
    ...(action.confirmation ? { confirmation: action.confirmation } : {}),
    ...(action.destructive ? { destructive: true } : {}),
    permission: action.permission,
    agent: false,
    input: action.input,
    output: action.output,
  });
}
