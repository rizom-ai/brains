import { rewordAction, type AgendaBlock } from "./agenda-actions";
import {
  catalogLink,
  editorLink,
  projectLinks,
  queryLink,
} from "./agenda-links";
import { recordMoves } from "./agenda-moves";
import { OPPORTUNITY, type AgendaData, type Focus } from "./agenda-schemas";
import {
  DESCRIPTION_LENGTH,
  LABEL_LENGTH,
  short,
  suggestionBadge,
} from "./agenda-wording";

/** The most entries a record's page links to. */
const LINKED_LIMIT = 15;

export interface OpenedPane {
  forId: string;
  title: string;
  record?: { entityType: string; id: string };
  blocks: AgendaBlock[];
}

/** The record's own text: edited where it stands. */
function recordWords(record: Focus): AgendaBlock[] {
  const { id, title, text, wordsRevision } = record;
  const words = {
    entityType: OPPORTUNITY,
    entityId: id,
    wordsRevision,
    title,
    text,
  };
  if (rewordAction.input.safeParse(words).success) {
    return [
      {
        type: "action",
        id: "record-words",
        action: rewordAction,
        label: text ? "Edit text" : "Add text",
        input: words,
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
  return text ? [{ type: "text", id: "record-text", text }] : [];
}

/** A record's page: its text, what the brain makes of it, its facts and moves. */
function recordBlocks(record: Focus, data: AgendaData): AgendaBlock[] {
  const { suggestion } = record;
  const moves = recordMoves(record, data);
  return [
    ...recordWords(record),
    ...(suggestion
      ? [
          {
            type: "notice" as const,
            id: "record-suggestion",
            title: `Suggested call: ${suggestion.call === "go" ? "go for it" : "pass"}`,
            text: suggestion.reason,
            tone: suggestionBadge(suggestion).tone,
          },
          {
            type: "text" as const,
            id: "record-fit",
            label: "Why it may fit",
            text: suggestion.fit,
          },
        ]
      : []),
    ...(moves.length > 0
      ? [{ type: "actions" as const, id: "record-moves", items: moves }]
      : []),
    {
      type: "key-values",
      id: "record-facts",
      items: record.facts.map((fact) => ({
        ...fact,
        value: short(fact.value, DESCRIPTION_LENGTH),
      })),
    },
    {
      type: "links",
      id: "record-links",
      items: [
        ...projectLinks(record),
        ...record.linked.slice(0, LINKED_LIMIT).flatMap(catalogLink),
        ...(record.url
          ? [{ label: "Web page", target: { external: record.url } }]
          : []),
        ...editorLink(record.id),
      ],
    },
    ...(record.elsewhere.length > 0
      ? [
          {
            type: "text" as const,
            id: "record-elsewhere",
            label: "Linked elsewhere",
            text: record.elsewhere.join("\n"),
          },
        ]
      : []),
  ];
}

/** What is open beside the list: a record by itself, or the walk's. */
export function openedPane(data: AgendaData): OpenedPane | undefined {
  const { asked, open, triage } = data;
  if (asked === undefined) return undefined;
  const pane = (
    title: string,
    blocks: AgendaBlock[],
    record?: Focus,
  ): OpenedPane => ({
    forId: asked,
    title: short(title, LABEL_LENGTH),
    ...(record ? { record: { entityType: OPPORTUNITY, id: record.id } } : {}),
    blocks,
  });
  if (open?.state === "record")
    return pane(
      open.record.title,
      recordBlocks(open.record, data),
      open.record,
    );
  if (open?.state === "unreadable") {
    return pane(open.title, [
      {
        type: "text",
        id: "record-unreadable",
        text: "Something in this opportunity is not as it should be, such as a date or a web address. Correct it in the editor, and it shows here again.",
      },
      { type: "links", id: "record-links", items: editorLink(open.id) },
    ]);
  }
  if (open) {
    return pane("Not here", [
      {
        type: "text",
        id: "record-gone",
        text: "This opportunity is no longer here.",
      },
    ]);
  }
  const back = queryLink("Back to the agenda", { triage: null });
  if (triage?.state === "record") {
    const { record } = triage;
    return pane(
      record.title,
      [
        {
          type: "progress",
          id: "triage-position",
          label: "To decide",
          state: `${triage.position} of ${triage.total}`,
        },
        ...recordBlocks(record, data),
        {
          type: "links",
          id: "triage-links",
          items: [
            queryLink("Skip for now", { triage: triage.skipTo ?? null }),
            queryLink("Leave triage", { triage: null }),
          ],
        },
      ],
      record,
    );
  }
  if (triage?.state === "end") {
    return pane("End of the walk", [
      {
        type: "text",
        id: "triage-end",
        text: `${triage.remaining} still to decide.`,
      },
      {
        type: "links",
        id: "triage-links",
        items: [queryLink("Start again", { triage: triage.first }), back],
      },
    ]);
  }
  return pane("Nothing left to decide", [
    {
      type: "text",
      id: "triage-done",
      text: "Every lead has a call. New ones land in Decide.",
    },
    { type: "links", id: "triage-links", items: [back] },
  ]);
}
