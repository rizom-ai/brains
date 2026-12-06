import type { DashboardRenderInput } from "./types";

type AppInfo = DashboardRenderInput["appInfo"];

/**
 * A plugin's raw endpoints, for plugins that offer no interaction. An
 * interaction is a plugin's door for people; its endpoint (A2A's /a2a,
 * which answers only agents) is not a second one.
 */
export function endpointsWithoutInteraction(
  appInfo: AppInfo,
): AppInfo["endpoints"] {
  const withDoor = new Set(
    appInfo.interactions.map((interaction) => interaction.pluginId),
  );
  return appInfo.endpoints.filter(
    (endpoint) => !withDoor.has(endpoint.pluginId),
  );
}
