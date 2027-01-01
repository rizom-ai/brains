import type { FormInboxAction, FormInboxActions } from "@brains/forms";
import { slugify } from "@brains/utils/string-utils";
import {
  internalFullScope,
  type ServiceRuntime,
} from "@brains/sdk/internal/service-runtime";
import {
  claimAsksGallery,
  claimedPaperstageId,
  paperstageClaimSchema,
  claimEmail,
  askEdited,
  galleryAsk,
  reviewAgain,
  keptClaim,
  keptClaimId,
  ownersClaims,
  paperstageClaimTarget,
  unclaimedReview,
  type PaperstageClaim,
} from "./claim";
import { versionOf, type EditRuntime } from "./edit";
import { pastedPaperstageSchema, type PastedPaperstage } from "./paste";
import {
  galleryMachine,
  galleryPlaceOf,
  keptForGood,
  lifetimeOf,
} from "./pasted-machine";
import { eachApart } from "./maintenance";
import { CLAIM_ID_PREFIX, PASTE_PAGE_PATH, keyOf } from "./state";
import { personKey } from "./access";
import type { PaperstageUse } from "./use";
import {
  SCOPE_REASON,
  expired,
  readPasted,
  type IntakeReads,
  type IntakeWrites,
} from "./intake-reads";

/** Every claim, or those naming one paperstage, read by this package for the reason given. */
async function readClaims(
  runtime: IntakeReads,
  reason: string,
  paperstageId?: string,
): Promise<PaperstageClaim[]> {
  const claims = await runtime.entityReads.listEntities({
    entityType: "paperstage-claim",
    options: {
      limit: 1000,
      filter: {
        visibilityScope: internalFullScope(reason),
        ...(paperstageId !== undefined && { contentContains: paperstageId }),
      },
    },
  });
  return claims.flatMap((entity) => {
    const claim = paperstageClaimSchema.safeParse(entity);
    return claim.success &&
      (paperstageId === undefined ||
        claimedPaperstageId(claim.data) === paperstageId)
      ? [claim.data]
      : [];
  });
}

/** Who owns a paperstage, by the person keys of the addresses it is kept with. */
async function ownersOf(
  runtime: IntakeReads,
  paperstageId: string,
): Promise<string[]> {
  return ownersClaims(
    await readClaims(
      runtime,
      "a paperstage is edited by its owner",
      paperstageId,
    ),
  ).flatMap((claim) => {
    const email = claimEmail(claim);
    return email === undefined ? [] : [personKey(email)];
  });
}

/**
 * The claim that brings an edited gallery paperstage back to the Inbox: its
 * newest gallery ask, else its newest claim.
 */
async function reviewedClaim(
  runtime: IntakeReads,
  paperstageId: string,
): Promise<PaperstageClaim | undefined> {
  const naming = (
    await readClaims(runtime, "an edited gallery paperstage is reviewed again")
  )
    .filter((claim) => claimedPaperstageId(claim) === paperstageId)
    .sort((a, b) => b.metadata.receivedAt.localeCompare(a.metadata.receivedAt));
  return naming.find(claimAsksGallery) ?? naming[0];
}

/**
 * What editing takes, through the entity service: pasted paperstages, and
 * the claims that name them with an address.
 */
export function editRuntime(
  runtime: IntakeWrites & {
    entityWrites: Pick<ServiceRuntime["entityWrites"], "createEntity">;
  } & Pick<ServiceRuntime, "classRuntimeState">,
  use?: Pick<PaperstageUse, "count">,
): EditRuntime {
  return {
    read: (id) => readPasted(runtime, id),
    write: async (next, expectedContentHash): Promise<boolean> => {
      const result = await runtime.entityWrites.updateEntity({
        entity: next,
        options: { expectedContentHash },
      });
      if (result.skipped) return false;
      // An edit saved: counted, and a count that fails is no failed save.
      await use?.count("edited").catch(() => undefined);
      return true;
    },
    reviewAgain: async (id, at): Promise<boolean> => {
      const claim = await reviewedClaim(runtime, id);
      const key = keyOf(id);
      if (!claim) {
        // No one claimed it: a to-do of its own, opened again on later edits.
        if (!key) return false;
        await runtime.entityWrites.createEntity({
          entity: {
            id: `${CLAIM_ID_PREFIX}-review-${key}`,
            entityType: "paperstage-claim",
            visibility: "restricted",
            ...unclaimedReview(id, `${PASTE_PAGE_PATH}/${key}`, at),
          },
        });
        return true;
      }
      const opened = await runtime.entityWrites.updateEntity({
        entity: { ...claim, ...reviewAgain(claim, at) },
        options: {
          expectedContentHash: claim.contentHash,
          carriesNoReadContent: true,
        },
      });
      // One that was open already is left as it is, which is no refusal.
      return opened.skipReason !== "content-conflict";
    },
    askEdited: async (id, at): Promise<void> => {
      const asking = (
        await readClaims(runtime, "an edited paperstage's to-do says so")
      ).filter(
        (claim) => claimedPaperstageId(claim) === id && galleryAsk(claim)?.open,
      );
      await Promise.all(
        asking.map((claim) =>
          runtime.entityWrites.updateEntity({
            entity: { ...claim, ...askEdited(claim, at) },
            options: {
              expectedContentHash: claim.contentHash,
              carriesNoReadContent: true,
            },
          }),
        ),
      );
    },
    ownersOf: (id) => ownersOf(runtime, id),
    keep: async (id, email, receivedAt): Promise<void> => {
      const key = keyOf(id);
      if (!key) return;
      const claimId = keptClaimId(key);
      try {
        await runtime.entityWrites.createEntity({
          entity: {
            id: claimId,
            entityType: "paperstage-claim",
            visibility: "restricted",
            ...keptClaim(email, id, `${PASTE_PAGE_PATH}/${key}`, receivedAt),
          },
          options: { conditionalWrite: { expectedRevision: null } },
        });
      } catch {
        // Already kept: a second request from the same browser wrote it first.
      }
      await applyClaim(runtime, claimId);
    },
    ownedBy: async (person): Promise<string[]> => {
      const claimed = (
        await readClaims(runtime, "a visitor's own claims are listed for them")
      ).flatMap((claim) => {
        const email = claimEmail(claim);
        if (email === undefined || personKey(email) !== person) return [];
        const id = claimedPaperstageId(claim);
        return id ? [id] : [];
      });
      const owned = await Promise.all(
        [...new Set(claimed)].map(async (id) =>
          (await ownersOf(runtime, id)).includes(person) ? [id] : [],
        ),
      );
      return owned.flat();
    },
    state: runtime.classRuntimeState,
  };
}

/** Take the end off a paperstage's record, if it names one. Safe to repeat. */
async function dropEnd(
  runtime: IntakeWrites,
  paperstage: PastedPaperstage,
): Promise<boolean> {
  if (paperstage.metadata.expiresAt === undefined) return true;
  const result = await runtime.entityWrites.updateEntity({
    entity: keptForGood(paperstage),
    options: {
      expectedContentHash: paperstage.contentHash,
      carriesNoReadContent: true,
    },
  });
  return !result.skipped;
}

/**
 * Removes pasted paperstages whose time ran out with no claim. One that was
 * published stays, and its record's end goes, so that it also stays when it
 * is taken back to a draft.
 */
export async function removeExpired(
  runtime: IntakeWrites,
  signal: AbortSignal,
  now: number = Date.now(),
): Promise<number> {
  const entities = await runtime.entityReads.listEntities({
    entityType: "paperstage",
    options: {
      limit: 1000,
      filter: { visibilityScope: internalFullScope(SCOPE_REASON) },
    },
  });
  let removed = 0;
  await eachApart(entities, signal, async (entity) => {
    if (!keyOf(entity.id)) return;
    const parsed = pastedPaperstageSchema.safeParse(entity);
    if (!parsed.success) return;
    if (lifetimeOf(parsed.data) === "kept") {
      await dropEnd(runtime, parsed.data);
      return;
    }
    if (!expired(parsed.data, now)) return;
    await runtime.entityWrites.deleteEntity({
      entityType: "paperstage",
      id: entity.id,
      options: { expectedContentHash: entity.contentHash },
    });
    removed++;
  });
  return removed;
}

/** A claim keeps its paperstage: the expiry goes. Safe to repeat. */
export async function applyClaim(
  runtime: IntakeWrites,
  claimId: string,
): Promise<boolean> {
  const entity = await runtime.entityReads.getEntity({
    entityType: "paperstage-claim",
    id: claimId,
    visibilityScope: internalFullScope("a claim is applied by its package"),
  });
  const claim = paperstageClaimSchema.safeParse(entity);
  if (!claim.success) return false;
  // A review to-do no one claimed keeps nothing.
  if (claimEmail(claim.data) === undefined) return false;
  const paperstageId = claimedPaperstageId(claim.data);
  const paperstage = paperstageId
    ? await readPasted(runtime, paperstageId)
    : null;
  return paperstage ? dropEnd(runtime, paperstage) : false;
}

/** Claims whose paperstage still expire, applied again: a claim stored while its
 * paperstage could not be written. */
export async function applyClaims(
  runtime: IntakeWrites,
  signal: AbortSignal,
): Promise<void> {
  const claims = await runtime.entityReads.listEntities({
    entityType: "paperstage-claim",
    options: {
      limit: 1000,
      filter: {
        visibilityScope: internalFullScope("a claim is applied by its package"),
      },
    },
  });
  await eachApart(claims, signal, (claim) => applyClaim(runtime, claim.id));
}

/**
 * The Inbox action that shows a claimed paperstage in the gallery, as it is
 * now: its id names the version, so an approval given for another shows
 * nothing.
 */
function showInGallery(paperstage: PastedPaperstage): FormInboxAction {
  return {
    id: `show-in-gallery-${versionOf(paperstage)}`,
    label: "Show in the gallery",
  };
}

/** A slug no published paperstage has yet: the title's, numbered when taken. */
async function freeSlug(runtime: IntakeReads, title: string): Promise<string> {
  const published = await runtime.entityReads.listEntities({
    entityType: "paperstage",
    options: { limit: 1000, filter: { visibilityScope: "public" } },
  });
  const taken = new Set(
    published.map((entity) => String(entity.metadata["slug"] ?? "")),
  );
  const base = slugify(title) || "paperstage";
  const numbered = (n: number): string => (n === 1 ? base : `${base}-${n}`);
  const first = Array.from({ length: taken.size + 1 }, (_, i) => i + 1).find(
    (n) => !taken.has(numbered(n)),
  );
  return numbered(first ?? taken.size + 1);
}

/** The claim's paperstage, while it still waits to be shown. */
async function waitingToShow(
  runtime: IntakeReads,
  claim: PaperstageClaim,
): Promise<PastedPaperstage | null> {
  const ask = galleryAsk(claim);
  if (!ask) return null;
  const id = claimedPaperstageId(claim);
  const paperstage = id ? await readPasted(runtime, id) : null;
  return paperstage &&
    galleryMachine.can(galleryPlaceOf(paperstage, ask), "show")
    ? paperstage
    : null;
}

/**
 * The owner's approval of a gallery ask: the claimed paperstage is published,
 * public under a slug of its own and kept for good, and the to-do is done.
 * Only the version the to-do offered: one edited since stays as it is, and
 * its to-do offers the new version.
 */
export function galleryActions(
  runtime: IntakeWrites,
): FormInboxActions<PaperstageClaim> {
  return {
    offered: async (
      claims,
    ): Promise<ReadonlyMap<string, FormInboxAction[]>> => {
      const waiting = await Promise.all(
        claims.map(async (claim): Promise<[string, FormInboxAction[]][]> => {
          const paperstage = await waitingToShow(runtime, claim);
          return paperstage ? [[claim.id, [showInGallery(paperstage)]]] : [];
        }),
      );
      return new Map(waiting.flat());
    },
    take: async (claim, actionId): Promise<boolean> => {
      const paperstage = await waitingToShow(runtime, claim);
      if (!paperstage || actionId !== showInGallery(paperstage).id)
        return false;
      const { metadata } = keptForGood(paperstage);
      const shown = await runtime.entityWrites.updateEntity({
        entity: {
          ...paperstage,
          visibility: "public",
          metadata: {
            ...metadata,
            slug: await freeSlug(runtime, metadata.title),
            status: "published",
            publishedAt: new Date().toISOString(),
          },
        },
        options: {
          expectedContentHash: paperstage.contentHash,
          carriesNoReadContent: true,
        },
      });
      if (shown.skipped) return false;
      await runtime.entityWrites.updateEntity({
        entity: { ...claim, ...paperstageClaimTarget.inbox.withHandled(claim) },
        options: {
          expectedContentHash: claim.contentHash,
          carriesNoReadContent: true,
        },
      });
      return true;
    },
  };
}
