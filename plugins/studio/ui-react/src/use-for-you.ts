import { useAppFetch } from "@brains/app-ui-react";
import { createChatClient } from "@brains/contracts/chat";
import { useQuery } from "@tanstack/react-query";
import { studioWorkspacePath } from "../../src/studio-paths";
import { forYouItems, type Commitment, type ForYouItem } from "./for-you-items";
import { readBriefs, readProjectMembers } from "./project-home-model";
import { focusOf, readRooms, useRoomFocusChanges } from "./room-focus";
import { useStudioApi } from "./studio-api-context";
import { getStudioRouterBasePath } from "./studio-router";
import { entityTitle, studioPrincipalId } from "./ui-utils";
import { useRoomPlan } from "./use-room-plan";
import { workCycle } from "./work-cycle";

/** Everything that waits for the person signed in, wherever it is shown. */
export function useForYou(apiPath: string): {
  items: ForYouItem[];
  /** Whether something could not be looked at. */
  isPartial: boolean;
  /** Absent where the brain cannot remember it. */
  mark: ((key: string, on: boolean) => Promise<boolean>) | undefined;
} {
  const owner = studioPrincipalId() ?? "";
  const api = useStudioApi();
  const fetch = useAppFetch();
  const { plan, save } = useRoomPlan();
  useRoomFocusChanges();
  const options = { retry: false, gcTime: 0, enabled: owner !== "" };
  const rooms = useQuery({
    ...options,
    queryKey: ["studio", "rooms", owner],
    queryFn: () => readRooms(api.rooms),
    refetchInterval: 15_000,
  });
  const approvals = useQuery({
    ...options,
    queryKey: ["studio", "approval-list", owner],
    queryFn: async () =>
      (
        await createChatClient({ apiPath, fetch }).listSessions({ limit: 100 })
      ).filter((session) => session.pendingApprovals),
    refetchInterval: 60_000,
  });
  const commitments = useQuery({
    ...options,
    queryKey: ["studio", "my-commitments", owner],
    refetchInterval: 300_000,
    queryFn: async ({ signal }): Promise<Commitment[]> => {
      const { projectGrouping, types } = await api.fetchNavigation();
      if (
        !projectGrouping ||
        !types.some(({ entityType }) => entityType === "project")
      )
        return [];
      const today = new Date().toISOString().slice(0, 10);
      const found = new Map<string, Commitment>();
      for (const brief of await readBriefs(api, projectGrouping, signal)) {
        const members = await readProjectMembers(api, brief, signal);
        const query = new URLSearchParams({ id: brief.id });
        for (const card of workCycle(members, owner, today).follow)
          found.set(card.id, {
            id: card.id,
            title: entityTitle(card),
            project: entityTitle(brief),
            updated: card.updated,
            url: `${studioWorkspacePath(getStudioRouterBasePath(), "studio:projects")}?${query}`,
          });
      }
      return [...found.values()];
    },
  });
  return {
    items: forYouItems({
      // After a failed look, what was last seen stays, with a notice.
      rooms: rooms.data?.rooms ?? [],
      plan,
      approvals: approvals.data ?? [],
      commitments: commitments.data ?? [],
      isMuted: (room) => focusOf(room).mode === "muted",
    }),
    isPartial: rooms.isError || approvals.isError || commitments.isError,
    mark:
      plan && ((key, on): Promise<boolean> => save({ kind: "done", key, on })),
  };
}
