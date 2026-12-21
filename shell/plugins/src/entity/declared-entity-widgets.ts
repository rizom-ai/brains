import { getErrorMessage } from "@brains/utils/error";
import { onEvent } from "../internal/on-event";
import { createDeclarativeDashboardWidgetRegistration } from "../operator/dashboard-widget-runtime";
import type {
  AnyDashboardWidgetDefinition,
  BoundDashboardWidget,
} from "../operator/operator-definition-contract";
import { SYSTEM_CHANNELS } from "../system-channels";
import type {
  EntityDashboardBindingContext,
  EntityDashboardWidget,
} from "./entity-definition-contract";
import type { DeclaredEntityHost, Release } from "./declared-entity-host";

export type BoundEntityWidget = EntityDashboardWidget &
  BoundDashboardWidget<
    AnyDashboardWidgetDefinition,
    Readonly<Record<string, never>>,
    Readonly<Record<string, never>>,
    undefined
  >;

function isBoundEntityWidget(
  widget: EntityDashboardWidget,
): widget is BoundEntityWidget {
  return (
    "load" in widget &&
    typeof widget.load === "function" &&
    "view" in widget.definition &&
    typeof widget.definition.view === "function"
  );
}

/** Entity types have no config, state or settings to bind widgets to. */
const entityDashboardBinding: EntityDashboardBindingContext = Object.freeze({
  config: Object.freeze({}),
  state: Object.freeze({}),
  accountSettings: undefined,
});

/**
 * The Dashboard widgets a declared type binds: registered once every plugin
 * is in, and unregistered when the type shuts down.
 */
export class DeclaredEntityWidgets {
  private readonly dashboardWidgetIds: string[] = [];
  private readonly widgetAbort: AbortController = new AbortController();

  /** The dashboard widgets this type binds, each bound once. */
  public boundWidgets(host: DeclaredEntityHost): readonly BoundEntityWidget[] {
    const widgets = (
      host.definition.dashboardWidgets?.(entityDashboardBinding) ?? []
    ).map((widget) => this.boundWidget(host, widget));
    const widgetIds = widgets.map(({ definition }) => definition.id);
    const repeated = widgetIds.find(
      (id, index) => widgetIds.indexOf(id) !== index,
    );
    if (repeated) {
      throw new Error(
        `${host.entityType} binds dashboard widget "${repeated}" twice`,
      );
    }
    return widgets;
  }

  /** The Dashboard answers registrations once every plugin is in. */
  public subscribeDashboardWidgets(
    host: DeclaredEntityHost,
    widgets: readonly BoundEntityWidget[],
  ): Release[] {
    if (widgets.length === 0) return [];
    return [
      onEvent(host.context().messaging, SYSTEM_CHANNELS.pluginsRegistered, () =>
        this.registerDashboardWidgets(host, widgets),
      ),
    ];
  }

  private async registerDashboardWidgets(
    host: DeclaredEntityHost,
    widgets: readonly BoundEntityWidget[],
  ): Promise<void> {
    const context = host.context();
    if (context.executionOnly || !context.dashboard.isAvailable()) return;
    for (const binding of widgets) {
      const registered = await context.dashboard.registerWidget(
        createDeclarativeDashboardWidgetRegistration({
          publicServiceId: host.id,
          packageName: host.packageName,
          config: entityDashboardBinding.config,
          state: entityDashboardBinding.state,
          binding,
          context,
          runtimeSignal: this.widgetAbort.signal,
        }),
      );
      if (registered) this.dashboardWidgetIds.push(binding.definition.id);
    }
  }

  /**
   * The binding a declared widget is: a definition's `bind` made it, and it
   * carries the loader the Dashboard calls.
   */
  private boundWidget(
    host: DeclaredEntityHost,
    widget: EntityDashboardWidget,
  ): BoundEntityWidget {
    if (isBoundEntityWidget(widget)) return widget;
    throw new Error(
      `${host.entityType} dashboard widget "${widget.definition.id}" is not bound; bind it with defineDashboardWidget(...).bind(context, load)`,
    );
  }

  /** Stop the widgets' loads and unregister them, as the type shuts down. */
  public async shutdown(host: DeclaredEntityHost): Promise<void> {
    this.widgetAbort.abort();
    const context = host.context();
    const widgetIds = this.dashboardWidgetIds.splice(0);
    await Promise.all(
      widgetIds.map(async (widgetId) => {
        try {
          await context.dashboard.unregisterWidget(widgetId);
        } catch (error) {
          // Shutdown goes on: a Dashboard that is already gone holds nothing
          // to unregister, and one widget must not keep the others up.
          host
            .logger()
            .error("Failed to unregister a declared dashboard widget", {
              widgetId,
              error: getErrorMessage(error),
            });
        }
      }),
    );
  }
}
