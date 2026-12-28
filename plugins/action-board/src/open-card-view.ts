import type { OperatorRegionBlock } from "@brains/sdk/services";
import type { z } from "@brains/utils/zod";
import { truncateText } from "@brains/utils/string-utils";
import { actionItemNotesHash, formatShortDate } from "@brains/action-items";
import {
  noteAction,
  rewordAction,
  rewordInput,
  projectAction,
  takeAction,
  statusLabel,
  type BoardAction,
} from "./board-actions";
import type { pageOpenCardSchema, projectsSchema } from "./board-data";
import { cardButtons, cardLinks } from "./card-rows";
import { projectField } from "./task-form-fields";

const noteResult = {
  title: "Note",
  fields: { status: { label: "Outcome" } },
} as const;

/** The card's own text: edited where it stands, by whoever may change it. */
function cardWords(
  card: z.output<typeof pageOpenCardSchema>,
): OperatorRegionBlock<BoardAction>[] {
  const words = { title: card.title, text: card.text ?? "" };
  const input = { id: card.id, wordsRevision: card.wordsRevision, ...words };
  if (!card.readOnly && rewordInput.safeParse(input).success) {
    return [
      {
        type: "action",
        id: "card-words",
        action: rewordAction,
        label: card.text ? "Edit text" : "Add text",
        input,
        form: {
          presentation: "in-place",
          submitLabel: "Save",
          fields: {
            title: { label: "Title", control: "text" },
            text: { label: "Text", control: "textarea" },
          },
        },
      },
    ];
  }
  return card.text ? [{ type: "text", id: "card-text", text: card.text }] : [];
}

/** The open card: its words, its moves, what is known of it, and its forms. */
export function openCardBlocks(
  card: z.output<typeof pageOpenCardSchema>,
  canTake: boolean,
  projects?: z.output<typeof projectsSchema>,
): OperatorRegionBlock<BoardAction>[] {
  return [
    ...cardWords(card),
    ...(card.readOnly
      ? []
      : [
          {
            type: "actions" as const,
            id: "card-moves",
            // In the open card a move is a button; dropping belongs to the board.
            items: cardButtons(card),
          },
        ]),
    {
      type: "key-values",
      id: "card-facts",
      items: [
        { label: "Status", value: statusLabel(card.status) },
        ...(card.projects?.length
          ? [
              {
                label: "Projects",
                value: truncateText(card.projects.join(", "), 500),
              },
            ]
          : []),
        ...(card.assignees.length > 0
          ? [{ label: "Assigned to", value: card.assignees.join(", ") }]
          : []),
        ...(card.requesters.length > 0
          ? [{ label: "Requested by", value: card.requesters.join(", ") }]
          : []),
        ...(card.dueDate
          ? [{ label: "Due", value: formatShortDate(card.dueDate) }]
          : []),
        { label: "From", value: card.channel },
      ],
    },
    ...(card.notes
      ? [
          {
            type: "text" as const,
            id: "card-notes",
            label: "Notes",
            // Stored as a Markdown list; a text panel shows each note as a line.
            text: card.notes.replace(/^[-*]\s+/gm, ""),
          },
        ]
      : []),
    ...(canTake &&
    projects?.selected &&
    card.status === "open" &&
    !card.assignees.length &&
    card.projects?.includes(projects.selected.name)
      ? [
          {
            type: "action" as const,
            id: "take-card",
            action: takeAction,
            label: "Take",
            input: { id: card.id, project: projects.selected.name },
            result: { ...noteResult, title: "Take" },
          },
        ]
      : []),
    ...(cardLinks(card.id, card.source).length > 0
      ? [
          {
            type: "links" as const,
            id: "card-links",
            items: cardLinks(card.id, card.source),
          },
        ]
      : []),
    ...(projects && !card.readOnly
      ? [
          ...(card.projects ?? []).slice(0, 10),
          ...(projects.multiple === false && card.projects?.length ? [] : [""]),
        ].map((previousProject, index) => ({
          type: "action" as const,
          id: `card-project-${index}`,
          action: projectAction,
          label: previousProject
            ? truncateText(`Change ${previousProject}`, 160)
            : "Add project",
          input: { id: card.id, revision: card.revision, previousProject },
          form: {
            presentation: "disclosure" as const,
            submitLabel: "Save project",
            fields: {
              project: {
                ...projectField(projects.values),
                label: previousProject
                  ? "Replace with (leave blank to remove)"
                  : "Project",
              },
            },
          },
          result: { ...noteResult, title: "Project" },
        }))
      : []),
    ...(card.readOnly
      ? []
      : [
          {
            type: "action" as const,
            id: "card-note",
            action: noteAction,
            label: "Add a note",
            input: {
              id: card.id,
              notesRevision: actionItemNotesHash(card.notes),
            },
            form: {
              presentation: "inline" as const,
              submitLabel: "Add note",
              fields: { text: { label: "Note", control: "text" as const } },
            },
            result: noteResult,
          },
        ]),
  ];
}
