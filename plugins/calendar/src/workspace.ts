import {
  defineStudioWorkspace,
  workspaceActionOf,
  type OperatorRegionBlock,
  type OperatorViewBlock,
} from "@brains/sdk/services";
import { z } from "@brains/utils/zod";
import { agendaItemSchema, dayIn, type AgendaItem } from "./agenda";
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
import { calendarSummarySchema } from "./reading";
import {
  calendarRefresh,
  calendarSubscribe,
  calendarUnsubscribe,
} from "./subscriptions";

/** A month of a year: `2027-03`. */
const monthSchema: z.ZodString = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/);

const iso = (time: number): string => new Date(time).toISOString().slice(0, 10);

/** The month so many months away from one. */
function monthFrom(month: string, months: number): string {
  const [year = 0, number = 1] = month.split("-").map(Number);
  return iso(Date.UTC(year, number - 1 + months, 1)).slice(0, 7);
}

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
/** The page's parts: the month, the same days as a list, and its setup. */
const tabSchema: TabSchema = z.enum(["month", "list", "setup"]);

type CalendarQuerySchema = z.ZodObject<{
  month: z.ZodOptional<z.ZodString>;
  view: z.ZodOptional<TabSchema>;
  event: z.ZodOptional<z.ZodString>;
  google: z.ZodOptional<OutcomeSchema>;
}>;
export const calendarQuerySchema: CalendarQuerySchema = z.object({
  /** The month shown; this month when left out. */
  month: monthSchema.optional(),
  /** The part of the page shown; the month when left out. */
  view: tabSchema.optional(),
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
  more: z.ZodBoolean;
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
  more: z.boolean(),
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
  tone?: "warn";
  link: EventLink;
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

/**
 * The Calendar page: a month as a calendar, from the brain's own events and
 * the calendars it follows; behind it the same days as a list and, for those who run the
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
  opens: { entityType: EVENT_ENTITY_TYPE, queryKey: "event" },
  query: calendarQuerySchema,
  data: calendarDataSchema,
  actions: calendarWorkspaceActions,
  view: ({ data }) => {
    const days = byDay(data.events);
    const { google } = data;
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
    return {
      kicker: "Calendar",
      title,
      description: `Times are shown in ${data.timezone.replaceAll("_", " ")}.`,
      status: {
        label:
          data.events.length === 1
            ? "1 event"
            : `${data.events.length}${data.more ? "+" : ""} events`,
        tone: "neutral",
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
        {
          type: "tabs",
          id: "calendar",
          label: "Calendar",
          defaultTab: data.tab,
          queryKey: "view",
          tabs: [
            {
              id: "month",
              label: "Month",
              blocks: [
                beside("month", data, [
                  {
                    type: "links",
                    id: "months",
                    items: [
                      monthLink(monthFrom(data.month, -1), data.month),
                      ...(data.month === thisMonth
                        ? []
                        : [
                            {
                              label: "This month",
                              target: { query: { month: null } },
                            },
                          ]),
                      monthLink(monthFrom(data.month, 1), data.month),
                    ],
                  },
                  {
                    type: "month",
                    id: "month",
                    label: title,
                    month: data.month,
                    today: data.today,
                    ...(chosen ? { chosen } : {}),
                    items: data.events
                      .flatMap((event) => onItsDays(event, data))
                      .filter(({ day }) => day >= grid.from && day < grid.until)
                      .slice(0, 500),
                  },
                ]),
              ],
            },
            {
              id: "list",
              label: "List",
              count: data.events.length,
              blocks: [
                beside(
                  "list",
                  data,
                  days.length === 0
                    ? [
                        {
                          type: "notice",
                          tone: "neutral",
                          text: `Nothing is planned in ${title}.`,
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
                              id: event.occurrence,
                              title: event.title,
                              ...(event.notes
                                ? {
                                    description:
                                      event.notes.split("\n")[0] ?? "",
                                  }
                                : {}),
                              metadata: [
                                event.time ?? "All day",
                                lastDay(event),
                                event.location,
                                event.kind === "brain"
                                  ? undefined
                                  : event.calendar,
                                event.repeats ? "Repeats" : undefined,
                              ].flatMap((value) => (value ? [value] : [])),
                              ...(event.cancelled
                                ? {
                                    badges: [
                                      {
                                        label: "Cancelled",
                                        tone: "warn" as const,
                                      },
                                    ],
                                  }
                                : {}),
                              ...(event.event ||
                              event.url?.startsWith("https://")
                                ? { link: linkOf(event, data.month) }
                                : {}),
                            })),
                          },
                        ],
                      })),
                ),
              ],
            },
            ...(data.admin
              ? [{ id: "setup", label: "Setup", blocks: setup }]
              : []),
          ],
        },
      ],
    };
  },
});
