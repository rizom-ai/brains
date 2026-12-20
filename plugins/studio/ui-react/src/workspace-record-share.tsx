/** @jsxImportSource react */
import { useQuery } from "@tanstack/react-query";
import { useState, type ReactElement } from "react";
import { studioKeys } from "./queries";
import { RecordSharing } from "./record-sharing";
import { useStudioApi } from "./studio-api-context";
import { StudioStatus } from "./studio-status";

/**
 * Share for the record a workspace has open, such as a Board card. The view
 * names the record; its access, title and version come from the editor's own
 * read, refreshed after every action in the workspace. Readers see later
 * changes, so a shared record says so where the changes are made.
 */
export function WorkspaceRecordShare({
  workspaceId,
  record,
}: {
  workspaceId: string;
  record: { entityType: string; id: string };
}): ReactElement | null {
  const api = useStudioApi();
  const [shared, setShared] = useState<{ hash: string; additional: boolean }>();
  const { data: entity } = useQuery({
    queryKey: [
      ...studioKeys.workspaceScope(workspaceId),
      "record",
      record.entityType,
      record.id,
    ],
    queryFn: () => api.fetchEntity(record.entityType, record.id),
  });
  if (!entity?.canShare) return null;
  const additional =
    shared?.hash === entity.contentHash
      ? shared.additional
      : Boolean(entity.audience);
  return (
    <>
      {(additional || entity.audienceUnknown) && (
        <StudioStatus>
          {entity.audienceUnknown
            ? "Could not verify who else can read this."
            : "Shared · Its readers see your changes."}
        </StudioStatus>
      )}
      <RecordSharing
        key={`${entity.entityType}:${entity.id}:${entity.contentHash}`}
        entity={entity}
        dirty={false}
        onChange={(next) =>
          setShared({ hash: entity.contentHash, additional: next })
        }
      />
    </>
  );
}
