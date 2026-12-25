import {
  keptHereNotice,
  WRITE_APART_REMEDY,
  type ContentVisibility,
} from "@brains/contracts";
import { ownWordsRefusal, type BaseEntity } from "@brains/entity-service";
import type { ToolResponse } from "@brains/mcp-service";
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
  writtenFrom?: string[] | undefined;
}

/** What a write is told of the words it is made from. */
export interface PeerContentConsent {
  /** Refused, whoever agrees. */
  refusal?: ToolResponse;
  /** The entry would stay here, and the person is told so. */
  notice?: string;
}

const failure = (error: string): ToolResponse => ({ success: false, error });

/**
 * Count the brains the caller names as read for what it writes. An assistant
 * outside this brain read them in calls of its own, which nobody here can
 * see. It only ever adds to what this call read.
 */
export function noteWrittenFrom({ writtenFrom }: PeerContentInput): void {
  if (writtenFrom) inheritPeerContent(writtenFrom);
}

/** What to say of an entry about to be written, `stored` as it is now. */
export function peerContentConsent(
  { entityRegistry }: Pick<SystemServices, "entityRegistry">,
  entry: { entityType: string; visibility: ContentVisibility | undefined },
  stored?: Pick<BaseEntity, "fromBrains">,
): PeerContentConsent {
  const brains = peerContentRead();
  const refused = ownWordsRefusal(entityRegistry, entry, brains);
  if (refused) return { refusal: failure(refused) };
  const { fixedVisibility } = entityRegistry.getEntityTypeConfig(
    entry.entityType,
  );
  const visibility = fixedVisibility ?? entry.visibility ?? "public";
  return brains.length > 0 &&
    visibility === "public" &&
    !stored?.fromBrains?.length
    ? { notice: keptHereNotice(brains) }
    : {};
}

/** Why the call stops here, when it does: refused, or not yet agreed to. */
export function consentMissing(
  { refusal, notice }: PeerContentConsent,
  input: PeerContentInput,
): ToolResponse | undefined {
  if (refusal) return refusal;
  if (!notice || input.keepHere) return undefined;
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

/** Write what the person agreed to. */
export const writeAgreed: <T>(run: () => T) => T = withPeerContentAgreed;
