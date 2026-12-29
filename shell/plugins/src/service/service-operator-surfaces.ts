import { getErrorMessage } from "@brains/utils/error";
import type { z } from "@brains/utils/zod";
import { SYSTEM_CHANNELS } from "../system-channels";
import type { AnyAccountSettingsDefinition } from "../operator/account-settings-definition-contract";
import { createDeclarativeStudioWorkspaceRegistration } from "../operator/studio-workspace-runtime";
import {
  createDeclarativeDashboardWidgetRegistration,
  registerBuiltInDashboardWidget,
} from "../operator/dashboard-widget-runtime";
import type {
  AnyStudioWorkspaceDefinition,
  AnyDashboardWidgetDefinition,
  BoundStudioWorkspace,
  BoundDashboardWidget,
} from "../operator/operator-definition-contract";
import type { AnyEntityDefinition } from "../entity/entity-definition-contract";
import type {
  AnyDeclaredRouteDefinition,
  ReturnToWorkspace,
} from "../interface/route-definition-contract";
import { onEvent } from "../internal/on-event";
import { corpusReadsOf } from "./service-data-sources";
import { viewerEntityReads } from "../operator/viewer-entity-reads";
import type { ServiceOperatorHost } from "./service-operator-host";
import type { ServiceDashboardWidget } from "./service-runtime-namespaces";

/**
 * The Studio workspaces and Dashboard widgets a service package registers
 * with their hosts, each released when it shuts down.
 */
export class ServiceOperatorSurfaces<
  TConfigSchema extends z.ZodType<object, object>,
  TState extends object,
  TAccountSettings extends AnyAccountSettingsDefinition | undefined,
  TEntity extends AnyEntityDefinition,
> {
  private readonly registeredStudioWorkspaceIds: string[] = [];
  /** Where Studio serves each workspace this package registered. */
  public readonly workspaceUrls: Map<ReturnToWorkspace, string> = new Map<
    ReturnToWorkspace,
    string
  >();
  /** The routes that return the browser to one of this package's workspaces. */
  public readonly returnTargets: {
    readonly route: AnyDeclaredRouteDefinition;
    readonly workspace: ReturnToWorkspace;
  }[] = [];
  private readonly registeredDashboardWidgetIds: string[] = [];
  private studioWorkspaceBindings: readonly BoundStudioWorkspace<
    AnyStudioWorkspaceDefinition,
    z.output<TConfigSchema>,
    TState,
    TAccountSettings,
    TEntity
  >[] = [];
  private dashboardWidgetBindings: readonly BoundDashboardWidget<
    AnyDashboardWidgetDefinition,
    z.output<TConfigSchema>,
    TState,
    TAccountSettings
  >[] = [];

  /** Register each bound workspace and widget with its host, all or none. */
  public async register(
    host: ServiceOperatorHost<TConfigSchema, TState, TAccountSettings, TEntity>,
  ): Promise<void> {
    const context = host.context();
    this.bindOperatorDefinitions(host);

    const acquiredStudio: string[] = [];
    const acquiredDashboard: string[] = [];
    try {
      for (const binding of this.studioWorkspaceBindings) {
        const runtimeWorkspaceId = `${host.pluginId}:${binding.definition.id}`;
        const registration = createDeclarativeStudioWorkspaceRegistration({
          publicServiceId: host.publicId,
          packageName: host.packageName,
          runtimeWorkspaceId,
          config: host.config,
          state: host.state(),
          ...(host.accountSettingsRegistration
            ? {
                accountSettingsRegistration: host.accountSettingsRegistration,
              }
            : {}),
          binding,
          context,
          runtimeSignal: host.runtimeSignal,
          entities: host.entities(),
          accountSettings: host.accountSettings(),
          runAs: host.calls.asOperator,
        });
        try {
          const result = await context.studio.registerWorkspace(registration);
          if (result === false) {
            await this.rollbackStudioWorkspaces(host, acquiredStudio);
            acquiredStudio.splice(0);
            this.workspaceUrls.clear();
            break;
          }
          // Only a mounted Studio serves it at a URL.
          if (result.workspaceUrl !== undefined)
            this.workspaceUrls.set(binding.definition, result.workspaceUrl);
        } catch (error) {
          throw new Error(
            `Service "${host.publicId}" package "${host.packageName}" Studio workspace "${binding.definition.id}" host registration failed; correct the declaration or Studio configuration: ${getErrorMessage(error)}`,
            { cause: error },
          );
        }
        acquiredStudio.push(runtimeWorkspaceId);
      }
      this.registeredStudioWorkspaceIds.push(...acquiredStudio);

      for (const binding of this.dashboardWidgetBindings) {
        const registration = createDeclarativeDashboardWidgetRegistration({
          publicServiceId: host.publicId,
          packageName: host.packageName,
          config: host.config,
          state: host.state(),
          ...(host.accountSettingsRegistration
            ? {
                accountSettingsRegistration: host.accountSettingsRegistration,
              }
            : {}),
          binding,
          context,
          runtimeSignal: host.runtimeSignal,
          entities: host.entities(),
          accountSettings: host.accountSettings(),
          runAs: host.calls.asOperator,
        });
        try {
          const registered =
            await context.dashboard.registerWidget(registration);
          if (!registered) {
            await this.rollbackDashboardWidgets(host, acquiredDashboard);
            acquiredDashboard.splice(0);
            break;
          }
        } catch (error) {
          throw new Error(
            `Service "${host.publicId}" package "${host.packageName}" dashboard widget "${binding.definition.id}" host registration failed; correct the declaration or Dashboard configuration: ${getErrorMessage(error)}`,
            { cause: error },
          );
        }
        acquiredDashboard.push(binding.definition.id);
      }
      this.registeredDashboardWidgetIds.push(...acquiredDashboard);
    } catch (error) {
      await this.rollbackDashboardWidgets(host, acquiredDashboard);
      await this.rollbackStudioWorkspaces(host, acquiredStudio);
      throw error;
    }
  }

  /** Release what the package registered, as it shuts down. */
  public async shutdown(
    host: ServiceOperatorHost<TConfigSchema, TState, TAccountSettings, TEntity>,
  ): Promise<void> {
    await this.rollbackDashboardWidgets(
      host,
      this.registeredDashboardWidgetIds.splice(0),
    );
    await this.rollbackStudioWorkspaces(
      host,
      this.registeredStudioWorkspaceIds.splice(0),
    );
    this.studioWorkspaceBindings = [];
    this.dashboardWidgetBindings = [];
    this.workspaceUrls.clear();
    this.returnTargets.splice(0);
  }

  /**
   * A route may return the browser only to a workspace this package binds;
   * any other, another package's included, is refused here.
   */
  private assertReturnTargets(
    host: ServiceOperatorHost<TConfigSchema, TState, TAccountSettings, TEntity>,
  ): void {
    const bound = new Set<ReturnToWorkspace>(
      this.studioWorkspaceBindings.map((binding) => binding.definition),
    );
    for (const { route, workspace } of this.returnTargets) {
      if (!bound.has(workspace)) {
        throw new Error(
          `Service "${host.publicId}" route ${route.method} ${route.path} returns to Studio workspace "${workspace.id}", which this package does not declare`,
        );
      }
    }
  }

  private bindOperatorDefinitions(
    host: ServiceOperatorHost<TConfigSchema, TState, TAccountSettings, TEntity>,
  ): void {
    const context = host.context();
    if (host.definition.dashboardWidgets && context.dashboard.isAvailable()) {
      const bindings = host.definition.dashboardWidgets(
        host.withRuntime({
          config: host.config,
          state: host.state(),
          accountSettings: host.definition.accountSettings,
        }),
      );
      const ids = new Set<string>();
      for (const binding of bindings) {
        const id = binding.definition.id;
        if (ids.has(id)) {
          throw new Error(
            `Service "${host.publicId}" package "${host.packageName}" registers dashboard widget "${id}" more than once; return each local widget definition once`,
          );
        }
        ids.add(id);
      }
      this.dashboardWidgetBindings = Object.freeze([...bindings]);
    }

    if (host.definition.studioWorkspaces && context.studio.isAvailable()) {
      const bindings = host.definition.studioWorkspaces(
        host.withRuntime({
          config: host.config,
          state: host.state(),
          accountSettings: host.definition.accountSettings,
        }),
      );
      const ids = new Set<string>();
      for (const binding of bindings) {
        const id = binding.definition.id;
        if (ids.has(id)) {
          throw new Error(
            `Service "${host.publicId}" package "${host.packageName}" registers Studio workspace "${id}" more than once; return each local workspace definition once`,
          );
        }
        ids.add(id);
      }
      this.studioWorkspaceBindings = Object.freeze([...bindings]);
      this.assertReturnTargets(host);
    }
  }

  private async rollbackStudioWorkspaces(
    host: ServiceOperatorHost<TConfigSchema, TState, TAccountSettings, TEntity>,
    workspaceIds: readonly string[],
  ): Promise<void> {
    const context = host.context();
    for (const workspaceId of [...workspaceIds].reverse()) {
      try {
        await context.studio.unregisterWorkspace(workspaceId);
      } catch (error) {
        host.logger.error("Failed to unregister declarative Studio workspace", {
          serviceId: host.publicId,
          packageName: host.packageName,
          workspaceId,
          error: getErrorMessage(error),
        });
      }
      const index = this.registeredStudioWorkspaceIds.lastIndexOf(workspaceId);
      if (index >= 0) this.registeredStudioWorkspaceIds.splice(index, 1);
    }
  }

  private async rollbackDashboardWidgets(
    host: ServiceOperatorHost<TConfigSchema, TState, TAccountSettings, TEntity>,
    widgetIds: readonly string[],
  ): Promise<void> {
    const context = host.context();
    for (const widgetId of [...widgetIds].reverse()) {
      try {
        await context.dashboard.unregisterWidget(widgetId);
      } catch (error) {
        host.logger.error("Failed to unregister declarative dashboard widget", {
          serviceId: host.publicId,
          packageName: host.packageName,
          widgetId,
          error: getErrorMessage(error),
        });
      }
      const index = this.registeredDashboardWidgetIds.lastIndexOf(widgetId);
      if (index >= 0) this.registeredDashboardWidgetIds.splice(index, 1);
    }
  }

  /** A built-in Dashboard widget, once the Dashboard host has mounted, as the class registered it. */
  public registerDashboardWidget<
    TDefinition extends AnyDashboardWidgetDefinition,
  >(
    host: ServiceOperatorHost<TConfigSchema, TState, TAccountSettings, TEntity>,
    widget: ServiceDashboardWidget<TDefinition>,
  ): void {
    const context = host.context();
    host.release(
      onEvent(context.messaging, SYSTEM_CHANNELS.pluginsRegistered, () =>
        registerBuiltInDashboardWidget({
          context,
          definition: widget.definition,
          render: widget.render,
          load: ({ caller, visibilityScope, signal }) =>
            widget.load({
              corpus: corpusReadsOf(
                viewerEntityReads(context.entityService, caller),
              ),
              visibilityScope,
              caller,
              signal,
            }),
          runtimeSignal: host.runtimeSignal,
        }),
      ),
    );
  }
}
