import {
  keptHereNotice,
  leavesTheSite,
  namedBrains,
  UNNAMED_BRAIN,
  WRITE_APART_REMEDY,
  type ContentVisibility,
  type EntityJobOptions,
} from "@brains/contracts";
import {
  internalFullScope,
  ownWordsRefusal,
  type BaseEntity,
} from "@brains/entity-service";
import { withKeptHereConsent } from "@brains/entity-service/kept-here-consent";
import type { actingPermissionLevel, ToolResponse } from "@brains/mcp-service";
import {
  inheritPeerContent,
  peerContentAsk,
  peerContentRead,
  withPeerContentAgreed,
} from "@brains/operation-context";
import type { SystemServices } from "./types";

/**
 * What a write from other brains' words needs of the person before it
 * happens. A public entry so written leaves the site, so nobody does it
 * unawares: a chat's approval says it, and a direct call says so itself.
 */

/** The inputs of a system write that say what it was written from. */
export interface PeerContentInput {
  confirmed?: true | undefined;
  keepHere?: true | undefined;
  /** In an approval, the brains the person was told of. */
  keptHereFor?: string[] | undefined;
  writtenFrom?: string[] | undefined;
}

/** What a write is told of the words it is made from. */
export interface PeerContentConsent {
  /** Refused, whoever agrees. */
  refusal?: ToolResponse;
  /** The entry would stay here, and the person is told so. */
  notice?: string;
  /** The brains the notice names. */
  brains?: readonly string[];
}

/** The type a brain keeps the brains it knows under, each by its domain. */
const CONTACT_TYPE = "agent";

const failure = (error: string): ToolResponse => ({ success: false, error });

/**
 * Count the brains the caller names as read for what it writes. An assistant
 * outside this brain read them in calls of its own, which nobody here can
 * see. It only ever adds to what this call read, and names only brains this
 * brain has as contacts: any other name is refused.
 */
export async function noteWrittenFrom(
  { entityService }: Pick<SystemServices, "entityService">,
  { writtenFrom }: PeerContentInput,
): Promise<ToolResponse | undefined> {
  if (!writtenFrom) return undefined;
  const known = await Promise.all(
    writtenFrom.map(
      async (brain) =>
        brain === UNNAMED_BRAIN ||
        (entityService.hasEntityType(CONTACT_TYPE) &&
          (await entityService.getEntity({
            entityType: CONTACT_TYPE,
            id: brain.toLowerCase(),
            visibilityScope: internalFullScope(
              "whether a brain named as a source is a contact; nothing of it is returned",
            ),
          })) !== null),
    ),
  );
  const unknown = writtenFrom.filter((_brain, index) => !known[index]);
  if (unknown.length > 0)
    return failure(
      `Nothing was saved. This brain has no contact ${namedBrains(unknown)}. In writtenFrom, name only brains it has as contacts, or "${UNNAMED_BRAIN}" for one it has not.`,
    );
  inheritPeerContent(writtenFrom.map((brain) => brain.toLowerCase()));
  return undefined;
}

/**
 * Why a caller may not say this of a public entry. Naming a brain takes the
 * entry off the site, and only an Admin puts it back, so on the word of the
 * caller alone it is an Admin's to do. What this call itself read counts
 * whoever calls.
 */
export function statedOnPublicRefusal(
  entity: Pick<BaseEntity, "visibility" | "fromBrains">,
  { writtenFrom }: PeerContentInput,
  acting: ReturnType<typeof actingPermissionLevel>,
  read: readonly string[],
): ToolResponse | undefined {
  const stated = (writtenFrom ?? []).some(
    (brain) => !read.includes(brain.toLowerCase()),
  );
  return stated &&
    acting !== "admin" &&
    entity.visibility === "public" &&
    !entity.fromBrains?.length
    ? failure(
        "Nothing was saved. Only an Admin may say that a public entry was written from what another brain shared, since that takes it off the site. Save the text as a new entry instead.",
      )
    : undefined;
}

/** What to say of an entry about to be written, `stored` as it is now. */
export function peerContentConsent(
  { entityRegistry }: Pick<SystemServices, "entityRegistry">,
  entry: { entityType: string; visibility: ContentVisibility | undefined },
  stored?: Pick<BaseEntity, "visibility" | "fromBrains">,
): PeerContentConsent {
  const brains = peerContentRead();
  const refused = ownWordsRefusal(entityRegistry, entry, brains);
  if (refused) return { refusal: failure(refused) };
  const { fixedVisibility } = entityRegistry.getEntityTypeConfig(
    entry.entityType,
  );
  const visibility = fixedVisibility ?? entry.visibility ?? "public";
  // Told of an entry on the site now, whoever reads it after, and of one
  // that was to go there.
  return leavesTheSite(
    { visibility, fromBrains: stored?.fromBrains },
    brains,
  ) ||
    (stored && leavesTheSite(stored, brains))
    ? { notice: keptHereNotice(brains), brains }
    : {};
}

/** Why the call stops here, when it does: refused, or not yet agreed to. */
export function consentMissing(
  { refusal, notice, brains = [] }: PeerContentConsent,
  input: PeerContentInput,
): ToolResponse | undefined {
  if (refusal) return refusal;
  if (!notice) return undefined;
  const { keptHereFor } = input;
  // The conversation may have read more since the approval was asked for.
  if (keptHereFor && brains.some((brain) => !keptHereFor.includes(brain)))
    return failure(
      `Nothing was saved. The approval did not name every brain this was written from. ${notice} Request it again.`,
    );
  if (input.keepHere) return undefined;
  // A request for approval tells the person, who then decides.
  if (!input.confirmed && peerContentAsk() !== "input") return undefined;
  return failure(
    `Nothing was saved. ${notice} If the person wants that, call again with keepHere: true. ${WRITE_APART_REMEDY}`,
  );
}

/** A confirmation that says the entry stays here, and replays that it may. */
export function withConsentAsked<
  T extends {
    summary: string;
    completionSummary?: string;
    preview: string;
    args: Record<string, unknown>;
  },
>({ notice }: PeerContentConsent, input: PeerContentInput, request: T): T {
  const args = {
    ...request.args,
    ...(input.writtenFrom && { writtenFrom: input.writtenFrom }),
    ...(notice && { keepHere: true }),
  };
  if (!notice) return { ...request, args };
  return {
    ...request,
    summary: `${request.summary} ${notice}`,
    ...(request.completionSummary !== undefined && {
      completionSummary: `${request.completionSummary} It stays in this brain until an admin chooses Allow sharing in its Details in Studio.`,
    }),
    preview: `${request.preview}\nStays in this brain: ${notice} ${WRITE_APART_REMEDY}`,
    args,
  };
}

/**
 * The options of an update the person agreed to: they were told of the entry
 * in the request they approved, or the call says keepHere for them. Without
 * a notice there was nothing to agree to, and the options stay as they are.
 */
export function agreedOptions<T extends EntityJobOptions>(
  { brains }: PeerContentConsent,
  input: PeerContentInput,
  entry: { entityType: string; id: string },
  options: T,
): T {
  return brains && input.keepHere
    ? withKeptHereConsent(entry, brains, options)
    : options;
}

/** Write what the person agreed to. */
export const writeAgreed: <T>(run: () => T) => T = withPeerContentAgreed;
