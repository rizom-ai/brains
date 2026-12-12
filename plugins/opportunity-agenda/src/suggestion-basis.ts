import { sha256Hex } from "@brains/utils/hash";
import { markdownBody } from "@brains/utils/markdown-frontmatter";
import type { OpportunityMetadata } from "@brains/opportunity-pipeline";

/** The fields a suggested call is made from. */
type BasisFields = Pick<
  OpportunityMetadata,
  | "title"
  | "kind"
  | "applicant"
  | "organization"
  | "amount"
  | "deadline"
  | "url"
  | "nextStep"
>;

/**
 * A short hash of what a record's suggestion is prepared from: the fields
 * that bear on the call and the body. The status and the suggestion itself
 * are left out, so writing a suggestion never asks for another.
 */
export function suggestionBasis(record: {
  readonly content: string;
  readonly metadata: BasisFields;
}): string {
  const { metadata } = record;
  const inputs = [
    metadata.title,
    metadata.kind,
    metadata.organization ?? "",
    metadata.amount ?? "",
    metadata.deadline ?? "",
    metadata.url ?? "",
    metadata.applicant,
    metadata.nextStep ?? "",
    markdownBody(record.content, { trim: true }),
  ];
  return sha256Hex(JSON.stringify(inputs)).slice(0, 16);
}
