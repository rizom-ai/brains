/** @jsxImportSource react */
import { StudioStatus } from "./studio-status";
import { Button } from "@brains/app-ui-react";
import { OperatorActionButton } from "@brains/operator-view-react";
import { isRecord } from "@brains/utils/is-record";
import { stepped } from "@brains/utils/state-machine";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState, type ReactElement } from "react";
import { STUDIO_OPERATOR_COMPONENTS } from "./app-controls";
import { runDeclarativeWorkspaceAction } from "./mutations";
import { invalidateAfterWorkspaceAction } from "./queries";
import { useStudioApi } from "./studio-api-context";
import {
  taskProposalMachine,
  type TaskProposalState,
} from "./task-proposal-machine";
import { studioPrincipalId, entityTitle } from "./ui-utils";
const board = "action-board:board";
export function TaskProposal({
  title,
  decision,
  project,
}: {
  title: string;
  decision?: string;
  project?: string;
}): ReactElement {
  const [state, setState] = useState<TaskProposalState>({ kind: "closed" });
  const move = (
    step: Parameters<typeof taskProposalMachine.next>[1],
    kind: TaskProposalState["kind"],
  ): void =>
    setState((now) => stepped(taskProposalMachine, now, step, { kind }));
  const api = useStudioApi();
  const principal = studioPrincipalId();
  const cache = useQueryClient();
  const [fields, set] = useState<Record<string, string>>({
    title: title.slice(0, 500),
  });
  const query = useQuery({
    queryKey: ["studio", "task-proposal", principal, project, decision],
    enabled: state.kind === "open" && !!principal,
    gcTime: 0,
    retry: false,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
    queryFn: async () => {
      const action = (await api.fetchWorkspace(board, { project })).data.view
        .primaryAction;
      if (
        action?.actionId !== "create" ||
        !isRecord(action.input) ||
        action.input["expectedVisibility"] !== "shared" ||
        (project && action.input["project"] !== project)
      )
        throw new Error("Tasks unavailable");
      const source = decision
        ? await api.fetchEntity("decision", decision)
        : undefined;
      if (
        source &&
        (source.id !== decision ||
          source.frontmatter["status"] !== "active" ||
          entityTitle(source) !== title)
      )
        throw new Error("Review the latest decision");
      return { action, source };
    },
  });
  if (state.kind === "added" || state.kind === "unconfirmed")
    return (
      <StudioStatus inline tone={state.kind === "added" ? "good" : "error"}>
        {state.kind === "added"
          ? "Added to Tasks."
          : "Could not confirm the task. Check Tasks before trying again."}
      </StudioStatus>
    );
  if (state.kind === "closed")
    return (
      <Button size="sm" variant="outline" onClick={() => move("open", "open")}>
        Review as task
      </Button>
    );
  if (query.isError || !query.data)
    return (
      <StudioStatus inline tone={query.isError ? "error" : "busy"}>
        {query.isError
          ? "Tasks or source unavailable. Refresh to check."
          : "Checking tasks…"}
      </StudioStatus>
    );
  const { source, action } = query.data;
  return (
    <div>
      <p>
        Shared with the team. Check the wording, project and owner before
        adding.{" "}
        {source
          ? "This links the decision."
          : "Room evidence stays private. Remove any sensitive details."}
      </p>
      <OperatorActionButton
        opened
        action={action}
        components={{
          ...STUDIO_OPERATOR_COMPONENTS,
          textDraft: (_, field) =>
            ["title", "text"].includes(field)
              ? {
                  value: fields[field] ?? "",
                  change: (value) => set((old) => ({ ...old, [field]: value })),
                }
              : undefined,
        }}
        onDiscardDraft={() => move("close", "closed")}
        onAction={async (request) => {
          if (
            !principal ||
            principal !== studioPrincipalId() ||
            !isRecord(request.input) ||
            request.actionId !== "create" ||
            request.input["expectedVisibility"] !== "shared" ||
            (project && request.input["project"] !== project)
          )
            throw new Error("Review the task again.");
          try {
            const result = await runDeclarativeWorkspaceAction(api, {
              workspaceId: board,
              action: {
                ...request,
                input: {
                  ...request.input,
                  ...(source
                    ? {
                        sourceDecisionId: source.id,
                        sourceDecisionHash: source.contentHash,
                      }
                    : {}),
                },
              },
            });
            if (isRecord(result) && result["status"]) return result;
            move("add", "added");
            await invalidateAfterWorkspaceAction(cache, board);
            return result;
          } catch (error) {
            // The server may already have saved the card. Never replay an ambiguous submission.
            move("doubt", "unconfirmed");
            throw error;
          }
        }}
      />
    </div>
  );
}
