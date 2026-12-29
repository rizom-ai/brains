import {
  internalFullScope,
  type ServiceRuntime,
} from "@brains/sdk/internal/service-runtime";
import { pastedPaperstageSchema, type PastedPaperstage } from "./paste";

/** What reading pasted paperstage and claims takes. */
export interface IntakeReads {
  entityReads: Pick<
    ServiceRuntime["entityReads"],
    "getEntity" | "listEntities"
  >;
}
/** What applying a claim or removing an expired paperstage takes. */
export interface IntakeWrites extends IntakeReads {
  entityWrites: Pick<
    ServiceRuntime["entityWrites"],
    "updateEntity" | "deleteEntity"
  >;
}
/** What serving a pasted paperstage's page takes. */
export type PageRuntime = IntakeReads &
  Pick<
    ServiceRuntime,
    "themeCSS" | "siteUrl" | "localSiteUrl" | "preferLocalUrls"
  >;

export const SCOPE_REASON =
  "pasted paperstages are read by their unguessable link";

export async function readPasted(
  runtime: IntakeReads,
  id: string,
): Promise<PastedPaperstage | null> {
  const entity = await runtime.entityReads.getEntity({
    entityType: "paperstage",
    id,
    visibilityScope: internalFullScope(SCOPE_REASON),
  });
  const parsed = pastedPaperstageSchema.safeParse(entity);
  return parsed.success ? parsed.data : null;
}

export const expired = (paperstage: PastedPaperstage, now: number): boolean =>
  paperstage.metadata.expiresAt !== undefined &&
  Date.parse(paperstage.metadata.expiresAt) <= now;
