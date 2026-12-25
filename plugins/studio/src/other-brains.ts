import {
  brainNameSchema,
  keptHereQuestion,
  leavesTheSite,
  onlyAdminKeepsHere,
  sameBrains,
  UNNAMED_BRAIN,
  type EntityJobOptions,
} from "@brains/contracts";
import type { BaseEntity } from "@brains/sdk/internal/entity-runtime";
import { withKeptHereConsent } from "@brains/sdk/internal/kept-here-consent";
import { internalFullScope } from "@brains/sdk/internal/service-runtime";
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

/** What a save says of the brains whose answers were put into the draft. */
export const writtenFromPayload: {
  writtenFrom: z.ZodOptional<z.ZodArray<typeof brainNameSchema>>;
  keepHere: z.ZodOptional<z.ZodLiteral<true>>;
} = {
  writtenFrom: z.array(brainNameSchema).max(50).optional(),
  /** The person was told that this public entry leaves the site for it. */
  keepHere: z.literal(true).optional(),
};

/** The brains a save names; one that is no contact counts, and has no name. */
export async function statedBrains(
  { entityService }: Pick<StudioContext, "entityService">,
  stated: readonly string[],
): Promise<string[]> {
  return Promise.all(
    stated.map(async (brain) => {
      const id = brain.toLowerCase();
      const contact =
        entityService.getEntityTypes().includes("agent") &&
        (await entityService.getEntity({
          entityType: "agent",
          id,
          visibilityScope: internalFullScope(
            "whether a brain an answer came from is a contact; nothing of it is returned",
          ),
        }));
      return contact ? id : UNNAMED_BRAIN;
    }),
  );
}

/**
 * What a save of another brain's answer needs first when the entry is
 * public: it leaves the site, which only an Admin undoes. So it is an
 * Admin's to do, once told.
 */
export function keptHereReview(
  access: StudioRequestAccess,
  stored: Pick<BaseEntity, "visibility" | "fromBrains">,
  brains: readonly string[],
  agreed: boolean,
): Response | undefined {
  if (!leavesTheSite(stored, brains)) return undefined;
  if (access.permissionLevel !== "admin")
    return jsonResponse({ error: onlyAdminKeepsHere(brains) }, 403);
  if (agreed) return undefined;
  return jsonResponse(
    {
      error: keptHereQuestion(brains),
      code: "kept-here",
      acknowledgement: "kept-here",
    },
    412,
  );
}

/** The options of a save `keptHereReview` let through, with what it settled. */
export function reviewedOptions<T extends EntityJobOptions>(
  stored: BaseEntity,
  brains: readonly string[],
  options: T,
): T {
  return leavesTheSite(stored, brains)
    ? withKeptHereConsent(stored, brains, options)
    : options;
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
