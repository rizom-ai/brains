import {
  defineStudioWorkspace,
  lifecycleStepsFrom,
  type StudioWorkspaceDefinition,
} from "@brains/sdk/services";
import {
  ACT_NOW_DAYS,
  type OpportunityStatus,
} from "@brains/opportunity-pipeline";
import { truncateText } from "@brains/utils/string-utils";
import type { z } from "@brains/utils/zod";
import {
  LENSES,
  LINKABLE_ID_LENGTH,
  OPPORTUNITY,
  OPPORTUNITY_LIFECYCLE,
  OPPORTUNITY_LIFECYCLE_INPUT,
  SECTION_LIMIT,
  agendaQuerySchema,
  dataSchema,
  statusLabel,
  type AgendaData,
  type AgendaRow,
  type EntryLink,
  type Triage,
  type showSchema,
} from "./agenda-schemas";
import { proposeProject } from "./project-proposal";
import {
  PLAIN_ACTIONS,
  agendaEntries,
  backAction,
  decideByAction,
  doneAction,
  draftAction,
  loseAction,
  passAction,
  pursueAction,
  submitAction,
  winAction,
  type AgendaBlock,
  type Link,
  type ListItem,
  type Move,
} from "./agenda-actions";

/**
 * A record's text is as long as whoever wrote it made it, and Studio refuses
 * a whole page for one text past its bound: each is shortened to the line it
 * stands on. "Open" shows it in full.
 */
const LINE_LENGTH = 200;
const LABEL_LENGTH = 160;
const DESCRIPTION_LENGTH = 1000;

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

function editorLink(id: string, label: string): CatalogLink[] {
  return catalogLink({ label, entityType: OPPORTUNITY, id });
}

function queryLink(
  label: string,
  query: Readonly<Record<string, string | null>>,
): Link {
  return { label, target: { query } };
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

/** A row led by its next step, or its title without one. */
function rowItem(
  row: AgendaRow,
  options: { leadBy: "next-step" | "title"; moves: Move[]; lead: number },
): ListItem {
  const led = options.leadBy === "next-step" && row.nextStep !== undefined;
  const badges = [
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
  return {
    id: row.id,
    title: short(led && row.nextStep ? row.nextStep : row.title, LINE_LENGTH),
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
    // Open last: the quietest thing on the row.
    links: [
      ...(row.projects ?? []).map(({ title, value, count }) => ({
        label: `${title.slice(0, 120)}${count === undefined ? "" : ` · ${count} to take`}`,
        target: { launch: { target: "project" as const, value } },
      })),
      ...(row.canStart && row.id.length <= LINKABLE_ID_LENGTH
        ? [
            {
              label: "Go for it with a project…",
              target: {
                launch: { target: "opportunity-project" as const, id: row.id },
              },
            },
          ]
        : []),
      ...(row.from ? catalogLink(row.from) : []),
      ...editorLink(row.id, "Open"),
    ],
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
        ? [queryLink("Start triage", { triage: data.decide.walkStart })]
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
  return [
    actNow,
    next,
    decide,
    waiting,
    ...(data.show === "passed" ? [passedCard(data)] : []),
  ];
}

function passedCard(data: AgendaData): AgendaBlock {
  return {
    type: "card",
    id: "passed",
    label: "Passed",
    presentation: "section",
    metadata: [String(data.passed.length), "what you decided against, and why"],
    blocks: [
      {
        type: "list",
        id: "passed-rows",
        empty: "Nothing passed.",
        items: data.passed.map((record) => ({
          id: record.id,
          title: short(record.title, LINE_LENGTH),
          metadata: record.metadata.map((text) => short(text, LINE_LENGTH)),
          description: short(record.reason, DESCRIPTION_LENGTH),
          // The title opens it: a passed record has nothing else to do.
          ...editorLink(record.id, "Open").map(({ target }) => ({
            link: target,
          }))[0],
        })),
      },
      {
        type: "links",
        id: "passed-more",
        items: [queryLink("Hide passed records", { show: null })],
      },
    ],
  };
}

/** The open record's panels in the walk: why it fits, its facts, what it links, the call. */
function triageCard(triage: Triage, data: AgendaData): AgendaBlock {
  const back = queryLink("Back to the agenda", { triage: null });
  if (triage.state === "empty") {
    return {
      type: "card",
      id: "triage",
      label: "Nothing left to decide",
      presentation: "feature",
      blocks: [
        {
          type: "text",
          id: "triage-done",
          text: "Every lead has a call. New ones land in Decide.",
        },
        { type: "links", id: "triage-links", items: [back] },
      ],
    };
  }
  if (triage.state === "end") {
    return {
      type: "card",
      id: "triage",
      label: "End of the walk",
      presentation: "feature",
      metadata: [`${triage.remaining} still to decide`],
      blocks: [
        {
          type: "links",
          id: "triage-links",
          items: [queryLink("Start again", { triage: triage.first }), back],
        },
      ],
    };
  }
  const { record } = triage;
  const linked = [
    ...record.linked.flatMap(catalogLink),
    ...(record.url
      ? [{ label: "Web page", target: { external: record.url } }]
      : []),
  ];
  return {
    type: "card",
    id: "triage",
    label: short(record.title, LABEL_LENGTH),
    presentation: "feature",
    metadata: [`Decide · ${triage.position} of ${triage.total}`],
    blocks: [
      ...(record.body
        ? [
            {
              type: "text" as const,
              id: "triage-body",
              label: "Why it may fit",
              text: record.body,
            },
          ]
        : []),
      {
        type: "key-values",
        id: "triage-facts",
        items: record.facts.map((fact) => ({
          ...fact,
          value: short(fact.value, DESCRIPTION_LENGTH),
        })),
      },
      ...(record.suggestion
        ? [
            {
              type: "notice" as const,
              id: "triage-suggestion",
              title: `Suggested call: ${record.suggestion.call === "go" ? "go for it" : "pass"}`,
              text: record.suggestion.reason,
              tone: suggestionBadge(record.suggestion).tone,
            },
          ]
        : []),
      ...(linked.length > 0
        ? [{ type: "links" as const, id: "triage-linked", items: linked }]
        : []),
      ...(record.elsewhere.length > 0
        ? [
            {
              type: "text" as const,
              id: "triage-elsewhere",
              label: "Linked elsewhere",
              text: record.elsewhere.join("\n"),
            },
          ]
        : []),
      {
        type: "actions",
        id: "triage-call",
        items: lifecycleMoves(record.id, "watch", data.today, data.themes),
      },
      {
        type: "links",
        id: "triage-links",
        items: [
          queryLink("Skip for now", { triage: triage.skipTo ?? null }),
          ...editorLink(record.id, "Open in editor"),
          queryLink("Leave triage", { triage: null }),
        ],
      },
    ],
  };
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
        ...(overview.passed > 0 && data.show !== "passed"
          ? [
              {
                type: "links" as const,
                id: "pass-reasons-more",
                items: [
                  queryLink(
                    `Show the ${count(overview.passed, "passed record", "passed records")}`,
                    { show: "passed" },
                  ),
                ],
              },
            ]
          : []),
      ],
    },
    {
      type: "links",
      id: "add",
      items: [
        {
          label: "Add an opportunity in chat",
          target: {
            launch: {
              target: "ask-in-chat" as const,
              question: "Add an opportunity: ",
            },
          },
        },
      ],
    },
  ];
}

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
  ],
  typeof agendaQuerySchema
> = defineStudioWorkspace({
  id: "opportunities",
  label: "Opportunities",
  description:
    "What to act on now, next steps, what to decide and what waits on others.",
  // Beside the action board, which shares the priority and sorts first by id.
  priority: 15,
  permission: "admin",
  section: "home",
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
  ],
  lifecycle: {
    ...OPPORTUNITY_LIFECYCLE_INPUT,
    libraryViews: {
      version: 1,
      board: true,
      calendar: { field: "deadline", label: "Deadline" },
    },
  },
  // The agent reads and moves records through opportunity-agenda_list and _act.
  agent: false,
  view: ({ data }) => {
    const facts = headFacts(data);
    return {
      title: "Opportunities",
      ...(facts.length > 0 ? { facts } : {}),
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
        {
          type: "columns" as const,
          id: "agenda",
          primary: data.triage
            ? [triageCard(data.triage, data)]
            : sections(data),
          aside: overviewBlocks(data),
        },
      ],
    };
  },
});
