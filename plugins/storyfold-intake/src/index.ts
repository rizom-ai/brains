import { formPackageDependencies } from "@brains/forms";
import {
  createStoryfoldAnswerPackage,
  createStoryfoldClaimPackage,
  createStoryfoldPastePackage,
} from "./plugin";

export {
  createStoryfoldAnswerPackage,
  createStoryfoldClaimPackage,
  createStoryfoldPastePackage,
  applyClaim,
  removeExpired,
  pastePageRoute,
} from "./plugin";
export type { IntakeReads, IntakeWrites, PageRuntime } from "./plugin";
export { PASTE_FORM, pastedStoryfoldTarget, pastedBody } from "./paste";
export type { PastedStoryfold } from "./paste";
export {
  CLAIM_FORM,
  storyfoldClaimEntity,
  storyfoldClaimTarget,
} from "./claim";
export type { StoryfoldClaim } from "./claim";
export {
  PASTE_LIFETIME_DAYS,
  PASTE_MAX_LENGTH,
  PASTE_PAGE_PATH,
  idOf,
  keyInLink,
  keyOf,
} from "./state";

/** The try-it page, writing pasted storyfold. */
export const storyfoldPastePackage: ReturnType<
  typeof createStoryfoldPastePackage
> = createStoryfoldPastePackage();
/** Claiming a pasted storyfold, with its claims in the owner's Inbox. */
export const storyfoldClaimPackage: ReturnType<
  typeof createStoryfoldClaimPackage
> = createStoryfoldClaimPackage();

/** What the paste service registers after: the storyfold type's package among them. */
export const STORYFOLD_PASTE_DEPENDENCIES: readonly string[] = Object.freeze(
  formPackageDependencies("storyfold"),
);
/** What the claim service registers after. */
export const STORYFOLD_CLAIM_DEPENDENCIES: readonly string[] = Object.freeze(
  formPackageDependencies("storyfold-claim"),
);

/** Answering on stage, for signed-in presenters. */
export const storyfoldAnswerPackage: ReturnType<
  typeof createStoryfoldAnswerPackage
> = createStoryfoldAnswerPackage();
export {
  ANSWER_PATH,
  ANSWERS_PER_HOUR,
  ANSWERS_PER_SHOWING,
  StoryfoldAnswers,
  type AnswerDeps,
} from "./answer";
