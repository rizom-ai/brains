import { canDelegate } from "./room-assignment-contract";
import type { StudioContext } from "./studio-context";
import type { StudioRequestAccess } from "./editor-contracts";
import type { AssignmentOrigin } from "./room-assignment-contract";
import { getTypeCapabilities } from "./editor-access";
import { ownView } from "./group-notes";
export async function approvedHandoff(
  context: StudioContext,
  access: StudioRequestAccess,
  origin: AssignmentOrigin,
): Promise<boolean> {
  if (!(await getTypeCapabilities(context, "assignment", access))?.canRead)
    return false;
  const row = await context.entityService.getEntity({
    entityType: "assignment",
    id: origin.id,
    ...(await ownView(context, access)),
    source: true,
  });
  return (
    !!row &&
    row.contentHash === origin.hash &&
    canDelegate(row.metadata, access.principal.userId)
  );
}
