import {
  defineEntityCatalog,
  defineStudioWorkspace,
  defineWorkspaceAction,
  entityLifecycleSchema,
  lifecycleStepsFrom,
  type EntityLifecycle,
  type EntityLifecycleInput,
  type OperatorCaller,
  type OperatorRegionBlock,
  SdkError,
} from "@brains/sdk/services";
import { permissionToVisibilityScope } from "@brains/sdk/internal/service-runtime";
import {
  OPEN_STATUSES,
  OPPORTUNITY_ENTITY_TYPE,
  opportunityKindSchema,
  opportunityMetadataSchema,
  opportunityStatusSchema,
  statusDate,
  today,
  type OpportunityKind,
  type OpportunityMetadata,
  type OpportunityStatus,
  type StatusDate,
} from "@brains/opportunity-pipeline";
import { formatShortDate } from "@brains/utils/date";
import { parseEntryAddress } from "@brains/utils/entry-address";
import { markdownBody } from "@brains/utils/markdown-frontmatter";
import { capitalize } from "@brains/utils/string-utils";
import { z } from "@brains/utils/zod";
import type { BoardContext } from "./board-context";

const OPPORTUNITY = OPPORTUNITY_ENTITY_TYPE;
const MAIL_ITEM = "mail-item";

/** A date within this many days, not yet missed, is due soon. */
const SOON_DAYS = 14;
/** A column, or the closed list, holds at most this many records. */
const COLUMN_LIMIT = 100;
/** Catalog links accept entity ids up to this length. */
const LINKABLE_ID_LENGTH = 120;

const openStatusSchema = z.enum(["watch", "in", "drafting", "submitted"]);
type OpenStatus = z.output<typeof openStatusSchema>;

const closedStatusSchema = z.enum(["won", "lost", "passed"]);
type ClosedStatus = z.output<typeof closedStatusSchema>;

const COLUMNS = [
  { status: "watch", label: "Watch", empty: "Nothing on the radar." },
  { status: "in", label: "In", empty: "Nothing chosen yet." },
  { status: "drafting", label: "Drafting", empty: "Nothing being written." },
  {
    status: "submitted",
    label: "Submitted",
    empty: "Nothing waiting on a decision.",
  },
] as const satisfies readonly {
  status: OpenStatus;
  label: string;
  empty: string;
}[];

const CLOSED = [
  { status: "won", label: "Won" },
  { status: "lost", label: "Lost" },
  { status: "passed", label: "Passed" },
] as const satisfies readonly { status: ClosedStatus; label: string }[];

/** The kinds as the filter names them. */
const KIND_LABELS: Record<OpportunityKind, string> = {
  grant: "Grants",
  fellowship: "Fellowships",
  programme: "Programmes",
  call: "Calls",
  competition: "Competitions",
  client: "Clients",
  partnership: "Partnerships",
  investment: "Investments",
  employment: "Jobs",
  other: "Other",
};

/**
 * Where an opportunity stands, and the moves between. The board's moves
 * follow it, the shell refuses a move the record's status does not allow,
 * and Studio draws it on the record's own page. Submitted and Pass ask for
 * the value the record rules require: the date sent, and why.
 */
const OPPORTUNITY_LIFECYCLE_INPUT = {
  entityType: OPPORTUNITY,
  initial: "watch",
  states: [
    { id: "watch", label: "Watch" },
    { id: "in", label: "In" },
    { id: "drafting", label: "Drafting" },
    { id: "submitted", label: "Submitted", tone: "warn" },
    { id: "won", label: "Won", tone: "good" },
    { id: "lost", label: "Lost", aside: true },
    { id: "passed", label: "Passed", aside: true },
  ],
  // In the order a record shows them.
  steps: [
    {
      action: "pursue",
      label: "Go for it",
      from: ["watch"],
      to: "in",
      primary: true,
    },
    {
      action: "draft",
      label: "Start drafting",
      from: ["in"],
      to: "drafting",
      primary: true,
    },
    {
      action: "submit",
      label: "Submitted…",
      from: ["drafting"],
      to: "submitted",
      primary: true,
    },
    { action: "back", label: "Back to watch", from: ["in"], to: "watch" },
    { action: "back", label: "Back to in", from: ["drafting"], to: "in" },
    { action: "win", label: "Won", from: ["submitted"], to: "won" },
    { action: "lose", label: "Lost", from: ["submitted"], to: "lost" },
    {
      action: "pass",
      label: "Pass…",
      from: ["watch", "in", "drafting"],
      to: "passed",
    },
  ],
} satisfies EntityLifecycleInput;

const OPPORTUNITY_LIFECYCLE: EntityLifecycle = entityLifecycleSchema.parse(
  OPPORTUNITY_LIFECYCLE_INPUT,
);

function statusLabel(status: OpportunityStatus): string {
  return (
    OPPORTUNITY_LIFECYCLE.states.find((state) => state.id === status)?.label ??
    status
  );
}

const toneSchema = z.enum(["warn", "error"]);

const linkSchema = z.object({
  label: z.string(),
  entityType: z.string(),
  id: z.string(),
});
type EntryLink = z.output<typeof linkSchema>;

const rowSchema = z.object({
  id: z.string(),
  title: z.string(),
  status: openStatusSchema,
  kind: opportunityKindSchema,
  organization: z.string().optional(),
  amount: z.string().optional(),
  /** The date that matters for its status, as the row says it. */
  when: z.string(),
  tone: toneSchema.optional(),
  /** The mail it came from. */
  from: linkSchema.optional(),
});
type BoardRow = z.output<typeof rowSchema>;

const openRecordSchema = z.object({
  id: z.string(),
  title: z.string(),
  /** Why it fits: the record's body. */
  body: z.string().optional(),
  status: opportunityStatusSchema,
  facts: z.array(
    z.object({
      label: z.string(),
      value: z.string(),
      tone: toneSchema.optional(),
    }),
  ),
  linked: z.array(linkSchema),
  /** Entries on other brains, or of types this brain does not hold. */
  elsewhere: z.array(z.string()),
  url: z.string().optional(),
});
type OpenRecord = z.output<typeof openRecordSchema>;

const countOptionSchema = z.object({
  value: z.string(),
  label: z.string(),
  count: z.number(),
});

const dataSchema = z.object({
  /** Today, the date sent a Submitted move offers. */
  today: z.string(),
  rows: z.array(rowSchema),
  open: openRecordSchema.optional(),
  summary: z.object({
    open: z.number(),
    missed: z.number(),
    /** Submitted records whose decision date has passed. */
    overdue: z.number(),
    soon: z.number(),
  }),
  kinds: z.object({
    options: z.array(countOptionSchema),
    selected: z.string().optional(),
  }),
  closed: z.object({
    counts: z.array(countOptionSchema),
    selected: closedStatusSchema.optional(),
    records: z.array(
      z.object({
        id: z.string(),
        title: z.string(),
        metadata: z.array(z.string()),
        reason: z.string().optional(),
      }),
    ),
  }),
});
type BoardData = z.output<typeof dataSchema>;

/** The open record, the kind filter and the closed list live in the URL. */
const boardQuerySchema = z.object({
  opportunity: z.string().optional(),
  kind: z.string().optional(),
  closed: z.string().optional(),
});

const boardEntries = defineEntityCatalog({
  id: "opportunity-entries",
  label: "Opportunities and their sources",
});

/**
 * A move that worked says nothing: the board shows the change. One refused
 * throws, its sentence the failure Studio shows where the move was made.
 */
const moveResultSchema = z.object({});

/** A move on a record: the entry it moves and, from the board, the column it was seen in. */
const stepInput = z.object({
  entityType: z.string(),
  entityId: z.string(),
  from: opportunityStatusSchema.optional(),
});

const pursueAction = defineWorkspaceAction({
  name: "pursue",
  label: "Go for it",
  input: stepInput,
  output: moveResultSchema,
});
const draftAction = defineWorkspaceAction({
  name: "draft",
  label: "Start drafting",
  input: stepInput,
  output: moveResultSchema,
});
const backAction = defineWorkspaceAction({
  name: "back",
  label: "Back",
  input: stepInput,
  output: moveResultSchema,
});
const winAction = defineWorkspaceAction({
  name: "win",
  label: "Won",
  input: stepInput,
  output: moveResultSchema,
});
const loseAction = defineWorkspaceAction({
  name: "lose",
  label: "Lost",
  input: stepInput,
  output: moveResultSchema,
});
// The value each asks for is optional here, because Studio also offers the
// move on the record's page without a form: the record rules decide.
const submitAction = defineWorkspaceAction({
  name: "submit",
  label: "Submitted…",
  input: stepInput.extend({ submittedAt: z.string().max(40).optional() }),
  output: moveResultSchema,
});
const passAction = defineWorkspaceAction({
  name: "pass",
  label: "Pass…",
  input: stepInput.extend({ reason: z.string().max(2_000).optional() }),
  output: moveResultSchema,
});

const PLAIN_ACTIONS = [
  pursueAction,
  draftAction,
  backAction,
  winAction,
  loseAction,
] as const;
type PlainAction = (typeof PLAIN_ACTIONS)[number];

type BoardAction = PlainAction | typeof submitAction | typeof passAction;

interface MoveInput {
  entityType: string;
  entityId: string;
  from: OpportunityStatus;
}

/** A move that needs nothing more; dropping the row on its column takes it. */
type PlainMove<T> = T extends PlainAction
  ? {
      action: T;
      label: string;
      input: MoveInput;
      dropTarget?: OpenStatus;
    }
  : never;

/** A move a record offers. */
type RecordMove =
  | PlainMove<PlainAction>
  | {
      action: typeof submitAction;
      label: string;
      input: MoveInput & { submittedAt: string };
      form: {
        presentation: "disclosure";
        submitLabel: string;
        fields: {
          submittedAt: { label: string; control: "text"; hint: string };
        };
      };
    }
  | {
      action: typeof passAction;
      label: string;
      destructive: true;
      input: MoveInput;
      form: {
        presentation: "disclosure";
        submitLabel: string;
        fields: {
          reason: {
            label: string;
            control: "textarea";
            hint: string;
            required: true;
          };
        };
      };
    };

/** The moves open from the record's status, as the lifecycle declares them. */
function recordMoves(
  id: string,
  status: OpportunityStatus,
  day: string,
): RecordMove[] {
  const input = { entityType: OPPORTUNITY, entityId: id, from: status };
  return lifecycleStepsFrom(OPPORTUNITY_LIFECYCLE, status).flatMap(
    (step): RecordMove[] => {
      const { label } = step;
      if (step.action === submitAction.name) {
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
      }
      if (step.action === passAction.name) {
        return [
          {
            action: passAction,
            label,
            destructive: true,
            input,
            form: {
              presentation: "disclosure",
              submitLabel: "Pass",
              fields: {
                reason: {
                  label: "Why pass?",
                  control: "textarea",
                  required: true,
                  hint: "Required. A later search finds this reason before anyone adds the opportunity again.",
                },
              },
            },
          },
        ];
      }
      const to = openStatusSchema.safeParse(step.to);
      const move = {
        label,
        input,
        ...(to.success ? { dropTarget: to.data } : {}),
      };
      switch (step.action) {
        case pursueAction.name:
          return [{ ...move, action: pursueAction }];
        case draftAction.name:
          return [{ ...move, action: draftAction }];
        case backAction.name:
          return [{ ...move, action: backAction }];
        case winAction.name:
          return [{ ...move, action: winAction }];
        case loseAction.name:
          return [{ ...move, action: loseAction }];
        default:
          return [];
      }
    },
  );
}

interface CatalogLink {
  label: string;
  target: { catalog: typeof boardEntries; entityType: string; id: string };
}

function catalogLink(link: EntryLink): CatalogLink[] {
  return link.id.length <= LINKABLE_ID_LENGTH
    ? [
        {
          label: link.label,
          target: {
            catalog: boardEntries,
            entityType: link.entityType,
            id: link.id,
          },
        },
      ]
    : [];
}

function editorLink(id: string): CatalogLink[] {
  return catalogLink({ label: "Open in editor", entityType: OPPORTUNITY, id });
}

function rowItem(
  row: BoardRow,
  day: string,
): {
  id: string;
  title: string;
  metadata: string[];
  badges: { label: string; tone?: "warn" | "error" }[];
  link: { detail: { itemId: string } };
  links: CatalogLink[];
  actionsLabel: string;
  actions: RecordMove[];
} {
  return {
    id: row.id,
    title: row.title,
    metadata: [row.kind, row.organization ?? "", row.amount ?? ""].filter(
      (segment) => segment.length > 0,
    ),
    badges: [{ label: row.when, ...(row.tone ? { tone: row.tone } : {}) }],
    link: { detail: { itemId: row.id } },
    links: [...editorLink(row.id), ...(row.from ? catalogLink(row.from) : [])],
    actionsLabel: "Move",
    actions: recordMoves(row.id, row.status, day),
  };
}

/** The open record's panels: why it fits, its facts, what it links, its moves. */
function openRecordBlocks(
  record: OpenRecord,
  day: string,
): OperatorRegionBlock<BoardAction>[] {
  const linked = [
    ...record.linked.flatMap(catalogLink),
    ...(record.url
      ? [{ label: "Web page", target: { external: record.url } }]
      : []),
  ];
  const moves = recordMoves(record.id, record.status, day).map((move) => {
    if (!("dropTarget" in move)) return move;
    // In the open record a move is a button; dropping belongs to the board.
    const { dropTarget: _drop, ...button } = move;
    return button;
  });
  return [
    ...(record.body
      ? [
          {
            type: "text" as const,
            id: "record-body",
            label: "Why it fits",
            text: record.body,
          },
        ]
      : []),
    { type: "key-values", id: "record-facts", items: record.facts },
    ...(linked.length > 0
      ? [{ type: "links" as const, id: "record-linked", items: linked }]
      : []),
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
    ...(moves.length > 0
      ? [{ type: "actions" as const, id: "record-moves", items: moves }]
      : []),
    { type: "links", id: "record-editor", items: editorLink(record.id) },
  ];
}

/** Won, lost and passed records: their counts, and a list of one status when asked. */
function closedBlock(
  closed: BoardData["closed"],
): OperatorRegionBlock<BoardAction> {
  const selected = CLOSED.find(({ status }) => status === closed.selected);
  return {
    type: "card",
    id: "closed",
    label: "Closed",
    presentation: "section",
    blocks: [
      {
        type: "stats",
        id: "closed-counts",
        items: closed.counts.map(({ value, label, count }) => ({
          label,
          value: count,
          ...(value === "won" ? { tone: "good" as const } : {}),
        })),
      },
      {
        type: "query",
        id: "closed-filter",
        controls: [
          {
            key: "closed",
            label: "Closed records",
            allLabel: "Hide",
            ...(selected ? { value: selected.status } : {}),
            options: closed.counts,
          },
        ],
      },
      ...(selected
        ? [
            {
              type: "list" as const,
              id: "closed-records",
              empty: `Nothing ${selected.label.toLowerCase()}.`,
              items: closed.records.map((record) => ({
                id: record.id,
                title: record.title,
                metadata: record.metadata,
                ...(record.reason ? { description: record.reason } : {}),
                // The title opens it: a closed record has nothing else to do.
                ...editorLink(record.id).map(({ target }) => ({
                  link: target,
                }))[0],
              })),
            },
          ]
        : []),
    ],
  };
}

/** "6 open" in the head, and under it, toned, only what is late or soon. */
function headFacts(
  summary: BoardData["summary"],
): { label: string; tone: "warn" | "error" }[] {
  const count = (n: number, one: string, many: string): string =>
    `${n} ${n === 1 ? one : many}`;
  return [
    ...(summary.missed > 0
      ? [
          {
            label: count(summary.missed, "deadline missed", "deadlines missed"),
            tone: "error" as const,
          },
        ]
      : []),
    ...(summary.overdue > 0
      ? [
          {
            label: count(
              summary.overdue,
              "decision overdue",
              "decisions overdue",
            ),
            tone: "error" as const,
          },
        ]
      : []),
    ...(summary.soon > 0
      ? [
          {
            label: `${summary.soon} due within ${SOON_DAYS} days`,
            tone: "warn" as const,
          },
        ]
      : []),
  ];
}

const opportunityBoard = defineStudioWorkspace({
  id: "opportunities",
  label: "Opportunities",
  description: "Open opportunities, by where they stand.",
  // Beside the action board, which shares the priority and sorts first by id.
  priority: 15,
  permission: "admin",
  section: "home",
  entityCatalog: boardEntries,
  query: boardQuerySchema,
  data: dataSchema,
  actions: [...PLAIN_ACTIONS, submitAction, passAction],
  lifecycle: OPPORTUNITY_LIFECYCLE_INPUT,
  view: ({ data }) => ({
    title: "Opportunities",
    status: { label: `${data.summary.open} open` },
    ...(headFacts(data.summary).length > 0
      ? { facts: headFacts(data.summary) }
      : {}),
    // The kinds as a switch in the head, beside the title.
    ...(data.kinds.options.length > 0
      ? {
          headQuery: {
            key: "kind",
            label: "Kind",
            allLabel: "All kinds",
            ...(data.kinds.selected ? { value: data.kinds.selected } : {}),
            options: data.kinds.options,
          },
        }
      : {}),
    blocks: [
      {
        type: "links" as const,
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
      {
        type: "detail" as const,
        id: "board-detail",
        queryKey: "opportunity",
        empty: "Select an opportunity to read it.",
        master: {
          type: "matrix" as const,
          id: "opportunities",
          columns: 4 as const,
          cells: COLUMNS.map((column) => ({
            id: column.status,
            label: column.label,
            empty: column.empty,
            items: data.rows
              .filter((row) => row.status === column.status)
              .map((row) => rowItem(row, data.today)),
          })),
        },
        ...(data.open
          ? {
              open: {
                forId: data.open.id,
                title: data.open.title,
                blocks: openRecordBlocks(data.open, data.today),
              },
            }
          : {}),
      },
      closedBlock(data.closed),
    ],
  }),
});

export const OPPORTUNITY_BOARD_WORKSPACE_ID = "opportunity-board:opportunities";

export interface OpportunityBoardDeps {
  now?: () => Date;
}

interface Record_ {
  id: string;
  content: string;
  metadata: OpportunityMetadata;
  updated: string;
}

/** The record's metadata as the rules read it; a record that breaks them stays off the board. */
function asRecord(entity: {
  id: string;
  content: string;
  metadata: Record<string, unknown>;
  updated: string;
}): Record_[] {
  const metadata = opportunityMetadataSchema.safeParse(entity.metadata);
  return metadata.success
    ? [
        {
          id: entity.id,
          content: entity.content,
          metadata: metadata.data,
          updated: entity.updated,
        },
      ]
    : [];
}

/** "in 7 days", "today", "3 days late": how far the date is, when it matters. */
function distance(date: StatusDate): string {
  const days = date.days ?? 0;
  const plural = (count: number): string =>
    `${count} day${count === 1 ? "" : "s"}`;
  if (date.overdue) return ` · ${plural(-days)} late`;
  if (!date.soon) return "";
  return days === 0 ? " · today" : ` · in ${plural(days)}`;
}

function rowWhen(date: StatusDate): string {
  if (date.date === undefined) {
    return date.field === "deadline" ? "no deadline" : "no decision date";
  }
  const prefix = date.field === "deadline" ? "deadline" : "decision by";
  return `${prefix} ${formatShortDate(date.date)}${distance(date)}`;
}

/** What a closed record was: its kind, from whom, how much, and when. */
function closedMetadata(metadata: OpportunityMetadata): string[] {
  return [
    metadata.kind,
    metadata.organization ?? "",
    metadata.amount ?? "",
    metadata.submittedAt
      ? `submitted ${formatShortDate(metadata.submittedAt)}`
      : "",
    metadata.decisionBy
      ? `decision by ${formatShortDate(metadata.decisionBy)}`
      : "",
  ].filter((segment) => segment.length > 0);
}

function longDate(day: string): string {
  return `${formatShortDate(day)} ${day.slice(0, 4)}`;
}

function toneOf(date: StatusDate): "warn" | "error" | undefined {
  return date.overdue ? "error" : date.soon ? "warn" : undefined;
}

/** Local entries of a type this brain holds; the rest are only named. */
function localEntry(
  written: string,
  types: ReadonlySet<string>,
): { type: string; id: string } | undefined {
  const address = parseEntryAddress(written);
  return address && address.brain === undefined && types.has(address.type)
    ? { type: address.type, id: address.id }
    : undefined;
}

/** Sorted by the date that matters, soonest first, undated last. */
function byDate(a: { date: StatusDate }, b: { date: StatusDate }): number {
  if (a.date.date === undefined) return b.date.date === undefined ? 0 : 1;
  if (b.date.date === undefined) return -1;
  return a.date.date.localeCompare(b.date.date);
}

/** Registers the opportunity board; a no-op where Studio does not run. */
export async function registerOpportunityBoard(
  context: BoardContext,
  deps: OpportunityBoardDeps,
): Promise<string | undefined> {
  const now = (): Date => deps.now?.() ?? new Date();
  const service = context.entityService;

  /** A mail item's title, as email intake writes it; none when it is gone. */
  const mailTitle = async (
    id: string,
    visibilityScope: ReturnType<typeof permissionToVisibilityScope>,
  ): Promise<string | undefined> => {
    const mail = await service.getEntity({
      entityType: MAIL_ITEM,
      id,
      visibilityScope,
    });
    const title = mail?.metadata["title"];
    return typeof title === "string" && title.length > 0 ? title : undefined;
  };

  /** The mail a record came from: its title, or how many when several. */
  const fromMail = async (
    sources: readonly string[],
    types: ReadonlySet<string>,
    visibilityScope: ReturnType<typeof permissionToVisibilityScope>,
  ): Promise<EntryLink | undefined> => {
    const mails = sources
      .flatMap((source) => {
        const entry = localEntry(source, types);
        return entry ? [entry] : [];
      })
      .filter((entry) => entry.type === MAIL_ITEM);
    const [first] = mails;
    if (!first) return undefined;
    if (mails.length > 1) {
      return {
        label: `from ${mails.length} emails`,
        entityType: MAIL_ITEM,
        id: first.id,
      };
    }
    const title = await mailTitle(first.id, visibilityScope);
    return title
      ? { label: `from ${title}`, entityType: MAIL_ITEM, id: first.id }
      : undefined;
  };

  const openRecord = async (
    record: Record_,
    day: string,
    types: ReadonlySet<string>,
    visibilityScope: ReturnType<typeof permissionToVisibilityScope>,
  ): Promise<OpenRecord> => {
    const { metadata } = record;
    const date = statusDate(metadata, day, SOON_DAYS);
    const addresses = [...metadata.sources, ...metadata.applications];
    const linked = await Promise.all(
      addresses.flatMap((written) => {
        const entry = localEntry(written, types);
        if (!entry) return [];
        return [
          (async (): Promise<EntryLink> => ({
            label:
              (entry.type === MAIL_ITEM
                ? await mailTitle(entry.id, visibilityScope)
                : undefined) ?? written,
            entityType: entry.type,
            id: entry.id,
          }))(),
        ];
      }),
    );
    const body = markdownBody(record.content, { trim: true });
    const tone = date ? toneOf(date) : undefined;
    const facts: OpenRecord["facts"] = [
      { label: "Status", value: statusLabel(metadata.status) },
      { label: "Kind", value: capitalize(metadata.kind) },
      ...(metadata.organization
        ? [{ label: "Organization", value: metadata.organization }]
        : []),
      ...(metadata.amount ? [{ label: "Amount", value: metadata.amount }] : []),
      ...(date?.date
        ? [
            {
              label: date.field === "deadline" ? "Deadline" : "Decision by",
              value: `${longDate(date.date)}${distance(date)}`,
              // Late or soon, as its card says.
              ...(tone ? { tone } : {}),
            },
          ]
        : []),
      ...(metadata.submittedAt
        ? [{ label: "Submitted", value: longDate(metadata.submittedAt) }]
        : []),
      ...(metadata.passedReason
        ? [{ label: "Passed because", value: metadata.passedReason }]
        : []),
      ...(metadata.nextStep
        ? [{ label: "Next step", value: metadata.nextStep }]
        : []),
      { label: "Applicant", value: metadata.applicant },
      ...(metadata.url ? [{ label: "URL", value: metadata.url }] : []),
    ];
    return {
      id: record.id,
      title: metadata.title,
      ...(body.length > 0 ? { body } : {}),
      status: metadata.status,
      facts,
      linked,
      elsewhere: addresses.filter((written) => !localEntry(written, types)),
      ...(metadata.url ? { url: metadata.url } : {}),
    };
  };

  const list = async (
    status: OpportunityStatus,
    visibilityScope: ReturnType<typeof permissionToVisibilityScope>,
  ): Promise<Record_[]> =>
    (
      await service.listEntities({
        entityType: OPPORTUNITY,
        options: {
          filter: { metadata: { status }, visibilityScope },
          sortFields: [{ field: "updated", direction: "desc" }],
          limit: COLUMN_LIMIT,
        },
      })
    ).flatMap(asRecord);

  const load = async (
    caller: OperatorCaller | null,
    asked: z.output<typeof boardQuerySchema>,
  ): Promise<BoardData> => {
    if (!caller) throw new Error("The board requires a signed-in admin");
    const visibilityScope = permissionToVisibilityScope(caller.permission);
    const day = today(now());
    const types = new Set(service.getEntityTypes());
    const open = (
      await Promise.all(
        COLUMNS.map(({ status }) => list(status, visibilityScope)),
      )
    )
      .flat()
      .flatMap((record) => {
        const status = openStatusSchema.safeParse(record.metadata.status);
        const date = statusDate(record.metadata, day, SOON_DAYS);
        return status.success && date
          ? [{ record, status: status.data, date }]
          : [];
      });
    const kind = opportunityKindSchema.safeParse(asked.kind);
    const shown = open
      .filter(
        (entry) => !kind.success || entry.record.metadata.kind === kind.data,
      )
      .sort(byDate);
    const rows = await Promise.all(
      shown.map(async ({ record, status, date }): Promise<BoardRow> => {
        const { metadata } = record;
        const tone = toneOf(date);
        const from = await fromMail(metadata.sources, types, visibilityScope);
        return {
          id: record.id,
          title: metadata.title,
          status,
          kind: metadata.kind,
          ...(metadata.organization
            ? { organization: metadata.organization }
            : {}),
          ...(metadata.amount ? { amount: metadata.amount } : {}),
          when: rowWhen(date),
          ...(tone ? { tone } : {}),
          ...(from ? { from } : {}),
        };
      }),
    );
    const deadlines = open.filter((entry) =>
      OPEN_STATUSES.includes(entry.status),
    );
    const closedAsked = closedStatusSchema.safeParse(asked.closed);
    const counts = await Promise.all(
      CLOSED.map(async ({ status, label }) => ({
        value: status,
        label,
        count: await service.countEntities({
          entityType: OPPORTUNITY,
          options: { filter: { metadata: { status }, visibilityScope } },
        }),
      })),
    );
    const closedRecords = closedAsked.success
      ? await list(closedAsked.data, visibilityScope)
      : [];
    const opened = asked.opportunity
      ? await service.getEntity({
          entityType: OPPORTUNITY,
          id: asked.opportunity,
          visibilityScope,
        })
      : null;
    const openedRecord = opened ? asRecord(opened)[0] : undefined;
    return {
      today: day,
      rows,
      ...(openedRecord
        ? {
            open: await openRecord(openedRecord, day, types, visibilityScope),
          }
        : {}),
      summary: {
        open: open.length,
        missed: deadlines.filter((entry) => entry.date.overdue).length,
        overdue: open.filter(
          (entry) => entry.status === "submitted" && entry.date.overdue,
        ).length,
        soon: deadlines.filter((entry) => entry.date.soon).length,
      },
      kinds: {
        options: opportunityKindSchema.options.flatMap((value) => {
          const count = open.filter(
            (entry) => entry.record.metadata.kind === value,
          ).length;
          return count > 0 ? [{ value, label: KIND_LABELS[value], count }] : [];
        }),
        ...(kind.success ? { selected: kind.data } : {}),
      },
      closed: {
        counts,
        ...(closedAsked.success ? { selected: closedAsked.data } : {}),
        records: closedRecords.map((record) => ({
          id: record.id,
          title: record.metadata.title,
          metadata: closedMetadata(record.metadata),
          ...(record.metadata.passedReason
            ? { reason: record.metadata.passedReason }
            : {}),
        })),
      },
    };
  };

  /** Moves a record as the lifecycle declares; the shell has checked its status allows it. */
  const move = async (
    caller: OperatorCaller | null,
    actionName: string,
    input: {
      entityId: string;
      from?: OpportunityStatus | undefined;
      reason?: string | undefined;
      submittedAt?: string | undefined;
    },
  ): Promise<Record<string, never>> => {
    if (!caller) throw new Error("Moving an opportunity requires an admin");
    const entity = await service.getEntity({
      entityType: OPPORTUNITY,
      id: input.entityId,
      visibilityScope: permissionToVisibilityScope(caller.permission),
    });
    if (!entity) {
      throw new SdkError("not_found", {
        publicMessage: "This opportunity is no longer here.",
      });
    }
    const current = opportunityStatusSchema.safeParse(
      entity.metadata["status"],
    );
    if (!current.success) {
      throw new SdkError("conflict", {
        publicMessage: "This opportunity has no status the board knows.",
      });
    }
    if (input.from !== undefined && input.from !== current.data) {
      throw new SdkError("conflict", {
        publicMessage: `This opportunity is now ${statusLabel(current.data)}; your move was not applied.`,
      });
    }
    const to = OPPORTUNITY_LIFECYCLE.steps.find(
      (step) => step.action === actionName && step.from.includes(current.data),
    )?.to;
    if (to === undefined) {
      throw new SdkError("conflict", {
        publicMessage: `This opportunity is ${statusLabel(current.data)}; that move is not open to it.`,
      });
    }
    const reason = input.reason?.trim();
    const sent = input.submittedAt?.trim();
    // The record's own rules, which the entity service applies to every
    // write, decide; the board only says what they refused.
    const metadata = opportunityMetadataSchema.safeParse({
      ...entity.metadata,
      status: to,
      ...(actionName === passAction.name && reason
        ? { passedReason: reason }
        : {}),
      ...(actionName === submitAction.name
        ? { submittedAt: sent && sent.length > 0 ? sent : today(now()) }
        : {}),
    });
    if (!metadata.success) {
      throw new SdkError("invalid_input", {
        publicMessage: refusal(
          actionName,
          metadata.error.issues.map((issue) => ({
            field: String(issue.path[0] ?? ""),
            message: issue.message,
          })),
        ),
      });
    }
    const result = await service.updateEntity({
      entity: { ...entity, metadata: metadata.data },
      options: { expectedContentHash: entity.contentHash },
    });
    if (result.skipReason === "content-conflict") {
      throw new SdkError("conflict", {
        publicMessage:
          "This opportunity changed while you moved it; try again.",
      });
    }
    return {};
  };

  if (!context.studio.isAvailable()) return undefined;
  return context.studio.register(
    context.studio.source({
      definition: opportunityBoard,
      bind: (bindingContext) =>
        opportunityBoard.bind(bindingContext, {
          // A record links to its mail, notes and documents, whatever their type.
          listEntityTypes: () => service.getEntityTypes(),
          load: ({ caller, query }) =>
            load(caller, query.get(boardQuerySchema)),
          actions: [
            ...PLAIN_ACTIONS.map((action) =>
              action.bind(bindingContext, ({ caller, input }) =>
                move(caller, action.name, input),
              ),
            ),
            submitAction.bind(bindingContext, ({ caller, input }) =>
              move(caller, submitAction.name, input),
            ),
            passAction.bind(bindingContext, ({ caller, input }) =>
              move(caller, passAction.name, input),
            ),
          ],
        }),
    }),
  );
}

/** What the record rules refused, in a sentence for the person who moved it. */
function refusal(
  actionName: string,
  issues: readonly { field: string; message: string }[],
): string {
  if (issues.some(({ field }) => field === "passedReason")) {
    return "Not passed: say why. A passed opportunity keeps its reason, so a later search finds it.";
  }
  if (issues.some(({ field }) => field === "submittedAt")) {
    return "Not submitted: write the date it was sent as YYYY-MM-DD.";
  }
  const verb = actionName === passAction.name ? "passed" : "moved";
  return `Not ${verb}: ${issues.map(({ field, message }) => (field ? `${field}: ${message}` : message)).join("; ")}.`;
}
