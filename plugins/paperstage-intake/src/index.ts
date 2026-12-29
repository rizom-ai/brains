import { formPackageDependencies } from "@brains/forms";
import {
  createPaperstageAnswerPackage,
  createPaperstageClaimPackage,
  createPaperstagePastePackage,
} from "./plugin";
import { createPaperstageDrawingsPackage } from "./shelf-tools";
import { createPaperstageWaitlistPackage } from "./waitlist-studio";
import { createPaperstageUsePackage } from "./use-studio";

export {
  createPaperstageAnswerPackage,
  createPaperstageClaimPackage,
  createPaperstagePastePackage,
} from "./plugin";
export { applyClaim, galleryActions, removeExpired } from "./intake-claims";
export { pastePageRoute } from "./intake-pages";
export type { IntakeReads, IntakeWrites, PageRuntime } from "./intake-reads";
export { PASTE_FORM, pastedPaperstageTarget, pastedBody } from "./paste";
export type { PastedPaperstage } from "./paste";
export { createPaperstageDrawingsPackage } from "./shelf-tools";
export { PAID_CALL_COST_MICRO_USD, busPaidCalls } from "./paid-calls";
export type { PaidCall, PaidCalls, PaidReservation } from "./paid-calls";
export {
  CLAIM_FORM,
  paperstageClaimEntity,
  paperstageClaimTarget,
} from "./claim";
export type { PaperstageClaim } from "./claim";
export {
  PASTE_LIFETIME_DAYS,
  PASTE_MAX_LENGTH,
  PASTE_PAGE_PATH,
  idOf,
  keyInLink,
  keyOf,
} from "./state";

/** The try-it page, writing pasted paperstage. */
export const paperstagePastePackage: ReturnType<
  typeof createPaperstagePastePackage
> = createPaperstagePastePackage();
/** Claiming a pasted paperstage, with its claims in the owner's Inbox. */
export const paperstageClaimPackage: ReturnType<
  typeof createPaperstageClaimPackage
> = createPaperstageClaimPackage();

/** What the paste service registers after: the paperstage type's package among them. */
export const PAPERSTAGE_PASTE_DEPENDENCIES: readonly string[] = Object.freeze(
  formPackageDependencies("paperstage"),
);
/** What the claim service registers after. */
export const PAPERSTAGE_CLAIM_DEPENDENCIES: readonly string[] = Object.freeze(
  formPackageDependencies("paperstage-claim"),
);

/** The owner's tools for drawing the shelves in every family. */
export const paperstageDrawingsPackage: ReturnType<
  typeof createPaperstageDrawingsPackage
> = createPaperstageDrawingsPackage();

/** Answering on stage, for signed-in presenters. */
export const paperstageAnswerPackage: ReturnType<
  typeof createPaperstageAnswerPackage
> = createPaperstageAnswerPackage();
export {
  ANSWER_PATH,
  ANSWERS_PER_SHOWING,
  PaperstageAnswers,
  type AnswerDeps,
} from "./answer";

/** The paid waitlist's count in Studio; the try-it page keeps the list. */
export const paperstageWaitlistPackage: ReturnType<
  typeof createPaperstageWaitlistPackage
> = createPaperstageWaitlistPackage();
export {
  PaidWaitlist,
  WAITLIST_LIMITS,
  WAITLIST_NOTICE,
  WAITLIST_PATH,
  countWaitlist,
} from "./waitlist";

/** Paperstage's use in Studio, in counts; the try-it page counts it. */
export const paperstageUsePackage: ReturnType<
  typeof createPaperstageUsePackage
> = createPaperstageUsePackage();
export { PaperstageUse, USE_LIMITS, loadUse } from "./use";
