import { actorRefKey } from "@brains/contracts";
import type { z } from "@brains/utils/zod";
import type { AnyAccountSettingsDefinition } from "../operator/account-settings-definition-contract";
import {
  accessWithin,
  callerVisibilityScope,
  createOperatorContext,
} from "../operator/operator-context-runtime";
import type { OperatorCaller } from "../operator/operator-context-contract";
import {
  createPreparedConfirmationStore,
  type PreparedConfirmationStore,
} from "../operator/prepared-confirmation-store";
import {
  getReadLoader,
  type AnyReadDefinition,
  type BoundRead,
} from "../operator/read-definition-contract";
import type {
  ActionOperation,
  OperationCall,
  ReadOperation,
} from "../contracts/operation";
import { entityDisplayTitle } from "../entity/display-title";
import type { AnyEntityDefinition } from "../entity/entity-definition-contract";
import {
  createActionOperations,
  type ActionRunContext,
} from "./action-operation";
import { createReadOperation } from "./read-operation";
import type { ServiceOperatorHost } from "./service-operator-host";

/**
 * A service package's reads and actions, bound once per registration and
 * run as their caller.
 */
export class ServiceOperations<
  TConfigSchema extends z.ZodType<object, object>,
  TState extends object,
  TAccountSettings extends AnyAccountSettingsDefinition | undefined,
  TEntity extends AnyEntityDefinition,
> {
  public reads: ReadOperation[] = [];
  public actions: ActionOperation[] = [];
  /** What callers confirmed of the package's actions, until it shuts down. */
  public readonly actionConfirmations: PreparedConfirmationStore =
    createPreparedConfirmationStore();

  /** Bind once per registration, before any transport builds its catalogue. */
  public bind(
    host: ServiceOperatorHost<TConfigSchema, TState, TAccountSettings, TEntity>,
  ): void {
    const bindings =
      host.definition.operations?.(
        host.withRuntime({
          config: host.config,
          state: host.state(),
          accountSettings: host.definition.accountSettings,
        }),
      ) ?? [];
    this.actions = createActionOperations(
      bindings.filter((binding) => binding.kind === "rizom-action-binding"),
      {
        publicId: host.publicId,
        confirmations: this.actionConfirmations,
        shutdownSignal: host.runtimeSignal,
        contextFor: (call, signal) => actionContext(host, call, signal),
        entryOf: async (call, entityType, id) => {
          const { entityService, entities } = host.context();
          const entity = await entityService.getEntity({
            entityType,
            id,
            visibilityScope: callerVisibilityScope(operationCaller(call)),
          });
          return (
            entity && {
              title: entityDisplayTitle(entities, entity) ?? entity.id,
              metadata: entity.metadata,
            }
          );
        },
        runAs: (call, work) =>
          host.calls.toolContext.run(call, () =>
            host.calls.run(host.calls.toolCall(call), work),
          ),
        logger: host.logger,
      },
    );
    this.reads = bindings
      .filter((binding) => binding.kind === "rizom-read-binding")
      .map((binding) => bindRead(host, binding));
    if (host.context().executionOnly) return;
    const registry = host.shell().getAgentCapabilityRegistry();
    const pluginId = host.publicId;
    for (const operation of this.actions) {
      const route = operation.agentRoute;
      if (route)
        registry.register({ kind: "action", pluginId, operation, route });
    }
    for (const operation of this.reads) {
      const route = operation.agentRoute;
      if (!route) continue;
      registry.register({ kind: "read", pluginId, operation, route });
      if (route.tool === "system_analytics") {
        host
          .shell()
          .getAnalyticsRegistry()
          .register({ type: route.member, operation });
      }
    }
  }
}

/** The caller's operator context for an action, its writes ended by `signal`. */
async function actionContext<
  TConfigSchema extends z.ZodType<object, object>,
  TState extends object,
  TAccountSettings extends AnyAccountSettingsDefinition | undefined,
  TEntity extends AnyEntityDefinition,
>(
  host: ServiceOperatorHost<TConfigSchema, TState, TAccountSettings, TEntity>,
  call: OperationCall,
  signal: AbortSignal,
): Promise<
  ActionRunContext<z.output<TConfigSchema>, TState, TAccountSettings, TEntity>
> {
  const base = await createOperatorContext({
    config: host.config,
    state: host.state(),
    ...(host.accountSettingsRegistration
      ? { accountSettingsRegistration: host.accountSettingsRegistration }
      : {}),
    provider: { caller: operationCaller(call), signal },
    context: host.context(),
    entities: host.entities(),
    accountSettings: host.accountSettings(),
  });
  return {
    ...base,
    entities: accessWithin(host.entities(), signal),
    accountSettings: host.accountSettings(),
  };
}

function bindRead<
  TConfigSchema extends z.ZodType<object, object>,
  TState extends object,
  TAccountSettings extends AnyAccountSettingsDefinition | undefined,
  TEntity extends AnyEntityDefinition,
>(
  host: ServiceOperatorHost<TConfigSchema, TState, TAccountSettings, TEntity>,
  binding: BoundRead<
    AnyReadDefinition,
    z.output<TConfigSchema>,
    TState,
    TAccountSettings
  >,
): ReadOperation {
  const load = getReadLoader(binding);
  return createReadOperation(binding, {
    publicId: host.publicId,
    shutdown: host.runtimeSignal,
    logger: host.logger,
    load: (input, toolContext, signal) =>
      host.calls.toolContext.run(toolContext, () =>
        host.calls.run(host.calls.toolCall(toolContext), async () => {
          const base = await createOperatorContext({
            config: host.config,
            state: host.state(),
            ...(host.accountSettingsRegistration
              ? {
                  accountSettingsRegistration: host.accountSettingsRegistration,
                }
              : {}),
            provider: { caller: operationCaller(toolContext), signal },
            context: host.context(),
            entities: host.entities(),
            accountSettings: host.accountSettings(),
          });
          signal.throwIfAborted();
          return load({ ...base, input });
        }),
      ),
  });
}

/**
 * Who an operation runs as: a person by their account and a
 * caller with none, such as a chat speaker, by the key the brain knows them by.
 */
function operationCaller(call: OperationCall): OperatorCaller {
  const { actor, conversationId, channelId, channelName, interfaceType } = call;
  return Object.freeze({
    actor: Object.freeze({
      id: actor.kind === "user" ? actor.userId : actorRefKey(actor),
      ...(call.displayName ? { displayName: call.displayName } : {}),
    }),
    ref: actor,
    permission: call.userPermissionLevel ?? "public",
    ...(call.actorPermissionLevel && {
      actingPermission: call.actorPermissionLevel,
    }),
    isAnchor: call.isAnchor ?? false,
    ...(conversationId && channelId
      ? {
          conversation: Object.freeze({
            conversationId,
            interfaceType,
            channelId,
            ...(channelName ? { channelName } : {}),
            ...(call.readers ? { readers: call.readers } : {}),
          }),
        }
      : {}),
  });
}
