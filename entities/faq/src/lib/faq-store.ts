import {
  findNearestEntity,
  outsidePeerContent,
  type ContentVisibility,
  type ServiceAI,
  type ServiceEntityReads,
  type ServiceEntityWrites,
} from "@brains/sdk/internal/service-runtime";
import type { EntityContentForm } from "@brains/contracts";
import { z } from "@brains/utils/zod";
import { faqRecord, readFaq } from "./faq-body";
import {
  faqSchema,
  type FaqAlternative,
  type FaqEntity,
  type FaqFrontmatter,
} from "../schemas/faq";

/**
 * Default cosine distance between FAQ markdowns within which they may ask the
 * same question. Stored FAQs are embedded as markdown, so a FAQ is measured in
 * that form too. Measured paraphrases sit at 0.03–0.14 and a different question
 * on the same subject at 0.40+, but opposites ("publish" vs "unpublish") sit at
 * 0.195: distance only shortlists, and the same-question check decides.
 */
export const SAME_QUESTION_DISTANCE = 0.25;

/** Opening line of the same-question check prompt. */
export const SAME_QUESTION_CHECK =
  "Do these two FAQ entries ask the same question?";

const sameQuestionVerdictSchema = z.object({
  same: z
    .boolean()
    .describe(
      "True only when one answer serves anyone asking either question.",
    ),
});

/** One short AI call: would one answer serve both FAQ entries? */
export async function isSameQuestion(
  ai: Pick<ServiceAI, "generateObject">,
  incoming: string,
  stored: string,
  signal?: AbortSignal,
): Promise<boolean> {
  const { object } = await ai.generateObject(
    [
      SAME_QUESTION_CHECK,
      "Answer yes only when a single answer serves anyone asking either one.",
      "Questions about opposite or different actions are different questions, even when worded almost alike: publish vs unpublish, enable vs disable, add vs remove.",
      "",
      "New entry:",
      incoming,
      "",
      "Existing entry:",
      stored,
    ].join("\n"),
    sameQuestionVerdictSchema,
    signal,
  );
  return object.same;
}

/** Writes a merge tries before failing the job so the queue retries it. */
const MERGE_ATTEMPTS = 3;

export interface FaqStoreDeps {
  entityService: Pick<ServiceEntityReads, "getEntity"> &
    Pick<ServiceEntityWrites, "updateEntity">;
  searchWithDistances: ServiceEntityReads["searchWithDistances"];
  /** Largest distance at which two FAQs may ask the same question. */
  sameQuestionDistance: number;
  ai: Pick<ServiceAI, "generateObject">;
}

/** A stored FAQ of exactly `visibility` that asks the question `content` asks. */
export function findSameFaq(
  deps: FaqStoreDeps,
  request: {
    content: string;
    visibility: ContentVisibility;
    excludeIds?: string[];
    /** Cancels the same-question checks, as a job past its deadline. */
    signal?: AbortSignal | undefined;
  },
): Promise<FaqEntity | undefined> {
  // The FAQs it is compared with put nothing in what is written.
  return outsidePeerContent(() =>
    findNearestEntity(
      {
        searchWithDistances: deps.searchWithDistances,
        // As stored: a FAQ is searched and checked as the document it is
        // embedded as.
        getEntity: async (getRequest) => {
          const entity = await deps.entityService.getEntity({
            ...getRequest,
            source: true,
          });
          return entity ? faqSchema.parse(entity) : null;
        },
      },
      {
        query: request.content,
        entityType: "faq",
        maxDistance: deps.sameQuestionDistance,
        visibility: request.visibility,
        ...(request.excludeIds ? { excludeIds: request.excludeIds } : {}),
        confirm: (candidate) =>
          isSameQuestion(
            deps.ai,
            request.content,
            candidate.content,
            request.signal,
          ),
      },
    ),
  );
}

/**
 * Counts `merge.asks` more askings on `faq`, writing only over the version
 * that was read. A concurrent merge makes the write stale; the FAQ is re-read
 * and the merge reapplied. The FAQ keeps its answer; merged answers that
 * differ from it and from its alternatives join the alternatives in the body.
 * False when the FAQ disappeared or its visibility/question no longer matches
 * the snapshot that admitted this merge. A fresh hash grants no wider scope.
 * The FAQ is read as stored (`source: true`), as `findSameFaq` reads it.
 */
export async function mergeIntoFaq(
  deps: FaqStoreDeps,
  faq: FaqEntity,
  merge: { asks: number; alternatives?: FaqAlternative[] },
  attemptsLeft: number = MERGE_ATTEMPTS,
): Promise<boolean> {
  const { frontmatter } = readFaq(faq, "document");
  const visibility = faq.visibility;
  const result = await deps.entityService.updateEntity({
    entity: prepareFaqMerge(faq, "document", merge),
    options: {
      expectedContentHash: faq.contentHash,
      bodyWrittenBy: "brain",
      // With no other answer to keep, it only counts.
      ...(!merge.alternatives?.length && { carriesNoReadContent: true }),
    },
  });
  if (result.skipReason !== "content-conflict") return true;
  if (attemptsLeft <= 1) {
    throw new Error(`FAQ ${faq.id} kept changing during merge`);
  }

  const read = await deps.entityService.getEntity({
    entityType: "faq",
    id: faq.id,
    visibilityScope: visibility,
    source: true,
  });
  const current = read ? faqSchema.parse(read) : null;
  if (
    current?.visibility !== visibility ||
    readFaq(current, "document").frontmatter.question !== frontmatter.question
  )
    return false;
  return mergeIntoFaq(deps, current, merge, attemptsLeft - 1);
}

/**
 * Prepare once; the caller chooses a single-entity CAS or atomic pair write.
 * `form` is the form the caller read the FAQ in.
 */
export function prepareFaqMerge(
  faq: FaqEntity,
  form: EntityContentForm,
  merge: { asks: number; alternatives?: FaqAlternative[] },
): FaqEntity {
  const { frontmatter, answer, sources, alternatives } = readFaq(faq, form);
  const known = [
    answer,
    ...alternatives.map((alternative) => alternative.answer),
  ];
  const newAlternatives = (merge.alternatives ?? []).filter(
    (alternative) =>
      !known.some((text) => text.trim() === alternative.answer.trim()),
  );
  const merged: FaqFrontmatter = {
    ...frontmatter,
    asked: frontmatter.asked + merge.asks,
  };
  return {
    ...faq,
    ...faqRecord(
      merged,
      answer,
      [...alternatives, ...newAlternatives],
      sources,
    ),
  };
}
