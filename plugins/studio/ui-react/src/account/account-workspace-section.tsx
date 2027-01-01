/** @jsxImportSource react */
import { OperatorViewRenderer } from "@brains/operator-view-react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import type { ReactElement } from "react";
import { STUDIO_OPERATOR_COMPONENTS } from "../app-controls";
import { runDeclarativeWorkspaceAction } from "../mutations";
import {
  invalidateAfterWorkspaceAction,
  workspaceQueryOptions,
  type StudioWorkspaceQuery,
} from "../queries";
import { useStudioApi } from "../studio-api-context";
import { studioEntityPath } from "../../../src/studio-paths";
import { readErrorMessage } from "../read-error";
import { StudioStatus } from "../studio-status";
import { AccountSection } from "./account-primitives";

/** A plugin's workspace placed on the Account: one of its sections. */
export interface AccountWorkspaceSection {
  id: string;
  pluginId: string;
  label: string;
}

/** The element id of a placed workspace's section. */
export function accountWorkspaceSectionId(workspaceId: string): string {
  return `account-workspace-${workspaceId.replace(/[^a-zA-Z0-9]+/g, "-")}`;
}

/**
 * A placed workspace, drawn as every workspace is, under the Account's own
 * section title: its view's description and status read beneath it.
 */
export function AccountWorkspaceSectionView(props: {
  workspace: AccountWorkspaceSection;
  query: StudioWorkspaceQuery;
  studioPath: string;
}): ReactElement {
  const { workspace, query, studioPath } = props;
  const api = useStudioApi();
  const queryClient = useQueryClient();
  const loaded = useQuery(workspaceQueryOptions(api, workspace.id, query));
  const data = loaded.data?.data;
  const intro = data
    ? [data.view.description, data.view.status?.label]
        .filter((part): part is string => !!part)
        .join(" · ")
    : undefined;
  return (
    <AccountSection
      id={accountWorkspaceSectionId(workspace.id)}
      title={workspace.label}
      intro={intro}
    >
      {data ? (
        <OperatorViewRenderer
          data={data}
          components={STUDIO_OPERATOR_COMPONENTS}
          renderHead={false}
          onOpenEntity={(entityType, id) =>
            window.location.assign(studioEntityPath(studioPath, entityType, id))
          }
          onAction={async (action) => {
            const result = await runDeclarativeWorkspaceAction(api, {
              workspaceId: workspace.id,
              action,
            });
            await invalidateAfterWorkspaceAction(queryClient, workspace.id);
            return result;
          }}
        />
      ) : loaded.error ? (
        <StudioStatus
          tone="error"
          placement="section"
          onRetry={() => void loaded.refetch()}
        >
          {readErrorMessage(loaded.error)}
        </StudioStatus>
      ) : (
        <StudioStatus tone="busy" placement="section">
          Loading {workspace.label}…
        </StudioStatus>
      )}
    </AccountSection>
  );
}
