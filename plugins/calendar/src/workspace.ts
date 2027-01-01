import {
  defineEntityCatalog,
  defineStudioWorkspace,
  workspaceActionOf,
  workspaceAskOf,
  type OperatorRegionBlock,
  type OperatorViewBlock,
} from "@brains/sdk/services";
import { z } from "@brains/utils/zod";
import {
  agendaItemSchema,
  dayIn,
  type AgendaItem,
  type SkippedEvent,
} from "./agenda";
import { datedEntrySchema, type DatedEntry } from "./dates";
import { EVENT_ENTITY_TYPE } from "./entity/schema";
import { calendarEdit } from "./event-changes";
import { detailsAction, eventPane, REPEATS, type OnPage } from "./event-pane";
import { calendarResetLinks, linksOutput } from "./feed";
import { DAY_MS } from "./model";
import {
  calendarGoogleDisconnect,
  googleStatusSchema,
} from "./google/connection";
import { openedEventSchema } from "./opened-event";
import { calendarAdd } from "./planning";
import {
  calendarList,
  calendarSummarySchema,
  monthFrom,
  monthSchema,
  showSchema,
  skippedSchema,
} from "./reading";
import {
  calendarRefresh,
  calendarSubscribe,
  calendarUnsubscribe,
} from "./subscriptions";

const iso = (time: number): string => new Date(time).toISOString().slice(0, 10);

/**
 * The days a month's page shows: its weeks, whole, from Monday. `until` is
 * the day after the last one.
 */
export function gridOf(month: string): { from: string; until: string } {
  const first = Date.parse(`${month}-01T00:00:00Z`);
  const next = Date.parse(`${monthFrom(month, 1)}-01T00:00:00Z`);
  // getUTCDay counts from Sunday; a week here starts on Monday.
  const before = (new Date(first).getUTCDay() + 6) % 7;
  const after = (8 - new Date(next).getUTCDay()) % 7;
  return {
    from: iso(first - before * DAY_MS),
    until: iso(next + after * DAY_MS),
  };
}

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

type TabSchema = z.ZodEnum<{ month: "month"; list: "list"; setup: "setup" }>;
/** The ways to see the page: the month, the same days as a list, and its setup. */
const tabSchema: TabSchema = z.enum(["month", "list", "setup"]);

type CalendarQuerySchema = z.ZodObject<{
  projectScope: z.ZodOptional<z.ZodString>;
  month: z.ZodOptional<z.ZodString>;
  view: z.ZodOptional<TabSchema>;
  show: z.ZodOptional<typeof showSchema>;
  event: z.ZodOptional<z.ZodString>;
  google: z.ZodOptional<OutcomeSchema>;
}>;
export const calendarQuerySchema: CalendarQuerySchema = z.object({
  projectScope: z.string().min(1).max(1024).optional(),
  /** The month shown; this month when left out. */
  month: monthSchema.optional(),
  /** How the page is seen; as a month when left out. */
  view: tabSchema.optional(),
  /** Events alone or deadlines alone; both when left out. */
  show: showSchema.optional(),
  /** The event open beside it, one the brain keeps. */
  event: z.string().min(1).max(300).optional(),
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
  month: z.ZodString;
  tab: TabSchema;
  admin: z.ZodBoolean;
  events: z.ZodArray<typeof agendaItemSchema>;
  dates: z.ZodArray<typeof datedEntrySchema>;
  show: z.ZodOptional<typeof showSchema>;
  more: z.ZodBoolean;
  skipped: z.ZodOptional<typeof skippedSchema>;
  calendars: z.ZodArray<typeof calendarSummarySchema>;
  links: typeof linksOutput.shape.links;
  google: z.ZodOptional<typeof googleStatusSchema>;
  outcome: z.ZodOptional<OutcomeSchema>;
  asked: z.ZodOptional<z.ZodString>;
  open: z.ZodOptional<typeof openedEventSchema>;
}>;
/** What the Calendar page is drawn from. */
export const calendarDataSchema: CalendarDataSchema = z.object({
  timezone: z.string(),
  today: z.string(),
  month: monthSchema,
  tab: tabSchema,
  /** Whether the reader runs the calendar: its calendars and addresses show. */
  admin: z.boolean(),
  events: z.array(agendaItemSchema),
  /** The days other entries wait for, such as when a card is due. */
  dates: z.array(datedEntrySchema),
  show: showSchema.optional(),
  more: z.boolean(),
  /** The events whose times could not be worked out. */
  skipped: skippedSchema.optional(),
  calendars: z.array(calendarSummarySchema),
  links: linksOutput.shape.links,
  /** The Google Calendar connection, for those who run the calendar. */
  google: googleStatusSchema.optional(),
  outcome: outcomeSchema.optional(),
  /** The event asked for, and what it holds when it is here for the reader. */
  asked: z.string().optional(),
  open: openedEventSchema.optional(),
});
export type CalendarData = z.output<CalendarDataSchema>;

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
  typeof calendarEdit,
  typeof detailsAction,
] = [
  addEvent,
  subscribe,
  unsubscribe,
  refresh,
  resetLinks,
  disconnectGoogle,
  calendarEdit,
  detailsAction,
];

type CalendarBlock = OperatorRegionBlock<
  (typeof calendarWorkspaceActions)[number]
>;
type CalendarDetail = Extract<
  OperatorViewBlock<(typeof calendarWorkspaceActions)[number]>,
  { type: "detail" }
>;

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

/** What a day holds: what waits for it, and what happens on it. */
interface Day {
  readonly day: string;
  readonly dates: readonly DatedEntry[];
  readonly events: readonly AgendaItem[];
}

/** Each day that holds anything, in order. */
function daysOf({
  events,
  dates,
}: Pick<CalendarData, "events" | "dates">): Day[] {
  const on = <T extends { day: string }>(
    items: readonly T[],
  ): ReadonlyMap<string, T[]> =>
    items.reduce(
      (days, item) => days.set(item.day, [...(days.get(item.day) ?? []), item]),
      new Map<string, T[]>(),
    );
  const [planned, waited] = [on(events), on(dates)];
  return [...new Set([...planned.keys(), ...waited.keys()])]
    .sort()
    .map((day) => ({
      day,
      dates: waited.get(day) ?? [],
      events: planned.get(day) ?? [],
    }));
}

/** So many of a thing, in words. */
function countOf(count: number, one: string, more = false): string {
  return count === 1 && !more
    ? `1 ${one}`
    : `${count}${more ? "+" : ""} ${one}s`;
}

/** What the days shown hold in all; deadlines only when there are any. */
function holds({ events, dates, show, more }: CalendarData): string {
  const due = countOf(dates.length, "deadline", more && show !== "events");
  if (show === "deadlines") return due;
  const planned = countOf(events.length, "event", more);
  return dates.length === 0 ? planned : `${planned}, ${due}`;
}

/** The entries whose dates it shows, of whichever type declares them. */
const datedEntries = defineEntityCatalog({
  id: "dated-entries",
  label: "Entries with a date",
});

/** What choosing a date opens: its entry, on the page that has it. */
function entryLink({ entityType, id }: DatedEntry): {
  catalog: typeof datedEntries;
  entityType: string;
  id: string;
} {
  return { catalog: datedEntries, entityType, id };
}

const dateId = ({ entityType, id, field }: DatedEntry): string =>
  `${entityType}:${id}:${field}`;

/** An all-day event that runs past its first day says until when. */
function lastDay(event: AgendaItem): string | undefined {
  const last = new Date(Date.parse(event.end) - DAY_MS)
    .toISOString()
    .slice(0, 10);
  return event.allDay && last > event.start.slice(0, 10)
    ? `Until ${dayName.format(new Date(`${last}T00:00:00Z`))}`
    : undefined;
}

const monthName = new Intl.DateTimeFormat("en-GB", {
  month: "long",
  timeZone: "UTC",
});

/** A month by name, with its year when asked. */
function monthLabel(month: string, year: boolean): string {
  const name = monthName.format(new Date(`${month}-01T00:00:00Z`));
  return year ? `${name} ${month.slice(0, 4)}` : name;
}

/** The way to another month, named with its year when that differs. */
function monthLink(
  to: string,
  shown: string,
): { label: string; target: { query: { month: string } } } {
  return {
    label: monthLabel(to, to.slice(0, 4) !== shown.slice(0, 4)),
    target: { query: { month: to } },
  };
}

/** What choosing an event opens. */
type EventLink =
  | { query: { event: string; month: string } }
  | { external: string }
  | { query: { view: "list" } };

/**
 * The brain's own event opens beside the month shown and a followed one its
 * page; one with neither opens the list, which has its details.
 */
function linkOf(event: AgendaItem, month: string): EventLink {
  if (event.event) return { query: { event: event.event, month } };
  if (event.url?.startsWith("https://")) return { external: event.url };
  return { query: { view: "list" } };
}

interface GridItem {
  id: string;
  day: string;
  title: string;
  time?: string;
  label?: string;
  tone?: "warn";
  link: EventLink | ReturnType<typeof entryLink>;
}

/** A date on its day, said for what it is in place of a time. */
function onItsDay(entry: DatedEntry): GridItem {
  return {
    id: dateId(entry),
    day: entry.day,
    title: entry.title,
    label: entry.label,
    ...(entry.overdue ? { tone: "warn" as const } : {}),
    link: entryLink(entry),
  };
}

/** An event on each day it covers: its time on the day it starts. */
function onItsDays(
  event: AgendaItem,
  { timezone, month }: Pick<CalendarData, "timezone" | "month">,
): GridItem[] {
  // The last instant it covers: its end is where it is over.
  const last = new Date(Date.parse(event.end) - 1);
  const until = event.allDay ? iso(last.getTime()) : dayIn(last, timezone);
  const days = Math.max(
    0,
    Math.round((Date.parse(until) - Date.parse(event.day)) / DAY_MS),
  );
  const time = event.time?.split("–")[0];
  return Array.from({ length: days + 1 }, (_, index) => {
    const day = iso(Date.parse(event.day) + index * DAY_MS);
    return {
      id: `${event.occurrence}@${day}`,
      day,
      title: event.title,
      ...(index === 0 && time ? { time } : {}),
      ...(event.cancelled ? { tone: "warn" as const } : {}),
      link: linkOf(event, month),
    };
  });
}

const KIND_LABELS = {
  brain: "Kept in this brain",
  subscribed: "Followed",
  google: "Google Calendar",
} as const;

const moment = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "long",
  hour: "2-digit",
  minute: "2-digit",
  timeZone: "UTC",
  timeZoneName: "short",
});

/** The days as the page shows them, with the event asked for open beside them. */
function beside(
  tab: "month" | "list",
  data: CalendarData,
  primary: readonly CalendarBlock[],
): CalendarDetail {
  const { asked, open, admin, timezone } = data;
  return {
    type: "detail",
    id: `${tab}-detail`,
    queryKey: "event",
    empty: "Choose an event to read it.",
    master: { type: "columns", id: `${tab}-days`, primary, aside: [] },
    ...(asked === undefined
      ? {}
      : {
          open: eventPane(asked, open, {
            prefix: `${tab}-event`,
            admin,
            timezone,
          }),
        }),
  };
}

/** An event as a row of the day it starts on. */
function eventRow(
  event: AgendaItem,
  month: string,
): {
  id: string;
  title: string;
  description?: string;
  metadata: string[];
  badges?: { label: string; tone: "warn" }[];
  link?: EventLink;
} {
  return {
    id: event.occurrence,
    title: event.title,
    ...(event.notes ? { description: event.notes.split("\n")[0] ?? "" } : {}),
    metadata: [
      event.time ?? "All day",
      lastDay(event),
      event.location,
      event.kind === "brain" ? undefined : event.calendar,
      event.repeats ? "Repeats" : undefined,
    ].flatMap((value) => (value ? [value] : [])),
    ...(event.cancelled
      ? { badges: [{ label: "Cancelled", tone: "warn" as const }] }
      : {}),
    ...(event.event || event.url?.startsWith("https://")
      ? { link: linkOf(event, month) }
      : {}),
  };
}

/** A date as a row of its day: the entry, and what it waits for. */
function dateRow(entry: DatedEntry): {
  id: string;
  title: string;
  badges: { label: string; tone: "warn" | "neutral" }[];
  link: ReturnType<typeof entryLink>;
} {
  return {
    id: dateId(entry),
    title: entry.title,
    badges: [
      entry.overdue
        ? { label: "Overdue", tone: "warn" }
        : { label: entry.label, tone: "neutral" },
    ],
    link: entryLink(entry),
  };
}

/** One event whose times could not be worked out, and where that leaves it. */
function skippedLine({ kind, title, calendar, problem }: SkippedEvent): string {
  return kind === "brain"
    ? `“${title}” is shown on its first day only. ${problem}`
    : `“${title}” from ${calendar} is not shown. ${problem}`;
}

/** What the page says when it does not hold all there is. */
function skippedNotice({
  total,
  events,
}: z.output<typeof skippedSchema>): CalendarBlock {
  const lines = events.map(skippedLine);
  const unnamed = total - events.length;
  return {
    type: "notice",
    tone: "warn",
    ...(total === 1
      ? { text: lines.join("") }
      : {
          text: `The times of ${total} events could not be worked out.`,
          details: [...lines, ...(unnamed > 0 ? [`And ${unnamed} more.`] : [])],
        }),
  };
}

/**
 * The Calendar page: everything that has a day. The brain's own events, those
 * of the calendars it follows, and the dates its other entries wait for, as a
 * month or as a list. For those who run it, also the calendars it follows and
 * the addresses that show its events elsewhere.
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
    "What is planned and what is due: events, deadlines and the calendars the brain follows.",
  keywords: ["Events", "Agenda", "Schedule", "Deadlines", "Due", "iCal"],
  priority: 18,
  permission: "trusted",
  section: "work",
  // The agent reads calendar_list and acts through calendar_act.
  agent: false,
  opens: {
    entityType: EVENT_ENTITY_TYPE,
    queryKey: "event",
    projectCalendar: true,
  },
  entityCatalog: datedEntries,
  ask: workspaceAskOf(
    calendarList,
    (query) => {
      const { month = "this", show, view } = query.get(calendarQuerySchema);
      return {
        month,
        ...(show ? { show } : {}),
        ...(view === "list" && { view }),
      };
    },
    { presents: true },
  ),
  query: calendarQuerySchema,
  data: calendarDataSchema,
  actions: calendarWorkspaceActions,
  view: ({ data }) => {
    const days = daysOf(data);
    const { google, tab } = data;
    const title = monthLabel(data.month, true);
    const grid = gridOf(data.month);
    const thisMonth = data.today.slice(0, 7);
    // Where the open event is in the days shown.
    const chosen = data.events.find(
      ({ event }) => event !== undefined && event === data.asked,
    )?.day;
    // What those who run the calendar set up: shown to them alone.
    const setup: readonly CalendarBlock[] = !data.admin
      ? []
      : [
          {
            type: "card" as const,
            id: "calendars",
            label: "Calendars",
            blocks: [
              {
                type: "list" as const,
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
                type: "actions" as const,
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
                    ...(google.status === "disconnected" && google.startUrl
                      ? [
                          {
                            type: "links" as const,
                            items: [
                              {
                                label: "Connect Google Calendar",
                                target: {
                                  external: google.startUrl,
                                },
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
            type: "card" as const,
            id: "addresses",
            label: "Show these events elsewhere",
            blocks: [
              {
                type: "text" as const,
                text: "Subscribe Google Calendar, Apple Calendar or Outlook to one of these addresses to see the brain's events there. Copy the link; whoever has it can read those events.",
              },
              {
                type: "links" as const,
                items: data.links.map((link) => ({
                  label: link.label,
                  target: { external: link.url },
                })),
              },
              { type: "action", action: resetLinks, input: {} },
            ],
          },
        ];
    const months: CalendarBlock = {
      type: "links",
      id: "months",
      items: [
        monthLink(monthFrom(data.month, -1), data.month),
        ...(data.month === thisMonth
          ? []
          : [{ label: "This month", target: { query: { month: null } } }]),
        monthLink(monthFrom(data.month, 1), data.month),
      ],
    };
    const month: readonly CalendarBlock[] = [
      months,
      {
        type: "month",
        id: "month",
        label: title,
        month: data.month,
        today: data.today,
        ...(chosen ? { chosen } : {}),
        // What waits for a day comes before what happens on it.
        items: [
          ...data.dates.map(onItsDay),
          ...data.events.flatMap((event) => onItsDays(event, data)),
        ].filter(({ day }) => day >= grid.from && day < grid.until),
      },
    ];
    const listed: readonly CalendarBlock[] =
      days.length === 0
        ? [
            {
              type: "notice",
              tone: "neutral",
              text: `${data.show === "deadlines" ? "Nothing is due" : "Nothing is planned"} in ${title}.`,
            },
          ]
        : days.map(({ day, dates, events }) => ({
            type: "card",
            id: `day-${day}`,
            label: dayLabel(day, data.today),
            blocks: [
              {
                type: "list",
                id: `events-${day}`,
                empty: "Nothing planned.",
                items: [
                  ...dates.map(dateRow),
                  ...events.map((event) => eventRow(event, data.month)),
                ],
              },
            ],
          }));
    return {
      kicker: "Calendar",
      title,
      description: `Times are shown in ${data.timezone.replaceAll("_", " ")}.`,
      status: { label: holds(data), tone: "neutral" },
      viewQuery: {
        key: "view",
        label: "View",
        allLabel: "Month",
        allFirst: true,
        ...(tab === "month" ? {} : { value: tab }),
        options: [
          { value: "list", label: "List" },
          ...(data.admin ? [{ value: "setup", label: "Setup" }] : []),
        ],
      },
      // The setup holds neither.
      ...(tab === "setup"
        ? {}
        : {
            headQuery: {
              key: "show",
              label: "Show",
              allLabel: "Everything",
              allFirst: true,
              ...(data.show ? { value: data.show } : {}),
              options: [
                { value: "events", label: "Events" },
                { value: "deadlines", label: "Deadlines" },
              ],
            },
          }),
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
                  visibility: {
                    label: "Who sees it",
                    control: "select" as const,
                    hint: "Left empty, only Admins. A public event is on the site.",
                    options: [
                      { value: "restricted", label: "Only Admins" },
                      { value: "shared", label: "The whole team" },
                      { value: "public", label: "Anyone" },
                    ],
                  },
                  dateLabel: {
                    label: "Date as the site words it",
                    control: "text" as const,
                    hint: "For a date not fixed yet, such as Early February 2027.",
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
        ...(data.skipped ? [skippedNotice(data.skipped)] : []),
        ...(tab === "setup"
          ? setup
          : [beside(tab, data, tab === "month" ? month : [months, ...listed])]),
      ],
    };
  },
});
