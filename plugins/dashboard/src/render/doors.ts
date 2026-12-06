import { resolveUrl } from "@brains/utils/string-utils";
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

/**
 * Where Ask leads while chat is on for the public: the Dashboard hosts Ask,
 * or an open public door leads to the same place. The route alone is no
 * promise; with chat off it turns visitors away.
 */
export function openAskHref(input: DashboardRenderInput): string | undefined {
  const { askHref } = input;
  if (!askHref) return undefined;
  if (input.askEnabled) return askHref;
  const target = resolveUrl(askHref, input.baseUrl);
  return input.appInfo.interactions.some(
    (interaction) =>
      interaction.status === "available" &&
      resolveUrl(interaction.href, input.baseUrl) === target,
  )
    ? askHref
    : undefined;
}
