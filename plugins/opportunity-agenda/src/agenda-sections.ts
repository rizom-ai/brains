import { ACT_NOW_DAYS } from "@brains/opportunity-pipeline";
import type { z } from "@brains/utils/zod";
import type { AgendaBlock, Link, ListItem, Move } from "./agenda-actions";
import { catalogLink, openLink, projectLinks, queryLink } from "./agenda-links";
import {
  decideByMove,
  doneMove,
  lifecycleMoves,
  primaryMove,
} from "./agenda-moves";
import {
  SECTION_LIMIT,
  type AgendaData,
  type AgendaRow,
  type showSchema,
} from "./agenda-schemas";
import {
  DESCRIPTION_LENGTH,
  LINE_LENGTH,
  count,
  rowBadges,
  short,
} from "./agenda-wording";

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
    links: [...projectLinks(row), ...(row.from ? [catalogLink(row.from)] : [])],
    ...(options.moves.length > 0
      ? {
          actions: options.moves,
          leadActions: Math.min(options.lead, options.moves.length),
          actionsLabel: "More",
        }
      : {}),
  };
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

export function sections(data: AgendaData): AgendaBlock[] {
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

/** "3 to act on now · 25 next steps · 29 to decide"; zero parts drop, only act-now is toned. */
export function headFacts(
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
