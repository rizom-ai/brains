import {
  ENTRY_CHANGED_BY_ACTIONS,
  studioEntryAttachment,
  type StudioEntryContext,
} from "@brains/contracts";

/** The fenced block an answer proposes one field's text in. */
export const PROPOSAL_INFO_PREFIX = "proposal";

/** The upload a selected passage arrives as, beside the question. */
export const SELECTION_FILENAME = "selection.md";

/**
 * The entry a conversation is about, framed for the model as reference
 * material, with how to propose text the editor can apply to one field.
 */
export function entryContextAttachment(
  entry: NonNullable<StudioEntryContext>,
): ReturnType<typeof studioEntryAttachment> {
  const fields = entry.fields
    .map((field) => `${field.name} (${field.label})`)
    .join(", ");
  return studioEntryAttachment(entry, {
    intro: `The operator has this ${entry.typeLabel} open in Studio and is asking about it: "${entry.title}".`,
    howTo:
      entry.fields.length === 0
        ? [ENTRY_CHANGED_BY_ACTIONS]
        : [
            `When you propose new text for one of its fields, put only that text in a fenced block whose info string is "${PROPOSAL_INFO_PREFIX} <field>", one block per field; the operator can apply it to the open entry. Fields: ${fields}. Propose only what the operator asks for.`,
            `When the operator has selected a passage, it arrives as an uploaded file named ${SELECTION_FILENAME}; propose its replacement in a block whose info string is "${PROPOSAL_INFO_PREFIX} selection".`,
          ],
  });
}
