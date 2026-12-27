import {
  defineStudioWorkspace,
  lifecycleStepsFrom,
  workspaceAskOf,
  type StudioWorkspaceDefinition,
} from "@brains/sdk/services";
import {
  ACT_NOW_DAYS,
  type OpportunityStatus,
} from "@brains/opportunity-pipeline";
import { truncateText } from "@brains/utils/string-utils";
import type { z } from "@brains/utils/zod";
import {
  BOARD_STATUSES,
  LENSES,
  LINKABLE_ID_LENGTH,
  OPPORTUNITY,
  OPPORTUNITY_LIFECYCLE,
  OPPORTUNITY_LIFECYCLE_INPUT,
  PAGE_LIMIT,
  SECTION_LIMIT,
  agendaQuerySchema,
  dataSchema,
  listAsked,
  openStatusSchema,
  readInput,
  statusLabel,
  type AgendaData,
  type AgendaRow,
  type EntryLink,
  type Focus,
  type ListedRow,
  type OpenStatus,
  type showSchema,
} from "./agenda-schemas";
import { proposeProject } from "./project-proposal";
import {
  PLAIN_ACTIONS,
  agendaEntries,
  agendaRead,
  backAction,
  decideByAction,
  doneAction,
  draftAction,
  loseAction,
  passAction,
  pursueAction,
  rewordAction,
  submitAction,
  winAction,
  type AgendaBlock,
  type BoardItem,
  type BoardMove,
  type Link,
  type ListItem,
  type Move,
} from "./agenda-actions";

/**
 * A record's text is as long as whoever wrote it made it, and Studio refuses
 * a whole page for one text past its bound: each is shortened to the line it
 * stands on. The record's own page shows it in full.
 */
const LINE_LENGTH = 200;
const LABEL_LENGTH = 160;
const DESCRIPTION_LENGTH = 1000;
/** The most entries a record's page links to. */
const LINKED_LIMIT = 15;

function short(text: string, length: number): string {
  // The dots that mark the cut count too.
  return text.length <= length ? text : truncateText(text, length - 3);
}

function stepOf(
  id: string,
  status: OpportunityStatus,
): {
  entityType: string;
  entityId: string;
  from: OpportunityStatus;
} {
  return { entityType: OPPORTUNITY, entityId: id, from: status };
}

/** Pass…: why, with the themes passed for before as quick picks when there are any. */
function passMove(
  id: string,
  status: OpportunityStatus,
  label: string,
  themes: readonly string[],
): Move {
  return {
    action: passAction,
    label,
    destructive: true,
    // With no theme to pick, the field has none to offer.
    input: {
      ...stepOf(id, status),
      ...(themes.length > 0 ? {} : { theme: "" }),
    },
    form: {
      presentation: "disclosure",
      submitLabel: "Pass",
      fields: {
        ...(themes.length > 0
          ? {
              theme: {
                label: "A reason passed for before",
                control: "select" as const,
                options: themes.map((theme) => ({
                  value: theme,
                  label: short(theme, LABEL_LENGTH),
                })),
              },
            }
          : {}),
        reason: {
          label: themes.length > 0 ? "Or say why" : "Why pass?",
          control: "textarea",
          hint: "A later search finds this reason before anyone adds the opportunity again.",
          // With nothing to pick, the reason must be written.
          ...(themes.length > 0 ? {} : { required: true as const }),
        },
      },
    },
  };
}

/** The moves open from the record's status, as the lifecycle declares them. */
function lifecycleMoves(
  id: string,
  status: OpportunityStatus,
  day: string,
  themes: readonly string[],
): Move[] {
  const input = stepOf(id, status);
  return lifecycleStepsFrom(OPPORTUNITY_LIFECYCLE, status).flatMap(
    (step): Move[] => {
      const { label } = step;
      switch (step.action) {
        case submitAction.name:
          return [
            {
              action: submitAction,
              label,
              input: { ...input, submittedAt: day },
              form: {
                presentation: "disclosure",
                submitLabel: "Mark submitted",
                fields: {
                  submittedAt: {
                    label: "Date sent",
                    control: "text",
                    hint: "YYYY-MM-DD. A submitted opportunity keeps the date it went out.",
                  },
                },
              },
            },
          ];
        case passAction.name:
          return [passMove(id, status, label, themes)];
        case pursueAction.name:
          return [{ action: pursueAction, label, input }];
        case draftAction.name:
          return [{ action: draftAction, label, input }];
        case backAction.name:
          return [{ action: backAction, label, input }];
        case winAction.name:
          return [{ action: winAction, label, input }];
        case loseAction.name:
          return [{ action: loseAction, label, input }];
        default:
          return [];
      }
    },
  );
}

function doneMove(id: string, status: OpportunityStatus): Move {
  return {
    action: doneAction,
    label: "Done…",
    input: stepOf(id, status),
    form: {
      presentation: "disclosure",
      submitLabel: "Save next step",
      fields: {
        nextStep: {
          label: "What comes next?",
          control: "text",
          required: true,
          hint: "One line. It replaces the step you just did.",
        },
      },
    },
  };
}

function decideByMove(id: string): Move {
  return {
    action: decideByAction,
    label: "Set date…",
    input: stepOf(id, "submitted"),
    form: {
      presentation: "disclosure",
      submitLabel: "Set date",
      fields: {
        decisionBy: {
          label: "Decision expected by",
          control: "text",
          required: true,
          hint: "YYYY-MM-DD, as they told you.",
        },
      },
    },
  };
}

/** The one move a row leads with, for its status. */
function primaryMove(
  row: AgendaRow,
  day: string,
  themes: readonly string[],
): Move | undefined {
  switch (row.status) {
    case "in":
      return doneMove(row.id, row.status);
    case "submitted":
      return decideByMove(row.id);
    case "watch":
    case "drafting":
      return lifecycleMoves(row.id, row.status, day, themes)[0];
  }
}

interface CatalogLink {
  label: string;
  target: { catalog: typeof agendaEntries; entityType: string; id: string };
}

function catalogLink(link: EntryLink): CatalogLink[] {
  return link.id.length <= LINKABLE_ID_LENGTH
    ? [
        {
          label: short(link.label, LABEL_LENGTH),
          target: {
            catalog: agendaEntries,
            entityType: link.entityType,
            id: link.id,
          },
        },
      ]
    : [];
}

function editorLink(id: string): CatalogLink[] {
  return catalogLink({
    label: "Open in editor",
    entityType: OPPORTUNITY,
    id,
  });
}

interface OpenedPane {
  forId: string;
  title: string;
  record?: { entityType: string; id: string };
  blocks: AgendaBlock[];
}

function queryLink(
  label: string,
  query: Readonly<Record<string, string | null>>,
): Link {
  return { label, target: { query } };
}

/** A row opens its record beside the list; one opened so leaves the walk. */
function openLink(id: string): Pick<ListItem, "link"> {
  return { link: { query: { opportunity: id, triage: null } } };
}

/** The projects a record is in, and the way into one while it has none. */
function projectLinks(
  record: Pick<AgendaRow | Focus, "id" | "projects" | "canStart">,
): Link[] {
  return [
    ...(record.projects ?? []).map(({ title, value, count }) => ({
      label: `${title.slice(0, 120)}${count === undefined ? "" : ` · ${count} to take`}`,
      target: { launch: { target: "project" as const, value } },
    })),
    ...(record.canStart && record.id.length <= LINKABLE_ID_LENGTH
      ? [
          {
            label: "Go for it with a project…",
            target: {
              launch: { target: "opportunity-project" as const, id: record.id },
            },
          },
        ]
      : []),
  ];
}

/** The record a row stands for, after the next step that leads it. */
function rowMetadata(row: AgendaRow, led: boolean): string[] {
  return [
    led ? row.title : "",
    row.kind,
    row.organization ?? "",
    row.amount ?? "",
    row.status === "drafting" ? "drafting" : "",
  ]
    .filter((segment) => segment.length > 0)
    .map((segment) => short(segment, LINE_LENGTH));
}

/** "Suggested: go for it", toned as the call it makes. */
function suggestionBadge(suggestion: NonNullable<AgendaRow["suggestion"]>): {
  label: string;
  tone: "good" | "error";
} {
  return suggestion.call === "go"
    ? { label: "Suggested: go for it", tone: "good" }
    : { label: "Suggested: pass", tone: "error" };
}

/** The row's date, and the call prepared for it. */
function rowBadges(
  row: Pick<AgendaRow, "when" | "suggestion">,
): { label: string; tone?: "good" | "warn" | "error" }[] {
  return [
    ...(row.when
      ? [
          {
            label: row.when.label,
            ...(row.when.tone ? { tone: row.when.tone } : {}),
          },
        ]
      : []),
    ...(row.suggestion ? [suggestionBadge(row.suggestion)] : []),
  ];
}

/** A row led by its next step, or its title without one. */
function rowItem(
  row: AgendaRow,
  options: { leadBy: "next-step" | "title"; moves: Move[]; lead: number },
): ListItem {
  const led = options.leadBy === "next-step" && row.nextStep !== undefined;
  const badges = rowBadges(row);
  return {
    id: row.id,
    title: short(led && row.nextStep ? row.nextStep : row.title, LINE_LENGTH),
    ...openLink(row.id),
    metadata: rowMetadata(row, led),
    ...(row.suggestion
      ? { description: short(row.suggestion.reason, DESCRIPTION_LENGTH) }
      : {}),
    ...(badges.length > 0
      ? {
          badges,
          // The date and the call are the row's facts: under its copy, not
          // beside its moves.
          badgePlacement: "copy" as const,
        }
      : {}),
    links: [...projectLinks(row), ...(row.from ? catalogLink(row.from) : [])],
    ...(options.moves.length > 0
      ? {
          actions: options.moves,
          leadActions: Math.min(options.lead, options.moves.length),
          actionsLabel: "More",
        }
      : {}),
  };
}

function count(n: number, one: string, many: string): string {
  return `${n} ${n === 1 ? one : many}`;
}

function sectionCard(input: {
  id: string;
  label: string;
  total: number;
  why: string;
  empty: string;
  items: ListItem[];
  links: Link[];
}): AgendaBlock {
  return {
    type: "card",
    id: input.id,
    label: input.label,
    presentation: "section",
    metadata: [String(input.total), input.why],
    blocks: [
      {
        type: "list",
        id: `${input.id}-rows`,
        empty: input.empty,
        items: input.items,
      },
      ...(input.links.length > 0
        ? [
            {
              type: "links" as const,
              id: `${input.id}-more`,
              items: input.links,
            },
          ]
        : []),
    ],
  };
}

/** "Show all N", or "Show fewer" while the section shows all. */
function moreLinks(
  key: z.output<typeof showSchema>,
  total: number,
  shown: AgendaData["show"],
): Link[] {
  if (shown === key) return [queryLink("Show fewer", { show: null })];
  return total > SECTION_LIMIT
    ? [queryLink(`Show all ${total}`, { show: key })]
    : [];
}

function sections(data: AgendaData): AgendaBlock[] {
  const reasons = data.themes;
  const actNow = sectionCard({
    id: "act-now",
    label: "Act now",
    total: data.actNow.rows.length,
    why: `late, or due within ${ACT_NOW_DAYS} days`,
    empty: `Nothing late or due in the next ${ACT_NOW_DAYS} days, and no decision overdue.`,
    items: data.actNow.rows.map((row) => {
      const primary = primaryMove(row, data.today, reasons);
      const rest =
        row.status === "submitted"
          ? lifecycleMoves(row.id, row.status, data.today, reasons)
          : lifecycleMoves(row.id, row.status, data.today, reasons).filter(
              (move) => move.action !== primary?.action,
            );
      return {
        ...rowItem(row, {
          leadBy: "next-step",
          moves: [...(primary ? [primary] : []), ...rest],
          lead: 1,
        }),
        ...(row.when?.tone ? { tone: row.when.tone } : {}),
      };
    }),
    links: [],
  });
  const next = sectionCard({
    id: "next-steps",
    label: "Next steps",
    total: data.next.total,
    why: "what you said you'd do, soonest deadline first, then largest",
    empty: "No next steps: nothing is in or drafting.",
    items: data.next.rows.map((row) =>
      rowItem(row, {
        leadBy: "next-step",
        moves: [
          doneMove(row.id, row.status),
          ...lifecycleMoves(row.id, row.status, data.today, reasons),
        ],
        lead: 1,
      }),
    ),
    links: moreLinks("next", data.next.total, data.show),
  });
  const decide = sectionCard({
    id: "decide",
    label: "Decide",
    total: data.decide.total,
    why: "seen, not yet decided; newest first",
    empty: "Nothing to decide: every lead has a call.",
    items: data.decide.rows.map((row) =>
      rowItem(row, {
        leadBy: "title",
        moves: lifecycleMoves(row.id, row.status, data.today, reasons),
        lead: 2,
      }),
    ),
    links: [
      ...moreLinks("decide", data.decide.total, data.show),
      ...(data.decide.walkStart
        ? [
            queryLink("Start triage", {
              triage: data.decide.walkStart,
              opportunity: null,
            }),
          ]
        : []),
    ],
  });
  const waiting = sectionCard({
    id: "waiting",
    label: "Waiting on others",
    total: data.waiting.total,
    why:
      data.waiting.undated > 0
        ? `submitted; ${count(data.waiting.undated, "has", "have")} no decision date`
        : "submitted, earliest decision first",
    empty: "Nothing waiting on others.",
    items: data.waiting.rows.map((row) =>
      rowItem(row, {
        leadBy: "title",
        moves: [
          decideByMove(row.id),
          ...lifecycleMoves(row.id, row.status, data.today, reasons),
        ],
        lead: 1,
      }),
    ),
    links: moreLinks("waiting", data.waiting.total, data.show),
  });
  return [actNow, next, decide, waiting];
}

const COLUMN_EMPTY: Record<OpenStatus, string> = {
  watch: "Nothing to decide.",
  in: "Nothing you said yes to is waiting to start.",
  drafting: "Nothing is being drafted.",
  submitted: "Nothing is out for a decision.",
};

/** What the board and the list say of a record alike. */
function listedItem(row: ListedRow): Pick<
  BoardItem,
  "id" | "title" | "link" | "metadata" | "links"
> & {
  description?: string;
} {
  const says =
    row.reason ??
    row.suggestion?.reason ??
    (row.nextStep ? `Next: ${row.nextStep}` : undefined);
  return {
    id: row.id,
    title: short(row.title, LINE_LENGTH),
    ...openLink(row.id),
    metadata: [row.kind, row.organization ?? "", row.amount ?? ""]
      .filter((segment) => segment.length > 0)
      .map((segment) => short(segment, LINE_LENGTH)),
    ...(says ? { description: short(says, DESCRIPTION_LENGTH) } : {}),
    links: [...projectLinks(row), ...(row.from ? catalogLink(row.from) : [])],
  };
}

/** The board's moves: one that asks nothing first also runs by its column. */
function boardMoves(row: ListedRow, data: AgendaData): BoardMove[] {
  const steps = lifecycleStepsFrom(OPPORTUNITY_LIFECYCLE, row.status);
  return recordMoves(row, data).map((move) => {
    const to = openStatusSchema.safeParse(
      steps.find(({ action }) => action === move.action.name)?.to,
    );
    return to.success && !move.form ? { ...move, dropTarget: to.data } : move;
  });
}

/** Everything still on its way, in a column for where it stands. */
function boardBlock(
  { rows, counts }: NonNullable<AgendaData["shown"]>,
  data: AgendaData,
): Extract<AgendaBlock, { type: "matrix" }> {
  return {
    type: "matrix",
    id: "opportunity-board",
    columns: 4,
    cells: BOARD_STATUSES.map((status, index) => {
      const column = rows.filter((row) => row.status === status);
      const total = counts[index] ?? column.length;
      return {
        id: status,
        label: statusLabel(status),
        count: total,
        empty: COLUMN_EMPTY[status],
        items: column.map((row) => {
          const badges = rowBadges(row);
          return {
            ...listedItem(row),
            ...(badges.length > 0 ? { badges } : {}),
            actions: boardMoves(row, data),
            actionsLabel: "Move",
          };
        }),
        ...(total > column.length
          ? {
              more: {
                label: `All ${total}`,
                target: { query: { view: "list", status } },
              },
            }
          : {}),
      };
    }),
  };
}

/** Every record, and where each stands, as no column says it. */
function listBlock(
  { rows, faulty, list }: NonNullable<AgendaData["shown"]>,
  data: AgendaData,
): Extract<AgendaBlock, { type: "list" }> {
  return {
    type: "list",
    id: "opportunity-list",
    empty:
      (list?.q ?? list?.status ?? data.lens)
        ? "No opportunity like that."
        : "No opportunities yet.",
    items: [
      ...faulty.map(({ id, title }) => ({
        id,
        title: short(title, LINE_LENGTH),
        ...openLink(id),
        badges: [{ label: "Needs correcting", tone: "error" as const }],
      })),
      ...rows.map((row): ListItem => {
        const moves = recordMoves(row, data);
        const tone = OPPORTUNITY_LIFECYCLE.states.find(
          ({ id }) => id === row.status,
        )?.tone;
        return {
          ...listedItem(row),
          badges: [
            {
              label: statusLabel(row.status),
              ...(tone === "warn" || tone === "good" ? { tone } : {}),
            },
            ...rowBadges(row),
          ],
          ...(moves.length > 0 ? { actions: moves, actionsLabel: "Move" } : {}),
        };
      }),
    ],
  };
}

/** What the list can be narrowed to, and its order. */
function listFilters(
  list: NonNullable<NonNullable<AgendaData["shown"]>["list"]>,
): AgendaBlock {
  return {
    type: "query",
    id: "opportunity-filters",
    search: {
      key: "q",
      label: "Find an opportunity",
      ...(list.q ? { value: list.q } : {}),
    },
    controls: [
      {
        key: "status",
        label: "Status",
        allLabel: "Any status",
        ...(list.status ? { value: list.status } : {}),
        options: OPPORTUNITY_LIFECYCLE.states.map(({ id, label }) => ({
          value: id,
          label,
        })),
      },
      {
        key: "sort",
        label: "Order",
        allLabel: "Last changed",
        allFirst: true,
        ...(list.sort ? { value: list.sort } : {}),
        options: [{ value: "due", label: "Due first" }],
      },
    ],
  };
}

/** Every move open to a record, the one it is waiting for first. */
function recordMoves(
  record: Pick<Focus, "id" | "status">,
  data: AgendaData,
): Move[] {
  const { id, status } = record;
  return [
    ...(status === "in" || status === "drafting" ? [doneMove(id, status)] : []),
    ...(status === "submitted" ? [decideByMove(id)] : []),
    ...lifecycleMoves(id, status, data.today, data.themes),
  ];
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
function openedPane(data: AgendaData): OpenedPane | undefined {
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

/** How far records get, what is in play, and why records were passed. */
function overviewBlocks(data: AgendaData): AgendaBlock[] {
  const { overview } = data;
  const max = Math.max(1, ...overview.counts.map(({ count: n }) => n));
  return [
    {
      type: "card",
      id: "reach",
      label: "How far records get",
      metadata: [`${overview.lost} lost · ${overview.passed} passed`],
      blocks: [
        {
          type: "meters",
          id: "reach-counts",
          items: overview.counts.map(({ status, count: n }) => ({
            id: status,
            label: statusLabel(status),
            value: n,
            max,
          })),
        },
      ],
    },
    {
      type: "card",
      id: "in-play",
      label: "In play",
      blocks: [
        {
          type: "key-values",
          id: "in-play-sums",
          items: [
            { label: "Pursuing (in)", value: overview.pursuing },
            { label: "Out for decision", value: overview.out },
            { label: "Without an amount", value: overview.missing },
            { label: "Without a clear amount", value: overview.unclear },
            {
              label: "Without a deadline",
              value: `${overview.undatedPursued} of ${overview.pursued}`,
              ...(overview.undatedPursued > 0 ? { tone: "warn" as const } : {}),
            },
          ],
        },
      ],
    },
    {
      type: "card",
      id: "pass-reasons",
      label: "Why we passed",
      blocks: [
        {
          type: "list",
          id: "pass-reasons-rows",
          presentation: "ranked",
          empty: "Nothing passed yet.",
          items: [
            ...overview.themes.map(({ theme, count: n }, index) => ({
              id: `theme-${index + 1}`,
              title: short(theme, LINE_LENGTH),
              count: n,
            })),
            ...(overview.ungrouped > 0
              ? [
                  {
                    id: "not-grouped",
                    title: "Not grouped yet",
                    count: overview.ungrouped,
                  },
                ]
              : []),
          ],
        },
        ...(overview.passed > 0
          ? [
              {
                type: "links" as const,
                id: "pass-reasons-more",
                items: [
                  queryLink(
                    `Show the ${count(overview.passed, "passed record", "passed records")}`,
                    { view: "list", status: "passed", show: null },
                  ),
                ],
              },
            ]
          : []),
      ],
    },
    addBlock,
  ];
}

const addBlock: AgendaBlock = {
  type: "links",
  id: "add",
  items: [
    {
      label: "Add an opportunity in chat",
      target: {
        launch: {
          target: "ask-in-chat",
          question: "Add an opportunity: ",
        },
      },
    },
  ],
};

/** "3 to act on now · 25 next steps · 29 to decide"; zero parts drop, only act-now is toned. */
function headFacts(
  data: AgendaData,
): { label: string; tone?: "warn" | "error" }[] {
  const now = data.actNow.rows.length;
  return [
    ...(now > 0
      ? [
          {
            label: `${now} to act on now`,
            tone: data.actNow.late ? ("error" as const) : ("warn" as const),
          },
        ]
      : []),
    ...(data.next.total > 0
      ? [{ label: count(data.next.total, "next step", "next steps") }]
      : []),
    ...(data.decide.total > 0
      ? [{ label: `${data.decide.total} to decide` }]
      : []),
  ];
}

export const opportunityAgenda: StudioWorkspaceDefinition<
  "opportunities",
  typeof dataSchema,
  readonly [
    typeof proposeProject,
    ...typeof PLAIN_ACTIONS,
    typeof submitAction,
    typeof passAction,
    typeof doneAction,
    typeof decideByAction,
    typeof rewordAction,
  ],
  typeof agendaQuerySchema
> = defineStudioWorkspace({
  id: "opportunities",
  label: "Opportunities",
  description:
    "What to act on now, next steps, what to decide and what waits on others.",
  // Beside the action board, which shares the priority and sorts first by id.
  priority: 61,
  permission: "admin",
  section: "library",
  keywords: ["Opportunity agenda", "Agenda"],
  entityCatalog: agendaEntries,
  query: agendaQuerySchema,
  data: dataSchema,
  actions: [
    proposeProject,
    ...PLAIN_ACTIONS,
    submitAction,
    passAction,
    doneAction,
    decideByAction,
    rewordAction,
  ],
  lifecycle: OPPORTUNITY_LIFECYCLE_INPUT,
  opens: {
    entityType: OPPORTUNITY,
    queryKey: "opportunity",
    // Every record is in the page's own list, so the Library keeps none.
    list: { view: "list" },
    globalShortcut: "Opportunity agenda",
  },
  ask: workspaceAskOf(
    agendaRead,
    (query) => {
      const asked = query.get(agendaQuerySchema);
      const { q, status, sort } = listAsked(asked) ?? {};
      return {
        q,
        status,
        sort,
        project: asked.project,
        ...(asked.view === "board" || asked.view === "list"
          ? { view: asked.view }
          : {}),
        lens: readInput.shape.lens.catch(undefined).parse(asked.lens),
        show: readInput.shape.show.catch(undefined).parse(asked.show),
      };
    },
    { presents: true },
  ),
  // The agent reads and moves records through opportunity-agenda_list and _act.
  agent: false,
  view: ({ data }) => {
    const facts = headFacts(data);
    const open = openedPane(data);
    const { shown } = data;
    const list = shown?.list;
    return {
      title: "Opportunities",
      ...(facts.length > 0 ? { facts } : {}),
      viewQuery: {
        key: "view",
        label: "View",
        allLabel: "Agenda",
        allFirst: true,
        ...(shown ? { value: list ? "list" : "board" } : {}),
        options: [
          { value: "board", label: "Board" },
          { value: "list", label: "List" },
        ],
      },
      // The lens as a switch in the head, beside the title.
      headQuery: {
        key: "lens",
        label: "Lens",
        allLabel: "All",
        allFirst: true,
        ...(data.lens ? { value: data.lens } : {}),
        options: LENSES.map(({ value, label }) => ({
          value,
          label,
          count:
            data.lensCounts.find((candidate) => candidate.value === value)
              ?.count ?? 0,
        })),
      },
      blocks: [
        ...(data.projectChoices?.length
          ? [
              {
                type: "query" as const,
                id: "opportunity-project-filter",
                controls: [
                  {
                    key: "project",
                    label: "Project",
                    allLabel: "All projects",
                    ...(data.project && { value: data.project }),
                    options: data.projectChoices,
                  },
                ],
              },
            ]
          : []),
        ...(list ? [listFilters(list)] : []),
        ...(shown ? [addBlock] : []),
        {
          type: "detail" as const,
          id: "agenda-detail",
          // Closing what is open leaves the walk, or the record.
          queryKey: data.triage ? "triage" : "opportunity",
          empty: "Select an opportunity to read it.",
          master: shown
            ? list
              ? listBlock(shown, data)
              : boardBlock(shown, data)
            : {
                type: "columns" as const,
                id: "agenda",
                primary: sections(data),
                aside: overviewBlocks(data),
              },
          ...(open ? { open } : {}),
        },
        ...(list && list.total > PAGE_LIMIT
          ? [
              {
                type: "query" as const,
                id: "opportunity-pages",
                controls: [],
                pagination: {
                  offset: list.offset,
                  limit: PAGE_LIMIT,
                  total: list.total,
                },
              },
            ]
          : []),
      ],
    };
  },
});
