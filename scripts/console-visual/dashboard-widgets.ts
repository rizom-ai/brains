import {
  AgentProximityWidget,
  proximityMapScript,
  proximityMapWidgetStyles,
} from "@brains/agent-discovery/proximity-map";
import type { DashboardWidgetRendering } from "./dashboard-fixture";

/** The registered proximity map the captured Dashboard draws. */
export const dashboardWidgetRendering: DashboardWidgetRendering = {
  proximityComponent: AgentProximityWidget,
  widgetStyles: [proximityMapWidgetStyles],
  widgetScripts: [proximityMapScript],
};
