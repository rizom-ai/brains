import {
  DECLARATIVE_STUDIO_WORKSPACE_RENDERER,
  hasPermission,
  type RuntimeStudioOperatorBlock,
  type RuntimeStudioWorkspaceData,
  type StudioWorkspaceRegistration,
} from "@brains/sdk/internal/service-runtime";
import type { CapacityLimit } from "@brains/contracts";
import { STUDIO_CAPACITY_WORKSPACE_ID } from "./overview-constants";

export { STUDIO_CAPACITY_WORKSPACE_ID };
import type { StudioContext } from "./studio-context";

const REFRESH_MS = 30_000;

function amount(value: number, unit: string | undefined): string {
  return unit ? `${value} ${unit}` : String(value);
}

/** The use, and its share of the limit when the limit is above zero. */
function use(limit: CapacityLimit): string {
  if (limit.used === undefined) return "";
  return limit.value > 0
    ? `${limit.used} (${Math.round((limit.used / limit.value) * 100)}%)`
    : String(limit.used);
}

/**
 * Capacity, under Settings: every limit the brain runs under, its use, and
 * where to change it. Admins only, as `system_capacity` is: it shows how
 * close each limit is to full.
 */
export function createStudioCapacityWorkspace(
  context: Pick<StudioContext, "capacity">,
): StudioWorkspaceRegistration {
  return {
    id: STUDIO_CAPACITY_WORKSPACE_ID,
    pluginId: "studio",
    label: "Capacity",
    description: "Every limit the brain runs under, and how full it is.",
    rendererName: DECLARATIVE_STUDIO_WORKSPACE_RENDERER,
    // Before History, which is read last.
    priority: 900,
    permission: "admin",
    section: "settings",
    entityTypes: [],
    accessHandler: (actor) => hasPermission(actor.userPermissionLevel, "admin"),
    dataProvider: async (): Promise<RuntimeStudioWorkspaceData> => {
      const report = await context.capacity();
      const notice: RuntimeStudioOperatorBlock[] =
        report.unanswered > 0
          ? [
              {
                type: "notice",
                id: "capacity-unanswered",
                tone: "warn",
                text: `${report.unanswered} plugin${report.unanswered === 1 ? "" : "s"} did not report ${report.unanswered === 1 ? "its" : "their"} limits; the brain's log says why.`,
              },
            ]
          : [];
      return {
        view: {
          title: "Capacity",
          blocks: [
            ...notice,
            {
              type: "table",
              id: "capacity-limits",
              empty: "No limits reported.",
              columns: [
                { key: "area", label: "Area" },
                { key: "limit", label: "Limit" },
                { key: "value", label: "Set to", align: "end" },
                { key: "used", label: "In use", align: "end" },
                { key: "setIn", label: "Change it in" },
              ],
              rows: report.limits.map((limit, index) => ({
                id: `limit-${index}`,
                cells: {
                  area: limit.area,
                  limit: limit.limit,
                  value: amount(limit.value, limit.unit),
                  used: use(limit),
                  setIn: limit.setIn,
                },
              })),
            },
          ],
        },
        refreshAfterMs: REFRESH_MS,
      };
    },
  };
}
