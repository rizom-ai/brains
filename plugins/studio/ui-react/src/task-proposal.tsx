/** @jsxImportSource react */
import { Button } from "@brains/app-ui-react";
import { OperatorActionButton } from "@brains/operator-view-react";
import { isRecord } from "@brains/utils/is-record";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState, type ReactElement } from "react";
import { STUDIO_OPERATOR_COMPONENTS } from "./app-controls";
import { runDeclarativeWorkspaceAction } from "./mutations";
import { invalidateAfterWorkspaceAction } from "./queries";
import { useStudioApi } from "./studio-api-context";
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
  const [open, show] = useState(false);
  const api = useStudioApi();
  const principal = studioPrincipalId();
  const cache = useQueryClient();
  const [fields, set] = useState<Record<string, string>>({
    title: title.slice(0, 500),
  });
  const [receipt, tell] = useState("");
  const query = useQuery({
    queryKey: ["studio", "task-proposal", principal, project, decision],
    enabled: open && !!principal,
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
        throw new Error("Shared Board unavailable");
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
  if (receipt) return <small role="status">{receipt}</small>;
  if (!open)
    return (
      <Button size="sm" variant="outline" onClick={() => show(true)}>
        Review as card
      </Button>
    );
  if (query.isError || !query.data)
    return (
      <small role="status">
        {query.isError
          ? "Shared Board or source unavailable. Refresh to check."
          : "Checking Board…"}
      </small>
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
        onDiscardDraft={() => show(false)}
        onAction={async (request) => {
          if (
            !principal ||
            principal !== studioPrincipalId() ||
            !isRecord(request.input) ||
            request.actionId !== "create" ||
            request.input["expectedVisibility"] !== "shared" ||
            (project && request.input["project"] !== project)
          )
            throw new Error("Review the card again.");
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
            tell("Added to the Board.");
            await invalidateAfterWorkspaceAction(cache, board);
            return result;
          } catch (error) {
            // The server may already have saved the card. Never replay an ambiguous submission.
            tell("Check the Board before trying again.");
            throw error;
          }
        }}
      />
    </div>
  );
}
