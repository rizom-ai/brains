import { EntityWriteConflictError } from "@brains/sdk/internal/entity-runtime";
import {
  firstPartyJobHandler,
  internalFullScope,
  type FirstPartyJobHandler,
  type ServiceEntityMutations,
} from "@brains/sdk/internal/service-runtime";
import { z } from "@brains/utils/zod";
import { readFaq } from "../lib/faq-body";
import {
  findSameFaq,
  prepareFaqMerge,
  type FaqStoreDeps,
} from "../lib/faq-store";
import { faqSchema, type FaqEntity } from "../schemas/faq";

export const faqReconcileJobSchema: z.ZodObject<{ entityId: z.ZodString }> =
  z.object({ entityId: z.string() });

export type FaqReconcileJobData = z.output<typeof faqReconcileJobSchema>;

export type FaqReconcileResult =
  | { outcome: "folded"; into: string }
  | { outcome: "unique" | "published" | "gone" | "changed" };

export interface FaqReconcileDeps extends FaqStoreDeps {
  entityService: FaqStoreDeps["entityService"] &
    Pick<ServiceEntityMutations, "getEntityWriteSnapshot" | "foldEntity">;
}

/** Whether `faq` is the one of a same-question pair that folds away. */
function foldsInto(faq: FaqEntity, other: FaqEntity): boolean {
  if (other.metadata.status === "published") return true;
  return faq.created === other.created
    ? faq.id > other.id
    : faq.created > other.created;
}

/**
 * Runs once a FAQ's embedding exists, when it can first be found by meaning.
 * Two captures of one question moments apart both create a FAQ, because
 * neither could see the other; this folds the duplicate draft into the FAQ
 * that stays. A draft folds into a published FAQ; of two drafts the newer
 * folds. Either member's job folds the pair the same way, so one "same"
 * verdict is enough. A published FAQ never folds.
 */
export function faqReconcileJob(deps: FaqReconcileDeps): FirstPartyJobHandler {
  return firstPartyJobHandler<FaqReconcileJobData>({
    type: "faq-reconcile",
    input: faqReconcileJobSchema,
    process: ({ input, signal }) => reconcileFaq(deps, input, signal),
  });
}

/** One FAQ folded into the one it repeats, or left as it is. */
export async function reconcileFaq(
  deps: FaqReconcileDeps,
  data: FaqReconcileJobData,
  signal?: AbortSignal,
): Promise<FaqReconcileResult> {
  {
    // As stored: it is searched and checked as the document it is.
    const source = await deps.entityService.getEntityWriteSnapshot({
      entityType: "faq",
      id: data.entityId,
      visibilityScope: internalFullScope("faq reconciliation"),
      source: true,
    });
    if (!source) return { outcome: "gone" };
    const faq = faqSchema.parse(source.entity);
    if (faq.metadata.status === "published") return { outcome: "published" };

    const same = await findSameFaq(deps, {
      content: faq.content,
      visibility: faq.visibility,
      excludeIds: [faq.id],
      signal,
    });
    signal?.throwIfAborted();
    if (!same) return { outcome: "unique" };
    const question = readFaq(same, "document").frontmatter.question;
    const attempt = async (
      attemptsLeft: number,
    ): Promise<FaqReconcileResult> => {
      // Refresh only the same question and visibility that semantic matching
      // admitted. Concurrent answer/count edits can still be merged safely.
      const target = await deps.entityService.getEntityWriteSnapshot({
        entityType: "faq",
        id: same.id,
        visibilityScope: faq.visibility,
        source: true,
      });
      if (!target) return { outcome: "changed" };
      const destination = faqSchema.parse(target.entity);
      if (
        destination.visibility !== faq.visibility ||
        readFaq(destination, "document").frontmatter.question !== question
      )
        return { outcome: "changed" };
      // Either member's job folds the pair; this job's FAQ stays at the
      // revision it read, whichever way round it folds.
      const mine = { faq, revision: source.revision };
      const theirs = { faq: destination, revision: target.revision };
      const [away, stays] = foldsInto(faq, destination)
        ? [mine, theirs]
        : [theirs, mine];
      const { frontmatter, answer, alternatives } = readFaq(
        away.faq,
        "document",
      );
      try {
        await deps.entityService.foldEntity({
          source: {
            entityType: "faq",
            id: away.faq.id,
            expectedRevision: away.revision,
          },
          targetRevision: stays.revision,
          entity: prepareFaqMerge(stays.faq, "document", {
            asks: frontmatter.asked,
            alternatives: [{ answer }, ...alternatives],
          }),
        });
      } catch (error) {
        // Never compensate a possible committed fold by recreating its source.
        if (!(error instanceof EntityWriteConflictError)) throw error;
        const currentSource = await deps.entityService.getEntityWriteSnapshot({
          entityType: "faq",
          id: faq.id,
          visibilityScope: faq.visibility,
        });
        if (currentSource?.revision !== source.revision)
          return { outcome: "changed" };
        if (attemptsLeft <= 1)
          throw new Error(`FAQ ${same.id} kept changing during fold`, {
            cause: error,
          });
        return attempt(attemptsLeft - 1);
      }
      return { outcome: "folded", into: stays.faq.id };
    };
    return attempt(3);
  }
}
