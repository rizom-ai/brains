import { formPackageDependencies } from "@brains/forms";
import { z } from "@brains/utils/zod";
import { DEFAULT_DAILY_SPEND_CAP_USD } from "./spend";
import {
  createPaperstageAnswerPackage,
  createPaperstageClaimPackage,
  createPaperstagePastePackage,
} from "./plugin";

export {
  createPaperstageAnswerPackage,
  createPaperstageClaimPackage,
  createPaperstagePastePackage,
  applyClaim,
  galleryActions,
  removeExpired,
  pastePageRoute,
} from "./plugin";
export type { IntakeReads, IntakeWrites, PageRuntime } from "./plugin";
export { PASTE_FORM, pastedPaperstageTarget, pastedBody } from "./paste";
export type { PastedPaperstage } from "./paste";
export {
  DEFAULT_DAILY_SPEND_CAP_USD,
  PAID_CALL_COST_MICRO_USD,
  SpendBudget,
} from "./spend";
export type { PaidCall } from "./spend";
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

/**
 * The intake's configuration: the forms engine's own settings, and what
 * the brain may spend on paid calls (drawing, writing) in a UTC day:
 * `spend: { dailyCapUsd: 5 }`. Answers on stage hold to the same cap.
 */
export const paperstageIntakeConfigSchema: z.ZodObject<{
  spend: z.ZodOptional<z.ZodObject<{ dailyCapUsd: z.ZodNumber }>>;
}> = z.object({
  spend: z.object({ dailyCapUsd: z.number().positive() }).optional(),
});

/** The intake's configuration split: what the forms engine takes, and the day's cap. */
export function paperstageIntakeConfig(
  config: Record<string, unknown> | undefined,
): {
  forms: Record<string, unknown>;
  dailySpendCapUsd: number;
} {
  const { spend, ...forms } = config ?? {};
  const parsed = paperstageIntakeConfigSchema.parse({ spend });
  return {
    forms,
    dailySpendCapUsd: parsed.spend?.dailyCapUsd ?? DEFAULT_DAILY_SPEND_CAP_USD,
  };
}

/** What the paste service registers after: the paperstage type's package among them. */
export const PAPERSTAGE_PASTE_DEPENDENCIES: readonly string[] = Object.freeze(
  formPackageDependencies("paperstage"),
);
/** What the claim service registers after. */
export const PAPERSTAGE_CLAIM_DEPENDENCIES: readonly string[] = Object.freeze(
  formPackageDependencies("paperstage-claim"),
);

/** Answering on stage, for signed-in presenters. */
export const paperstageAnswerPackage: ReturnType<
  typeof createPaperstageAnswerPackage
> = createPaperstageAnswerPackage();
export {
  ANSWER_PATH,
  ANSWERS_PER_HOUR,
  ANSWERS_PER_SHOWING,
  PaperstageAnswers,
  type AnswerDeps,
} from "./answer";
