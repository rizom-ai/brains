import { sameBrains } from "@brains/contracts";
import type { BaseEntity } from "@brains/sdk/internal/entity-runtime";
import { z } from "@brains/utils/zod";
import {
  recordStudioMutationAudit,
  requireEntityAction,
  studioMutationOptions,
} from "./editor-access";
import type {
  EditorRouteOptions,
  StudioRequestAccess,
} from "./editor-contracts";
import { jsonResponse } from "./editor-response";
import { missing, withSharingWrite } from "./record-sharing";
import type { StudioContext } from "./studio-context";

/** What an entry's editor says of the brains whose words it was written from. */
export interface OtherBrainsDisclosure {
  /** Their domains. While it names any, no other brain and no public page reads it. */
  fromBrains?: string[];
  /** This person can let it go out again. */
  canClearFromBrains?: true;
}

export function otherBrainsDisclosure(
  access: StudioRequestAccess,
  { fromBrains }: Pick<BaseEntity, "fromBrains">,
): OtherBrainsDisclosure {
  // A Public account in a group works on the entry, not on whom it goes to.
  if (!fromBrains?.length || access.permissionLevel === "public") return {};
  return {
    fromBrains,
    ...(access.permissionLevel === "admin" && { canClearFromBrains: true }),
  };
}

export interface ClearFromBrainsRequest {
  entityType: string;
  id: string;
  /** The version the person saw: a newer one may say more of another brain. */
  contentHash: string;
  /** The brains the person was shown. A file's version stays the same when
   * another is added. */
  fromBrains: string[];
}
const requestSchema: z.ZodType<ClearFromBrainsRequest> = z.strictObject({
  entityType: z.string().min(1),
  id: z.string().min(1),
  contentHash: z.string().min(1),
  fromBrains: z.array(z.string()).min(1),
});

/**
 * An Admin decides an entry is the brain's own to pass on. Nothing else of
 * it changes, and the audit log keeps who decided. The route holds the
 * Admin and same-origin checks.
 */
export async function clearFromBrains(
  context: StudioContext,
  request: Request,
  access: StudioRequestAccess,
  recordAuditEvent: EditorRouteOptions["recordAuditEvent"],
): Promise<Response> {
  const input = requestSchema.safeParse(await request.json().catch(() => null));
  if (!input.success)
    return jsonResponse({ error: "Invalid sharing request" }, 400);
  const { entityType, id, contentHash } = input.data;
  if (!context.entityService.getEntityTypes().includes(entityType))
    return missing();
  const denied = await requireEntityAction(
    context,
    entityType,
    "update",
    access,
  );
  if (denied) return denied;
  const stale = (): Response =>
    jsonResponse(
      { error: "This entry changed since you opened it. Reopen it first." },
      409,
    );

  return withSharingWrite(context, input.data, async () => {
    const entity = await context.entityService.getEntityRaw({
      entityType,
      id,
      visibilityScope: access.visibilityScope,
      source: true,
    });
    if (!entity) return missing();
    if (entity.contentHash !== contentHash) return stale();
    const { fromBrains, ...own } = entity;
    if (!fromBrains?.length) return jsonResponse({ cleared: false });
    if (!sameBrains(fromBrains, input.data.fromBrains)) return stale();
    const result = await context.entityService.updateEntity({
      entity: own,
      options: {
        ...studioMutationOptions(access),
        expectedContentHash: contentHash,
        contentForm: "document",
        statesFromBrains: true,
      },
    });
    if (result.skipReason === "content-conflict") return stale();
    await recordStudioMutationAudit(
      recordAuditEvent,
      access,
      "update",
      "allowed",
      entityType,
      id,
      `other-brains-cleared: ${fromBrains.join(", ")}`,
    );
    return jsonResponse({ cleared: true });
  });
}
