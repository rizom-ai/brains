import { sha256Hex } from "@brains/utils/hash";
import {
  generateMarkdown,
  markdownBody,
  parseMarkdown,
} from "@brains/utils/markdown-frontmatter";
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

/** The record's content with another text, in the form it was read in. */
export function withOpportunityBody(
  content: string,
  form: EntityContentForm,
  text: string,
): string {
  return form === "body"
    ? text.trim()
    : generateMarkdown(parseMarkdown(content).frontmatter, text.trim());
}

/** The version of a record's title and text alone: moving it is no change to them. */
export function opportunityWordsHash(
  record: { readonly content: string; readonly metadata: { title: string } },
  form: EntityContentForm,
): string {
  return sha256Hex(
    JSON.stringify([
      record.metadata.title,
      opportunityBody(record.content, form),
    ]),
  ).slice(0, 16);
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
