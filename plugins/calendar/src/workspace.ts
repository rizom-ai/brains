import {
  defineStudioWorkspace,
  workspaceActionOf,
  type ActionDefinition,
  type WorkspaceActionDefinition,
} from "@brains/sdk/services";
import { z } from "@brains/utils/zod";
import { agendaItemSchema, type AgendaItem } from "./agenda";
import { eventEntity } from "./entity/event-entity";
import { calendarResetLinks, linksOutput } from "./feed";
import { DAY_MS } from "./model";
import {
  calendarGoogleDisconnect,
  googleStatusSchema,
} from "./google/connection";
import { calendarAdd } from "./planning";
import { calendarSummarySchema } from "./reading";
import {
  calendarRefresh,
  calendarSubscribe,
  calendarUnsubscribe,
} from "./subscriptions";

type PeriodSchema = z.ZodEnum<{
  week: "week";
  month: "month";
  quarter: "quarter";
}>;
const periodSchema: PeriodSchema = z.enum(["week", "month", "quarter"]);
export type CalendarPeriod = z.output<PeriodSchema>;

/** How far ahead each period looks, and what the page calls it. */
export const PERIODS: Record<
  CalendarPeriod,
  { days: number; label: string; title: string }
> = {
  week: { days: 7, label: "7 days", title: "The next 7 days" },
  month: { days: 30, label: "30 days", title: "The next 30 days" },
  quarter: { days: 90, label: "90 days", title: "The next 90 days" },
};

type OutcomeSchema = z.ZodEnum<{
  connected: "connected";
  declined: "declined";
  failed: "failed";
}>;
const outcomeSchema: OutcomeSchema = z.enum([
  "connected",
  "declined",
  "failed",
]);

type CalendarQuerySchema = z.ZodObject<{
  period: z.ZodOptional<PeriodSchema>;
  google: z.ZodOptional<OutcomeSchema>;
}>;
export const calendarQuerySchema: CalendarQuerySchema = z.object({
  period: periodSchema.optional(),
  /** How connecting Google Calendar went, on the way back from Google. */
  google: outcomeSchema.optional(),
});

const OUTCOME_NOTICES = {
  connected: { tone: "good", text: "Google Calendar is connected." },
  declined: {
    tone: "neutral",
    text: "Google Calendar was not connected. Connect again when you are ready.",
  },
  failed: {
    tone: "warn",
    text: "Google Calendar could not be connected. Check the app's client secret and redirect URI under Connections, then connect again.",
  },
} as const;

type CalendarDataSchema = z.ZodObject<{
  timezone: z.ZodString;
  today: z.ZodString;
  period: PeriodSchema;
  admin: z.ZodBoolean;
  events: z.ZodArray<typeof agendaItemSchema>;
  more: z.ZodBoolean;
  calendars: z.ZodArray<typeof calendarSummarySchema>;
  links: typeof linksOutput.shape.links;
  google: z.ZodOptional<typeof googleStatusSchema>;
  outcome: z.ZodOptional<OutcomeSchema>;
}>;
/** What the Calendar page is drawn from. */
export const calendarDataSchema: CalendarDataSchema = z.object({
  timezone: z.string(),
  today: z.string(),
  period: periodSchema,
  /** Whether the reader runs the calendar: its calendars and addresses show. */
  admin: z.boolean(),
  events: z.array(agendaItemSchema),
  more: z.boolean(),
  calendars: z.array(calendarSummarySchema),
  links: linksOutput.shape.links,
  /** The Google Calendar connection, for those who run the calendar. */
  google: googleStatusSchema.optional(),
  outcome: outcomeSchema.optional(),
});
export type CalendarData = z.output<CalendarDataSchema>;

/** An action as the page offers it. */
type OnPage<TAction> =
  TAction extends ActionDefinition<infer TName, infer TInput, infer TOutput>
    ? WorkspaceActionDefinition<TName, TInput, TOutput>
    : never;

const addEvent: OnPage<typeof calendarAdd> = workspaceActionOf(calendarAdd, {
  label: "Add event",
});
const subscribe: OnPage<typeof calendarSubscribe> = workspaceActionOf(
  calendarSubscribe,
  {
    label: "Follow a calendar",
  },
);
const unsubscribe: OnPage<typeof calendarUnsubscribe> = workspaceActionOf(
  calendarUnsubscribe,
  { label: "Stop following" },
);
const refresh: OnPage<typeof calendarRefresh> = workspaceActionOf(
  calendarRefresh,
  { label: "Read again now" },
);
const resetLinks: OnPage<typeof calendarResetLinks> = workspaceActionOf(
  calendarResetLinks,
  { label: "Replace the addresses" },
);

const disconnectGoogle: OnPage<typeof calendarGoogleDisconnect> =
  workspaceActionOf(calendarGoogleDisconnect, {
    label: "Disconnect Google Calendar",
  });

export const calendarWorkspaceActions: readonly [
  typeof addEvent,
  typeof subscribe,
  typeof unsubscribe,
  typeof refresh,
  typeof resetLinks,
  typeof disconnectGoogle,
] = [addEvent, subscribe, unsubscribe, refresh, resetLinks, disconnectGoogle];

const dayName = new Intl.DateTimeFormat("en-GB", {
  weekday: "long",
  day: "numeric",
  month: "long",
  timeZone: "UTC",
});

/** A day as the page heads it: Today, Tomorrow, or Monday 15 March. */
function dayLabel(day: string, today: string): string {
  const name = dayName.format(new Date(`${day}T00:00:00Z`));
  const ahead = Math.round((Date.parse(day) - Date.parse(today)) / DAY_MS);
  if (ahead === 0) return `Today, ${name}`;
  if (ahead === 1) return `Tomorrow, ${name}`;
  return name;
}

/** The events of each day that has any, in order. */
function byDay(events: readonly AgendaItem[]): [string, AgendaItem[]][] {
  return [
    ...events
      .reduce(
        (days, event) =>
          days.set(event.day, [...(days.get(event.day) ?? []), event]),
        new Map<string, AgendaItem[]>(),
      )
      .entries(),
  ];
}

/** An all-day event that runs past its first day says until when. */
function lastDay(event: AgendaItem): string | undefined {
  const last = new Date(Date.parse(event.end) - DAY_MS)
    .toISOString()
    .slice(0, 10);
  return event.allDay && last > event.start.slice(0, 10)
    ? `Until ${dayName.format(new Date(`${last}T00:00:00Z`))}`
    : undefined;
}

const KIND_LABELS = {
  brain: "Kept in this brain",
  subscribed: "Followed",
  google: "Google Calendar",
} as const;

const REPEATS = [
  { value: "FREQ=DAILY", label: "Every day" },
  { value: "FREQ=WEEKLY", label: "Every week" },
  { value: "FREQ=MONTHLY", label: "Every month" },
  { value: "FREQ=YEARLY", label: "Every year" },
];

const moment = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "long",
  hour: "2-digit",
  minute: "2-digit",
  timeZone: "UTC",
  timeZoneName: "short",
});

/**
 * The Calendar page: what is planned, day by day, from the brain's own
 * events and the calendars it follows; beside it, for those who run the
 * calendar, the calendars it follows and the addresses that show its events
 * elsewhere.
 */
export const calendarWorkspace: ReturnType<
  typeof defineStudioWorkspace<
    "calendar",
    CalendarDataSchema,
    typeof calendarWorkspaceActions,
    CalendarQuerySchema
  >
> = defineStudioWorkspace({
  id: "calendar",
  label: "Calendar",
  description:
    "What is planned: the brain's events and the calendars it follows.",
  keywords: ["Events", "Agenda", "Schedule", "iCal"],
  priority: 60,
  permission: "trusted",
  section: "home",
  // The agent reads calendar_list and acts through calendar_act.
  agent: false,
  query: calendarQuerySchema,
  data: calendarDataSchema,
  actions: calendarWorkspaceActions,
  view: ({ data }) => {
    const days = byDay(data.events);
    const { google } = data;
    const period = PERIODS[data.period];
    return {
      kicker: "Calendar",
      title: period.title,
      description: `Times are shown in ${data.timezone.replaceAll("_", " ")}.`,
      status: {
        label:
          data.events.length === 1
            ? "1 event"
            : `${data.events.length}${data.more ? "+" : ""} events`,
        tone: "neutral",
      },
      headQuery: {
        key: "period",
        label: "Period",
        value: data.period,
        options: periodSchema.options.map((value) => ({
          value,
          label: PERIODS[value].label,
        })),
      },
      ...(data.admin
        ? {
            primaryAction: {
              action: addEvent,
              label: "Add event",
              input: { date: data.today },
              form: {
                presentation: "disclosure" as const,
                submitLabel: "Add event",
                fields: {
                  title: { label: "Title", control: "text" as const },
                  date: { label: "Day", control: "date" as const },
                  startTime: {
                    label: "Starts",
                    control: "text" as const,
                    hint: "A clock time, such as 09:30. Leave empty for an event that lasts all day.",
                  },
                  endTime: { label: "Ends", control: "text" as const },
                  endDate: {
                    label: "Last day",
                    control: "date" as const,
                    hint: "Only for an event that runs past its first day.",
                  },
                  timezone: {
                    label: "Time zone",
                    control: "text" as const,
                    hint: `Left empty, ${data.timezone.replaceAll("_", " ")}.`,
                  },
                  location: { label: "Where", control: "text" as const },
                  url: { label: "Link", control: "url" as const },
                  recurrence: {
                    label: "Repeats",
                    control: "select" as const,
                    hint: "Leave empty for an event that happens once.",
                    options: REPEATS,
                  },
                  shared: {
                    label: "The whole team sees it",
                    control: "checkbox" as const,
                  },
                  notes: { label: "Notes", control: "textarea" as const },
                },
              },
            },
          }
        : {}),
      blocks: [
        ...(data.outcome
          ? [{ type: "notice" as const, ...OUTCOME_NOTICES[data.outcome] }]
          : []),
        {
          type: "columns",
          id: "calendar",
          primary:
            days.length === 0
              ? [
                  {
                    type: "notice",
                    tone: "neutral",
                    text: `Nothing is planned in ${period.title.toLowerCase()}.`,
                  },
                ]
              : days.map(([day, events]) => ({
                  type: "card",
                  id: `day-${day}`,
                  label: dayLabel(day, data.today),
                  blocks: [
                    {
                      type: "list",
                      id: `events-${day}`,
                      empty: "Nothing planned.",
                      items: events.map((event) => ({
                        id: event.id,
                        title: event.title,
                        ...(event.notes
                          ? { description: event.notes.split("\n")[0] ?? "" }
                          : {}),
                        metadata: [
                          event.time ?? "All day",
                          lastDay(event),
                          event.location,
                          event.kind === "brain" ? undefined : event.calendar,
                          event.repeats ? "Repeats" : undefined,
                        ].flatMap((value) => (value ? [value] : [])),
                        ...(event.cancelled
                          ? {
                              badges: [
                                { label: "Cancelled", tone: "warn" as const },
                              ],
                            }
                          : {}),
                        ...(event.event
                          ? { link: { entity: eventEntity, id: event.event } }
                          : event.url?.startsWith("https://")
                            ? { link: { external: event.url } }
                            : {}),
                      })),
                    },
                  ],
                })),
          aside: data.admin
            ? [
                {
                  type: "card",
                  id: "calendars",
                  label: "Calendars",
                  blocks: [
                    {
                      type: "list",
                      id: "calendar-list",
                      empty: "No calendars.",
                      items: data.calendars.map((calendar) => ({
                        id: calendar.id,
                        title: calendar.name,
                        ...(calendar.error
                          ? {
                              description: `Could not be read: ${calendar.error}. Showing what it held before.`,
                              tone: "warn" as const,
                            }
                          : {}),
                        metadata: [
                          KIND_LABELS[calendar.kind],
                          calendar.events === 1
                            ? "1 event"
                            : `${calendar.events} events`,
                        ],
                        ...(calendar.kind === "subscribed"
                          ? {
                              actions: [
                                {
                                  action: unsubscribe,
                                  label: "Stop following",
                                  input: { id: calendar.id },
                                },
                              ],
                            }
                          : {}),
                      })),
                    },
                    {
                      type: "actions",
                      id: "calendar-actions",
                      items: [
                        {
                          action: subscribe,
                          label: "Follow a calendar",
                          form: {
                            presentation: "disclosure",
                            submitLabel: "Follow",
                            fields: {
                              url: {
                                label: "Calendar address",
                                control: "text",
                                hint: "Its iCal address, starting with https:// or webcal://. In Google Calendar: Settings, the calendar, Secret address in iCal format.",
                              },
                              name: {
                                label: "Name",
                                control: "text",
                                hint: "Left empty, the calendar's own name.",
                              },
                            },
                          },
                        },
                        ...(data.calendars.some(
                          (calendar) => calendar.kind !== "brain",
                        )
                          ? [{ action: refresh, input: {} }]
                          : []),
                      ],
                    },
                  ],
                },
                ...(google
                  ? [
                      {
                        type: "card" as const,
                        id: "google",
                        label: "Google Calendar",
                        blocks: [
                          ...(google.error
                            ? [
                                {
                                  type: "notice" as const,
                                  tone: "warn" as const,
                                  text: `Google could not be reached: ${google.error}. Showing what it held before.`,
                                },
                              ]
                            : []),
                          { type: "text" as const, text: google.next },
                          ...(google.status === "not-set-up"
                            ? [
                                {
                                  type: "links" as const,
                                  items: [
                                    {
                                      label: "Add the Google app",
                                      target: {
                                        launch: {
                                          target: "connection" as const,
                                          id: "google-calendar",
                                        },
                                      },
                                    },
                                  ],
                                },
                              ]
                            : []),
                          ...(google.status === "disconnected" &&
                          google.startUrl
                            ? [
                                {
                                  type: "links" as const,
                                  items: [
                                    {
                                      label: "Connect Google Calendar",
                                      target: { external: google.startUrl },
                                    },
                                  ],
                                },
                              ]
                            : []),
                          ...(google.status === "connected"
                            ? [
                                ...(google.checkedAt
                                  ? [
                                      {
                                        type: "text" as const,
                                        text: `Brought in step ${moment.format(new Date(google.checkedAt))}.`,
                                      },
                                    ]
                                  : []),
                                {
                                  type: "action" as const,
                                  action: disconnectGoogle,
                                  input: {},
                                },
                              ]
                            : []),
                        ],
                      },
                    ]
                  : []),
                {
                  type: "card",
                  id: "addresses",
                  label: "Show these events elsewhere",
                  blocks: [
                    {
                      type: "text",
                      text: "Subscribe Google Calendar, Apple Calendar or Outlook to one of these addresses to see the brain's events there. Copy the link; whoever has it can read those events.",
                    },
                    {
                      type: "links",
                      items: data.links.map((link) => ({
                        label: link.label,
                        target: { external: link.url },
                      })),
                    },
                    { type: "action", action: resetLinks, input: {} },
                  ],
                },
              ]
            : [],
        },
      ],
    };
  },
});
