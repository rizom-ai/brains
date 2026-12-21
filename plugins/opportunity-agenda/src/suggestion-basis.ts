import { sha256Hex } from "@brains/utils/hash";
import { markdownBody } from "@brains/utils/markdown-frontmatter";
import type { OpportunityMetadata } from "@brains/opportunity-pipeline";
import type { EntityContentForm } from "@brains/sdk/internal/entity-runtime";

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
 * A record's body, in the form it was read in: a body is text, whatever it
 * opens with; a document's body is the text below its header.
 */
export function opportunityBody(
  content: string,
  form: EntityContentForm,
): string {
  return form === "body"
    ? content.trim()
    : markdownBody(content, { trim: true });
}

/**
 * A short hash of what a record's suggestion is prepared from: the fields
 * that bear on the call and the body. The status and the suggestion itself
 * are left out, so writing a suggestion never asks for another.
 */
export function suggestionBasis(
  record: {
    readonly content: string;
    readonly metadata: BasisFields;
  },
  form: EntityContentForm,
): string {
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
    opportunityBody(record.content, form),
  ];
  return sha256Hex(JSON.stringify(inputs)).slice(0, 16);
}
