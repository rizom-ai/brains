import {
  ENTRY_CHANGED_BY_ACTIONS,
  studioEntryAttachment,
  type StudioEntryContext,
} from "@brains/contracts";
import type { ChatEditing } from "@brains/contracts/chat";

/** The upload a selected passage arrives as, beside the question. */
export const SELECTION_FILENAME = "selection.md";

/** The most of what is not saved a turn is given, as of the saved entry. */
const MAX_UNSAVED_CHARACTERS = 50_000;

/** How a block says that it is about a part of a field. */
const PASSAGE =
  'the current passage copied exactly and whole, a line with only "=== becomes ===", then its new text';

/** How the brain changes an entry that stands open in the editor. */
function changedInPlace(fields: string, unsaved: string | undefined): string[] {
  return [
    "It is open for editing, and you can change it. When they ask you to change, correct, add, shorten or rewrite something in it, do so with a fenced block in your answer: Studio puts it in the open text at once, and they can undo it. Never use an update tool for it, never ask first, and never say something is changed without its block.",
    [
      `To change part of a field, use a block whose info string is "edit <field>": ${PASSAGE}. Use the shortest passage that occurs once, and one block per place. To add something, take the passage it follows and repeat that in the new text.`,
      "When the title also stands as the first heading of the body, change it there too; when it stands only there, change it only there.",
      'To fill an empty field, or to rewrite a field from start to end, use a block whose info string is "change <field>" with only its new text.',
      'When they ask for ideas, options, advice or a look at it, leave the text alone: put wording they may want in a block whose info string is "proposal <field>", one block per idea, which they can apply themselves. A block without the line "=== becomes ===" replaces the whole field. So an idea for one sentence, paragraph or heading of the body holds the passage it would replace, that line and the idea, as an edit does.',
      `When they selected a passage, it arrives as an uploaded file named ${SELECTION_FILENAME}; its field is "selection": "change selection" replaces it, "proposal selection" suggests a replacement.`,
      "Open and close a block with more backticks than any fence in its text. Beside the blocks, say in a sentence what you did, without repeating the text.",
    ].join("\n"),
    `Fields: ${fields}.`,
    ...(unsaved
      ? [
          "They wrote this and have not saved it yet. It is how these fields stand now, in place of the saved text below.",
          "--- BEGIN UNSAVED TEXT ---",
          unsaved.slice(0, MAX_UNSAVED_CHARACTERS),
          "--- END UNSAVED TEXT ---",
        ]
      : []),
  ];
}

/**
 * The entry a conversation is about, framed for the model as reference
 * material, with how to write text for it: into the editor where it is
 * open, or as a proposal to apply there later.
 */
export function entryContextAttachment(
  entry: NonNullable<StudioEntryContext>,
  editing?: ChatEditing,
): ReturnType<typeof studioEntryAttachment> {
  const fields = entry.fields
    .map((field) => `${field.name} (${field.label})`)
    .join(", ");
  const howTo = (): string[] => {
    if (entry.fields.length === 0) return [ENTRY_CHANGED_BY_ACTIONS];
    return editing
      ? changedInPlace(fields, editing.unsaved)
      : [
          `When you propose new text for one of its fields, put it in a fenced block whose info string is "proposal <field>", one block per field or idea: only the text for the whole field, or for a part of it ${PASSAGE}; the operator can apply it when the entry is open in the editor. Fields: ${fields}. Propose only what the operator asks for, and do not say it is changed.`,
        ];
  };
  return studioEntryAttachment(entry, {
    intro: `The operator has this ${entry.typeLabel} open in Studio and is asking about it: "${entry.title}".`,
    howTo:
      entry.entityType === "project"
        ? [
            ...howTo(),
            "For project updates, readiness or application drafts use studio_project-review with this project id on each turn. For readiness or drafting, identify the exact opportunity from sources, asking if ambiguous. If unavailable, say so; do not substitute another project or an unrestricted search.",
            "Use focus with distinctive terms to find older evidence. Separate superseded decisions from open contradictions, citing both sources. For what changed, use changes to compare with the previous private review. State if there is no baseline; a change in visibility does not prove creation or deletion.",
            "Cite the supplied source links, separate facts from interpretations and disclose incomplete coverage. Unverified requirements are not a pass. Draft only on request, in the conversation with gaps marked for review; never submit, send or edit the brief as part of preparing a draft.",
            "To revise the current application, use revise with the same opportunity and the requested editorial instruction. If the revision is unavailable, say why and ask before starting over. Do not reconstruct a private draft from another thread.",
          ]
        : howTo(),
  });
}
