import { useQuery, useQueryClient } from "@tanstack/react-query";
import type { PlanAction, PlanView } from "../../src/room-plan-contract";
import { useStudioApi } from "./studio-api-context";
import { studioPrincipalId, studioRootAttribute } from "./ui-utils";

/** What the brain keeps for them alone: their list, watches, schedules and preferences. */
export function useRoomPlan(): {
  plan: PlanView | undefined;
  /** Whether it was kept; what is shown is then what the brain has. */
  save: (action: PlanAction) => Promise<boolean>;
} {
  const owner = studioPrincipalId() ?? "";
  const available =
    owner !== "" && studioRootAttribute("data-studio-room-plan") === "enabled";
  const api = useStudioApi();
  const queries = useQueryClient();
  const queryKey = ["studio", "room-plan", owner];
  const { data: plan } = useQuery({
    queryKey,
    queryFn: () => api.rooms.roomPlan(owner, { kind: "read" }),
    enabled: available,
    retry: false,
    gcTime: 0,
    refetchInterval: 60_000,
  });
  return {
    plan: available ? plan : undefined,
    save: async (action): Promise<boolean> => {
      if (!available || studioPrincipalId() !== owner) return false;
      try {
        const kept = await api.rooms.roomPlan(owner, action);
        if (action.kind === "monitor" || action.kind === "unmonitor") {
          // This answer knows nothing of the rooms.
          await queries.invalidateQueries({ queryKey });
          return true;
        }
        // A look that began before this would show what was.
        await queries.cancelQueries({ queryKey });
        queries.setQueryData(queryKey, kept);
        return true;
      } catch {
        // It may have been kept although its answer was lost: look again
        // rather than send it twice.
        await queries.invalidateQueries({ queryKey });
        return false;
      }
    },
  };
}
