/** @jsxImportSource react */
import { useQuery, useQueryClient } from "@tanstack/react-query";
import type { ReactElement } from "react";
import { isRecord } from "@brains/utils/is-record";
import type { StudioWorkspaceData } from "./api";
import { runDeclarativeWorkspaceAction } from "./mutations";
import { boardId } from "./project-links";
import { invalidateAfterWorkspaceAction } from "./queries";
import { useStudioApi } from "./studio-api-context";
import { NewCardAction } from "./studio-workspace-pane";
import { studioPrincipalId } from "./ui-utils";

type NewCard = NonNullable<
  StudioWorkspaceData["data"]["view"]["primaryAction"]
>;

/** The Board's own New card for this project, and who will read the card. */
export function useNewCard(
  project: string,
  principal: string | undefined,
  enabled: boolean,
): { action: NewCard; audience: unknown } | undefined {
  const api = useStudioApi();
  const board = useQuery({
    queryKey: ["studio", "project-create-card", principal, project],
    queryFn: () => api.fetchWorkspace(boardId, { project }),
    enabled,
    gcTime: 0,
    retry: false,
  });
  const action = board.data?.data.view.primaryAction;
  return enabled &&
    !board.isError &&
    action?.actionId === "create" &&
    isRecord(action.input) &&
    action.input["project"] === project
    ? { action, audience: action.input["expectedVisibility"] }
    : undefined;
}

/** Render the real Board form, including audience and the server-bound project. */
export function NewTask({
  card: { action },
  principal,
  grouping,
}: {
  grouping: string;
  card: { action: NewCard; audience: unknown };
  principal: string | undefined;
}): ReactElement {
  const api = useStudioApi();
  const cache = useQueryClient();
  return (
    <NewCardAction
      action={{ ...action, label: "+ New task" }}
      grouping={grouping}
      inProjectPage
      opened={false}
      onAction={async (request) => {
        if (!principal || principal !== studioPrincipalId())
          throw new Error("Sign in again before creating a task.");
        const result = await runDeclarativeWorkspaceAction(api, {
          workspaceId: boardId,
          action: request,
        });
        await invalidateAfterWorkspaceAction(cache, boardId);
        return result;
      }}
    />
  );
}
