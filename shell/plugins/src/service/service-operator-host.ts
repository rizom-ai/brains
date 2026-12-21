import type { Logger } from "@brains/utils/logger";
import type { z } from "@brains/utils/zod";
import type { IShell } from "../interfaces";
import type { AnyAccountSettingsDefinition } from "../operator/account-settings-definition-contract";
import type { AccountSettingsRegistration } from "../operator/account-settings-registry";
import type { AnyEntityDefinition } from "../entity/entity-definition-contract";
import type { ServicePluginContext } from "./context";
import type { ServiceCalls } from "./service-calls";
import type {
  ServiceAccountSettings,
  ServiceDefinitionBehavior,
  ServiceEntityAccess,
  ServiceSchemaMap,
  ServiceTemplateShapeMap,
} from "./service-definition-contract";

/**
 * The service a package's operations and operator surfaces belong to: what
 * they bind with, and what their callbacks read and write as the caller.
 */
export interface ServiceOperatorHost<
  TConfigSchema extends z.ZodType<object, object>,
  TState extends object,
  TAccountSettings extends AnyAccountSettingsDefinition | undefined,
  TEntity extends AnyEntityDefinition,
> {
  readonly pluginId: string;
  readonly publicId: string;
  readonly packageName: string;
  readonly config: z.output<TConfigSchema>;
  readonly logger: Logger;
  readonly context: () => ServicePluginContext;
  readonly shell: () => IShell;
  /** The state the package set up; refused before setup completes. */
  readonly state: () => TState;
  readonly calls: ServiceCalls;
  /** The slots that bind the package's operations and operator surfaces. */
  readonly definition: Pick<
    ServiceDefinitionBehavior<
      TConfigSchema,
      TState,
      ServiceSchemaMap,
      ServiceSchemaMap,
      TAccountSettings,
      ServiceTemplateShapeMap,
      TEntity
    >,
    "operations" | "dashboardWidgets" | "studioWorkspaces"
  > & { readonly accountSettings: TAccountSettings };
  readonly accountSettingsRegistration?:
    AccountSettingsRegistration<NonNullable<TAccountSettings>> | undefined;
  readonly entities: () => ServiceEntityAccess<TEntity>;
  readonly accountSettings: () => ServiceAccountSettings<
    NonNullable<TAccountSettings>
  >;
  /** A slot context with the first-party runtime attached. */
  readonly withRuntime: <TContext extends object>(
    slotContext: TContext,
  ) => TContext;
  /** Aborted when the package shuts down. */
  readonly runtimeSignal: AbortSignal;
  /** Undoes a registration when the package shuts down. */
  readonly release: (undo: () => void) => void;
}
