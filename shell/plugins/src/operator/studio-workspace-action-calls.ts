import type { z } from "@brains/utils/zod";
import type {
  AnyAccountSettingsDefinition,
  ServiceAccountSettings,
} from "./account-settings-definition-contract";
import type {
  AnyEntityDefinition,
  EntityReader,
} from "../entity/entity-definition-contract";
import type { OwnedEntityWriter } from "../entity/owned-entity-writer";
import type { OperatorBaseContext } from "./operator-context-contract";
import {
  getWorkspaceActionExecutor,
  type AnyWorkspaceActionDefinition,
  type BoundWorkspaceAction,
} from "./workspace-action-definition-contract";

/** How a workspace action's own callbacks are called. */

/**
 * Whether a run must redeem a prepared confirmation: always for a prepared
 * action, and for a conditional one when a token came with it. A
 * conditional run without one goes on unconfirmed, and its `execute` is
 * told so.
 */
export function redeemsPreparedConfirmation(
  action: AnyWorkspaceActionDefinition,
  confirmationToken: string | undefined,
): boolean {
  if (action.confirmation?.kind !== "prepared") return false;
  return (
    action.confirmation.conditional !== true || confirmationToken !== undefined
  );
}

export async function prepareActionBinding<
  TDefinition extends AnyWorkspaceActionDefinition,
  TConfig,
  TState extends object,
  TAccountSettings extends AnyAccountSettingsDefinition | undefined,
  TOwned extends AnyEntityDefinition,
>(
  binding: BoundWorkspaceAction<
    TDefinition,
    TConfig,
    TState,
    TAccountSettings,
    TOwned
  >,
  context: OperatorBaseContext<TConfig, TState, TAccountSettings>,
  input: z.output<TDefinition["input"]>,
): Promise<unknown> {
  // Admission parsed the input once; a callback is handed that value.
  const prepare = getWorkspaceActionExecutor(binding).prepare;
  if (!prepare) {
    throw new Error("Prepared confirmation callback is unavailable");
  }
  return prepare({ ...context, input });
}

export async function executeActionBinding<
  TDefinition extends AnyWorkspaceActionDefinition,
  TConfig,
  TState extends object,
  TAccountSettings extends AnyAccountSettingsDefinition | undefined,
  TOwned extends AnyEntityDefinition,
>(
  binding: BoundWorkspaceAction<
    TDefinition,
    TConfig,
    TState,
    TAccountSettings,
    TOwned
  >,
  context: OperatorBaseContext<TConfig, TState, TAccountSettings>,
  writes: {
    readonly entities: EntityReader & OwnedEntityWriter<TOwned>;
    readonly accountSettings: ServiceAccountSettings<
      NonNullable<TAccountSettings>
    >;
    readonly confirmed: boolean;
  },
  input: z.output<TDefinition["input"]>,
): Promise<unknown> {
  return getWorkspaceActionExecutor(binding).execute({
    ...context,
    ...writes,
    input,
  });
}
