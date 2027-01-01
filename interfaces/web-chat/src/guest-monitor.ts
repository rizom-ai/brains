import {
  defineStudioWorkspace,
  defineWorkspaceAction,
} from "@brains/sdk/services";
import type { InterfaceRuntime } from "@brains/sdk/internal/interface-runtime";

/** What the guest monitor reads and asks of the brain. */
type GuestMonitorHost = Pick<
  InterfaceRuntime,
  "studio" | "entityReads" | "request"
>;
import { z } from "@brains/utils/zod";
import { formatByteSize } from "@brains/utils/string-utils";
import { SdkError, noteCaptureContract, sdkErrorFrom } from "@brains/contracts";

/** A refusal Studio shows the owner: its code and why. */
function refused(
  code: "not_found" | "no_handler",
  publicMessage: string,
): SdkError {
  return new SdkError(code, { publicMessage });
}
import {
  guestRefusalCategorySchema,
  type GuestRefusalCategory,
} from "@brains/contracts/chat";
import type { GuestAccessControl } from "./guest-access-control";
import type { GuestUsageBounds } from "./guest-policy";
import {
  guestUsageDenialReasonSchema,
  guestUsageStateSchema,
  type GuestUsageDenialReason,
  type GuestUsageEvent,
  type GuestUsageRecord,
} from "./guest-usage-record";
import { sha256Hex } from "@brains/utils/hash";

const RECENT = 20;
const VISITORS = 10;
const QUESTION_CELL = 280;
const count = z.number().int().nonnegative();

const periodSchema = z.object({
  questions: count,
  /** Screened out, by why. */
  refused: z.partialRecord(guestRefusalCategorySchema, count),
  /** Answered because screening failed. */
  unscreened: count,
});
type Period = z.output<typeof periodSchema>;

const monitorDataSchema = z.object({
  door: z.object({
    /** Managed by the brain's budget; otherwise configuration owns it. */
    managed: z.boolean(),
    open: z.boolean(),
    ready: z.boolean(),
    /** The brain's budget, set under Spending. */
    budget: z.enum(["set", "none", "unreadable"]),
    /** That budget has money left. */
    funded: z.boolean(),
  }),
  today: periodSchema,
  month: periodSchema,
  recent: z
    .array(
      z.object({
        id: z.string(),
        openedAt: count,
        state: guestUsageStateSchema,
        refusedAs: guestRefusalCategorySchema.optional(),
        question: z.string().optional(),
        cost: z.string(),
      }),
    )
    .max(RECENT),
  visitors: z
    .array(z.object({ visitor: z.string(), questions: count }))
    .max(VISITORS),
  denials: z.array(
    z.object({
      reason: guestUsageDenialReasonSchema,
      detailed: count,
      counted: count,
    }),
  ),
  detailedDenials: count,
  maxDetailedDenials: count,
  recording: z.object({
    status: z.enum(["healthy", "degraded", "unhealthy"]),
    message: z.string(),
    records: count,
    maxRecords: count,
    storedBytes: count,
    maxStoredBytes: count,
    retentionDays: count,
  }),
  canSaveQuestions: z.boolean(),
});
type MonitorData = z.output<typeof monitorDataSchema>;

const saveQuestionAction = defineWorkspaceAction({
  name: "save-question",
  label: "Save as note",
  permission: "admin",
  confirmation: { kind: "prepared" },
  input: z.object({ recordId: z.string().regex(/^[a-f0-9]{64}$/) }),
  output: z.object({ noteId: z.string() }),
});

const denialLabels: Record<GuestUsageDenialReason, string> = {
  unavailable: "Guest chat unavailable",
  "invalid-input": "Invalid question",
  "conversation-unavailable": "Conversation gone",
  "submission-conflict": "Conflicting resend",
  "visitor-busy": "Visitor already waiting",
  "deployment-busy": "Guest chat busy",
  "network-busy": "Network already waiting",
  "visitor-rate-limit": "Visitor over their limit",
  "network-rate-limit": "Network over its limit",
  "deployment-rate-limit": "Guest chat over its limit",
  "conversation-limit": "Conversation too long",
  "budget-exhausted": "Allowance used up",
  forbidden: "Refused origin",
  method: "Wrong method",
  "media-type": "Not JSON",
  "invalid-request": "Malformed request",
  oversized: "Too large",
  "not-found": "Unknown conversation",
  closed: "Guest chat closed",
  "record-full": "Record full",
  "record-unavailable": "Record unavailable",
};

const outcomeLabels: Record<GuestUsageEvent["state"], string> = {
  pending: "Not admitted",
  unresolved: "Unresolved",
  completed: "Answered",
  refused: "Screened out",
  failed: "Failed",
};

const refusalLabels: Record<GuestRefusalCategory, string> = {
  "off-topic": "Off topic",
  abusive: "Abusive",
  injection: "Tried to change its instructions",
  harmful: "Harmful",
};

function outcome(event: MonitorData["recent"][number]): string {
  if (!event.refusedAs) return outcomeLabels[event.state];
  const why = refusalLabels[event.refusedAs];
  return `${outcomeLabels.refused}: ${why.charAt(0).toLowerCase()}${why.slice(1)}`;
}

const total = (counts: Period["refused"]): number =>
  Object.values(counts).reduce((sum, value) => sum + value, 0);

/** Whole cents, except a measured cost below a cent keeps its precision. */
function money(microUsd: number): string {
  const usd = microUsd / 1_000_000;
  return `$${usd > 0 && usd < 0.01 ? usd.toFixed(4) : usd.toFixed(2)}`;
}

/** Why managed guest chat is on or off, by the brain's budget. */
function managedLabel(door: MonitorData["door"]): string {
  if (door.open) return "Guest chat is on — it spends from the brain's budget";
  if (door.budget === "unreadable")
    return "Off: the brain's budget cannot be read right now";
  if (door.budget === "none") return "Off: no budget set in Spending";
  if (!door.funded) return "Off: the brain's budget is used up";
  return "Off: the guest profile is not ready yet";
}

function period(events: GuestUsageEvent[], since: number): Period {
  const admitted = events.filter(
    (event) => event.state !== "pending" && event.openedAt >= since,
  );
  return {
    questions: admitted.length,
    refused: admitted.reduce<Period["refused"]>(
      (tally, event) =>
        event.refusedAs
          ? { ...tally, [event.refusedAs]: (tally[event.refusedAs] ?? 0) + 1 }
          : tally,
      {},
    ),
    unscreened: admitted.filter((event) => event.unscreened).length,
  };
}

const guestMonitor = defineStudioWorkspace({
  id: "guest-chat",
  label: "Visitor questions",
  keywords: ["Guest chat", "Public Ask"],
  priority: 80,
  permission: "admin",
  section: "chat",
  data: monitorDataSchema,
  actions: [saveQuestionAction],
  view: ({ data }) => {
    const door = data.door;
    const month = data.month;
    return {
      kicker: "Public questions",
      title: "Visitor questions",
      description:
        "What visitors asked, and what screening turned away. What guest chat may spend is set in Spending.",
      status: {
        label: door.managed
          ? managedLabel(door)
          : door.open
            ? "Guest chat is on"
            : "Guest chat is off",
        tone: door.open ? "good" : "neutral",
      },
      blocks: [
        {
          type: "stats",
          id: "guest-numbers",
          items: [
            {
              label: "Questions today",
              value: data.today.questions,
              caption: `${month.questions} this month`,
            },
            {
              label: "Screened out today",
              value: total(data.today.refused),
              caption: `${total(month.refused)} this month, answered with the refusal`,
            },
            {
              label: "Unscreened",
              value: month.unscreened,
              caption: "This month, answered because screening failed",
              tone: month.unscreened > 0 ? "warn" : "neutral",
            },
          ],
        },
        ...(door.managed
          ? [
              {
                type: "notice" as const,
                id: "guest-budget-note",
                text: "Guest chat is open while the brain's budget has money left. Set it, and see what guest chat spent, in Spending.",
              },
            ]
          : []),
        {
          type: "key-values",
          id: "guest-recording",
          items: [
            { label: "Usage record", value: data.recording.message },
            {
              label: "Kept for",
              value: `${data.recording.retentionDays} days`,
            },
            {
              label: "Records",
              value: `${data.recording.records} of ${data.recording.maxRecords}`,
            },
            {
              label: "Question text",
              value: `${formatByteSize(data.recording.storedBytes)} of ${formatByteSize(data.recording.maxStoredBytes)}`,
            },
          ],
        },
        {
          type: "table",
          id: "guest-recent",
          empty: "No guest questions yet.",
          columns: [
            { key: "when", label: "When" },
            { key: "question", label: "Question" },
            { key: "outcome", label: "Outcome" },
            { key: "cost", label: "Cost" },
          ],
          rows: data.recent.map((event) => ({
            id: event.id,
            cells: {
              when: new Date(event.openedAt).toISOString(),
              question: event.question ?? "Not recorded",
              outcome: outcome(event),
              cost: event.cost,
            },
            ...(data.canSaveQuestions && event.question
              ? {
                  actions: [
                    {
                      action: saveQuestionAction,
                      input: { recordId: event.id },
                    },
                  ],
                }
              : {}),
          })),
        },
        {
          type: "table",
          id: "guest-screening",
          empty: "No questions screened out.",
          columns: [
            { key: "reason", label: "Screened out because" },
            { key: "today", label: "Today" },
            { key: "month", label: "This month" },
          ],
          rows: guestRefusalCategorySchema.options
            .filter((category) => (month.refused[category] ?? 0) > 0)
            .map((category) => ({
              id: category,
              cells: {
                reason: refusalLabels[category],
                today: data.today.refused[category] ?? 0,
                month: month.refused[category] ?? 0,
              },
            })),
        },
        {
          type: "table",
          id: "guest-denials",
          empty: "No refusals recorded.",
          columns: [
            { key: "reason", label: "Refused because" },
            { key: "detailed", label: "Kept in detail" },
            { key: "counted", label: "Counted by day" },
          ],
          rows: data.denials.map((denial) => ({
            id: denial.reason,
            cells: {
              reason: denialLabels[denial.reason],
              detailed: denial.detailed,
              counted: denial.counted,
            },
          })),
        },
        ...(data.detailedDenials >= data.maxDetailedDenials
          ? [
              {
                type: "notice" as const,
                id: "guest-denials-aggregated",
                tone: "warn" as const,
                text: `Detailed refusals are full (${data.detailedDenials} kept); further refusals are only counted, by day and reason.`,
              },
            ]
          : []),
        {
          type: "table",
          id: "guest-visitors",
          empty: "No visitors in the record.",
          columns: [
            { key: "visitor", label: "Visitor" },
            { key: "questions", label: "Questions" },
          ],
          rows: data.visitors.map((visitor) => ({
            id: visitor.visitor,
            cells: visitor,
          })),
        },
        {
          type: "text",
          id: "guest-window",
          text: `Recent questions and visitors cover only what the record still keeps: the last ${data.recording.retentionDays} days.`,
        },
      ],
    };
  },
});

export interface GuestMonitorDeps {
  record: GuestUsageRecord;
  bounds: GuestUsageBounds;
  /** The record's clock: today and this month are its days, not the host's. */
  now: () => number;
  /** Present when the brain's budget manages the door rather than configuration. */
  control: GuestAccessControl | undefined;
  /** Whether configured guest chat is open when the budget does not manage it. */
  configuredOpen: () => boolean;
}

async function load(
  deps: GuestMonitorDeps,
  context: GuestMonitorHost,
): Promise<MonitorData> {
  const { record, bounds, control } = deps;
  const now = new Date(deps.now());
  const today = Date.UTC(
    now.getUTCFullYear(),
    now.getUTCMonth(),
    now.getUTCDate(),
  );
  const month = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1);
  const [events, denials, days, health, status] = await Promise.all([
    record.list(bounds.maxRecords),
    record.denials(bounds.maxDenialRecords),
    record.denialCounts(),
    record.health(),
    control?.status(),
  ]);
  const reasons = [
    ...new Set<GuestUsageDenialReason>([
      ...denials.map((denial) => denial.reason),
      ...days.flatMap((day) =>
        Object.keys(day.counts).flatMap((key) => {
          const reason = guestUsageDenialReasonSchema.safeParse(key);
          return reason.success ? [reason.data] : [];
        }),
      ),
    ]),
  ];
  const visitors = Object.entries(
    events.reduce<Record<string, number>>((tally, event) => {
      if (!event.visitor || event.state === "pending") return tally;
      const short = event.visitor.slice(0, 8);
      return { ...tally, [short]: (tally[short] ?? 0) + 1 };
    }, {}),
  )
    .sort(([a, x], [b, y]) => y - x || a.localeCompare(b))
    .slice(0, VISITORS)
    .map(([visitor, questions]) => ({ visitor, questions }));
  return {
    door: {
      managed: control !== undefined,
      open: control ? status?.enabled === true : deps.configuredOpen(),
      ready: status?.ready ?? true,
      budget:
        control && !status
          ? "unreadable"
          : (status?.budgetMicroUsd ?? 0) > 0
            ? "set"
            : "none",
      funded: status?.funded === true,
    },
    today: period(events, today),
    month: period(events, month),
    recent: events
      .filter((event) => event.state !== "pending")
      .slice(0, RECENT)
      .map((event) => ({
        id: event.id,
        openedAt: event.openedAt,
        state: event.state,
        ...(event.refusedAs ? { refusedAs: event.refusedAs } : {}),
        ...(event.question
          ? {
              question:
                event.question.length > QUESTION_CELL
                  ? `${event.question.slice(0, QUESTION_CELL)}…`
                  : event.question,
            }
          : {}),
        cost:
          event.cost?.state === "known"
            ? money(event.cost.microUsd)
            : event.state === "unresolved"
              ? "Not settled"
              : "Unknown",
      })),
    visitors,
    denials: reasons.map((reason) => ({
      reason,
      detailed: denials.filter((denial) => denial.reason === reason).length,
      counted: days.reduce((sum, day) => sum + (day.counts[reason] ?? 0), 0),
    })),
    detailedDenials: denials.length,
    maxDetailedDenials: bounds.maxDenialRecords,
    recording: {
      status: health.status,
      message: health.message,
      records: health.details?.["records"] ?? 0,
      maxRecords: bounds.maxRecords,
      storedBytes: health.details?.["storedBytes"] ?? 0,
      maxStoredBytes: bounds.maxStoredBytes,
      retentionDays: Math.ceil(bounds.retentionSeconds / 86_400),
    },
    canSaveQuestions: context.entityReads.hasEntityType("note"),
  };
}

/**
 * The owner's view of the public endpoint: what visitors asked and what it
 * cost, refusals by reason, and the record's health.
 * Admin only. Reading it never saves anything; a question becomes a note only
 * through its own confirmed action.
 */
export async function registerGuestMonitor(
  context: GuestMonitorHost,
  deps: GuestMonitorDeps,
): Promise<void> {
  if (!context.studio.isAvailable()) return;
  await context.studio.register(
    context.studio.source({
      definition: guestMonitor,
      bind: (binding) =>
        guestMonitor.bind(binding, {
          load: () => load(deps, context),
          actions: [
            saveQuestionAction.bind(
              binding,
              async ({ input }) => {
                const event = await deps.record.get(input.recordId);
                if (!event?.question)
                  throw refused(
                    "not_found",
                    "This record kept no question text",
                  );
                // Notes are the note plugin's to write; it keeps them private.
                const saved = await context.request(noteCaptureContract, {
                  id: `visitor-question-${input.recordId.slice(0, 16)}`,
                  title: "Visitor question",
                  body: event.question,
                });
                if (saved.status === "unavailable")
                  throw refused("no_handler", "Notes are unavailable");
                if (saved.status === "failed") throw sdkErrorFrom(saved.error);
                return { noteId: saved.data.noteId };
              },
              async ({ input }) => {
                const event = await deps.record.get(input.recordId);
                if (!event?.question)
                  throw refused(
                    "not_found",
                    "This record kept no question text",
                  );
                const shown =
                  event.question.length > 300
                    ? `${event.question.slice(0, 300)}…`
                    : event.question;
                return {
                  summary: `Save this visitor question as a private note? “${shown}”`,
                  revision: sha256Hex(event.question),
                };
              },
            ),
          ],
        }),
    }),
  );
}
