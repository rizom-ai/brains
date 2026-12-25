import { type FormInboxActions } from "@brains/forms";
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
  reviewAgain,
  keptClaim,
  paperstageClaimTarget,
  unclaimedReview,
  type PaperstageClaim,
} from "./claim";
import { type EditRuntime } from "./edit";
import { pastedPaperstageSchema, type PastedPaperstage } from "./paste";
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

/** Every claim, read by this package for the reason given. */
async function allClaims(
  runtime: IntakeReads,
  reason: string,
): Promise<PaperstageClaim[]> {
  const claims = await runtime.entityReads.listEntities({
    entityType: "paperstage-claim",
    options: {
      limit: 1000,
      filter: {
        visibilityScope: internalFullScope(reason),
      },
    },
  });
  return claims.flatMap((entity) => {
    const claim = paperstageClaimSchema.safeParse(entity);
    return claim.success ? [claim.data] : [];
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
    await allClaims(runtime, "an edited gallery paperstage is reviewed again")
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
    reviewAgain: async (id): Promise<void> => {
      const claim = await reviewedClaim(runtime, id);
      const key = keyOf(id);
      if (!claim) {
        // No one claimed it: a to-do of its own, opened again on later edits.
        if (key)
          await runtime.entityWrites.createEntity({
            entity: {
              id: `${CLAIM_ID_PREFIX}-review-${key}`,
              entityType: "paperstage-claim",
              visibility: "restricted",
              ...unclaimedReview(
                id,
                `${PASTE_PAGE_PATH}/${key}`,
                new Date().toISOString(),
              ),
            },
          });
        return;
      }
      await runtime.entityWrites.updateEntity({
        entity: { ...claim, ...reviewAgain(claim) },
        options: {
          expectedContentHash: claim.contentHash,
          carriesNoReadContent: true,
        },
      });
    },
    claimantsOf: async (id): Promise<string[]> =>
      (await allClaims(runtime, "a paperstage is kept by one address"))
        .filter((claim) => claimedPaperstageId(claim) === id)
        .flatMap((claim) => {
          const email = claimEmail(claim);
          return email === undefined ? [] : [personKey(email)];
        }),
    keep: async (id, email, receivedAt): Promise<void> => {
      const key = keyOf(id);
      if (!key) return;
      const claimId = `${CLAIM_ID_PREFIX}-kept-${key}`;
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
    claimedBy: async (person): Promise<string[]> =>
      (
        await allClaims(runtime, "a visitor's own claims are listed for them")
      ).flatMap((claim) => {
        const email = claimEmail(claim);
        if (email === undefined || personKey(email) !== person) return [];
        const id = claimedPaperstageId(claim);
        return id ? [id] : [];
      }),
    state: runtime.classRuntimeState,
  };
}

/** Removes pasted paperstage whose time ran out without a claim. */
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
  for (const entity of entities) {
    signal.throwIfAborted();
    if (!keyOf(entity.id)) continue;
    const parsed = pastedPaperstageSchema.safeParse(entity);
    if (!parsed.success || !expired(parsed.data, now)) continue;
    await runtime.entityWrites.deleteEntity({
      entityType: "paperstage",
      id: entity.id,
      options: { expectedContentHash: entity.contentHash },
    });
    removed++;
  }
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
  if (!paperstage) return false;
  if (paperstage.metadata.expiresAt === undefined) return true;
  const { expiresAt: _kept, ...metadata } = paperstage.metadata;
  const result = await runtime.entityWrites.updateEntity({
    entity: { ...paperstage, metadata },
    options: {
      expectedContentHash: paperstage.contentHash,
      carriesNoReadContent: true,
    },
  });
  return !result.skipped;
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
  for (const claim of claims) {
    signal.throwIfAborted();
    await applyClaim(runtime, claim.id);
  }
}

/** The Inbox action that shows a claimed paperstage in the gallery. */
const SHOW_IN_GALLERY = { id: "show-in-gallery", label: "Show in the gallery" };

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
  if (!claimAsksGallery(claim)) return null;
  const id = claimedPaperstageId(claim);
  const paperstage = id ? await readPasted(runtime, id) : null;
  return paperstage && paperstage.metadata.status !== "published"
    ? paperstage
    : null;
}

/**
 * The owner's approval of a gallery ask: the claimed paperstage is published,
 * public under a slug of its own and kept for good, and the to-do is done.
 */
export function galleryActions(
  runtime: IntakeWrites,
): FormInboxActions<PaperstageClaim> {
  return {
    offered: async (
      claims,
    ): Promise<ReadonlyMap<string, (typeof SHOW_IN_GALLERY)[]>> => {
      const waiting = await Promise.all(
        claims.map(async (claim) =>
          (await waitingToShow(runtime, claim)) ? [claim.id] : [],
        ),
      );
      return new Map(waiting.flat().map((id) => [id, [SHOW_IN_GALLERY]]));
    },
    take: async (claim, actionId): Promise<boolean> => {
      if (actionId !== SHOW_IN_GALLERY.id) return false;
      const paperstage = await waitingToShow(runtime, claim);
      if (!paperstage) return false;
      const { expiresAt: _kept, ...metadata } = paperstage.metadata;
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
