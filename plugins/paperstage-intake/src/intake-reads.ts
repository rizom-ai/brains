import {
  internalFullScope,
  type ContentVisibility,
  type ServiceRuntime,
} from "@brains/sdk/internal/service-runtime";
import { pastedPaperstageSchema, type PastedPaperstage } from "./paste";
import { endOf } from "./pasted-machine";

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

/** The paperstage its page names by its slug, as a reader may see it: the published one, where a draft shares the slug. */
export async function talkNamed(
  runtime: IntakeReads,
  slug: string,
  visibilityScope: ContentVisibility,
): Promise<PastedPaperstage | undefined> {
  const entities = await runtime.entityReads.listEntities({
    entityType: "paperstage",
    options: { limit: 100, filter: { visibilityScope, metadata: { slug } } },
  });
  const named = entities.flatMap((entity) => {
    const parsed = pastedPaperstageSchema.safeParse(entity);
    return parsed.success ? [parsed.data] : [];
  });
  return named.find((talk) => talk.metadata.status === "published") ?? named[0];
}

/** Whether a paperstage's time ran out; a kept one has none. */
export function expired(paperstage: PastedPaperstage, now: number): boolean {
  const end = endOf(paperstage);
  return end !== undefined && Date.parse(end) <= now;
}
