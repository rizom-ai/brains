import {
  instantiatePluginPackageDefinition,
  type Plugin,
} from "@brains/plugins";
import { createCalendarPackage, type CalendarDeps } from "../src";

/** The plugins the calendar package installs, as the canonical brain composes them. */
export function calendarPlugins(
  deps: CalendarDeps = {},
  config: Record<string, unknown> = {},
): Plugin[] {
  return instantiatePluginPackageDefinition(
    createCalendarPackage(deps),
    config,
    { name: "@brains/calendar", version: "0.0.0-test" },
    { pluginId: "calendar" },
  );
}
