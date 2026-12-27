import {
  workspaceActionOf,
  type ActionDefinition,
  type OperatorRegionBlock,
  type OperatorViewBlock,
  type WorkspaceActionDefinition,
} from "@brains/sdk/services";
import type { OpenedEvent } from "./opened-event";
import { EVENT_ENTITY_TYPE } from "./entity/schema";
import { eventEntity } from "./entity/event-entity";
import { calendarDetails, calendarEdit } from "./event-changes";
import { recurrenceWords } from "./recurrence-words";

/** An action as the page offers it. */
export type OnPage<TAction> =
  TAction extends ActionDefinition<infer TName, infer TInput, infer TOutput>
    ? WorkspaceActionDefinition<TName, TInput, TOutput>
    : never;

export const detailsAction: OnPage<typeof calendarDetails> = workspaceActionOf(
  calendarDetails,
  { label: "Cancel event" },
);

type PaneAction = typeof calendarEdit | typeof detailsAction;
type PaneBlock = OperatorRegionBlock<PaneAction>;
type OpenPane = NonNullable<
  Extract<OperatorViewBlock<PaneAction>, { type: "detail" }>["open"]
>;

export const REPEATS: { value: string; label: string }[] = [
  { value: "FREQ=DAILY", label: "Every day" },
  { value: "FREQ=WEEKLY", label: "Every week" },
  { value: "FREQ=MONTHLY", label: "Every month" },
  { value: "FREQ=YEARLY", label: "Every year" },
];

const LABEL_LENGTH = 160;
const wholeDay = new Intl.DateTimeFormat("en-GB", {
  weekday: "long",
  day: "numeric",
  month: "long",
  year: "numeric",
  timeZone: "UTC",
});

function dayName(day: string): string {
  return wholeDay.format(new Date(`${day}T00:00:00Z`)).replace(",", "");
}

/** When it is, as its own page says it: the day whole, then its times. */
function whenOf(
  event: Pick<OpenedEvent, "date" | "startTime" | "endTime" | "endDate">,
): string {
  const { date, startTime, endTime, endDate } = event;
  const start = dayName(date);
  if (!startTime) {
    return endDate
      ? `${start} – ${dayName(endDate)}, all day`
      : `${start}, all day`;
  }
  if (endDate)
    return `${start}, ${startTime} – ${dayName(endDate)}, ${endTime ?? ""}`;
  return `${start}, ${endTime ? `${startTime}–${endTime}` : startTime}`;
}

/** The event's own words and fields: edited where they stand, by who runs the calendar. */
function words(
  event: OpenedEvent,
  options: { prefix: string; admin: boolean; timezone: string },
): PaneBlock[] {
  const {
    wordsRevision: _words,
    cancelled: _cancelled,
    excludedDates: _excluded,
    onCalendar: _onCalendar,
    id,
    ...fields
  } = event;
  const input = { event: id, ...fields };
  if (options.admin && calendarEdit.input.safeParse(input).success) {
    const { recurrence } = event;
    return [
      {
        type: "action",
        id: `${options.prefix}-words`,
        action: calendarEdit,
        label: "Edit event",
        input,
        form: {
          presentation: "in-place",
          submitLabel: "Save",
          fields: {
            title: { label: "Title", control: "text" },
            date: { label: "Day", control: "date" },
            startTime: {
              label: "Starts",
              control: "text",
              hint: "A clock time, such as 09:30. Leave empty for an event that lasts all day.",
            },
            endTime: { label: "Ends", control: "text" },
            endDate: {
              label: "Last day",
              control: "date",
              hint: "Only for an event that runs past its first day.",
            },
            timezone: {
              label: "Time zone",
              control: "text",
              hint: `Left empty, ${options.timezone.replaceAll("_", " ")}.`,
            },
            location: { label: "Where", control: "text" },
            url: { label: "Link", control: "url" },
            recurrence: {
              label: "Repeats",
              control: "select",
              options: [
                ...REPEATS,
                // A rule made elsewhere stays as it is until another is chosen.
                ...(recurrence &&
                !REPEATS.some(({ value }) => value === recurrence)
                  ? [
                      {
                        value: recurrence,
                        label: recurrenceWords(recurrence).slice(
                          0,
                          LABEL_LENGTH,
                        ),
                      },
                    ]
                  : []),
              ],
            },
            dateLabel: {
              label: "Date as the site words it",
              control: "text",
              hint: "For a date not fixed yet, such as Early February 2027.",
            },
            notes: { label: "Notes", control: "textarea" },
          },
        },
      },
    ];
  }
  return event.notes
    ? [{ type: "text", id: `${options.prefix}-notes`, text: event.notes }]
    : [];
}

function facts(event: OpenedEvent, timezone: string): PaneBlock {
  const elsewhere = event.timezone && event.timezone !== timezone;
  return {
    type: "key-values",
    items: [
      { label: "When", value: whenOf(event) },
      ...(elsewhere
        ? [
            {
              label: "Time zone",
              value: event.timezone?.replaceAll("_", " ") ?? "",
            },
          ]
        : []),
      ...(event.onCalendar
        ? [
            {
              label: `On this calendar (${timezone.replaceAll("_", " ")})`,
              value: whenOf(event.onCalendar),
            },
          ]
        : []),
      ...(event.recurrence
        ? [{ label: "Repeats", value: recurrenceWords(event.recurrence) }]
        : []),
      ...(event.excludedDates
        ? [
            {
              label: "Skips",
              value: event.excludedDates.map(dayName).join(", "),
            },
          ]
        : []),
      ...(event.location ? [{ label: "Where", value: event.location }] : []),
      ...(event.dateLabel
        ? [{ label: "Date on the site", value: event.dateLabel }]
        : []),
    ],
  };
}

/** What is open beside the calendar: an event the brain keeps, or word that it is not here. */
export function eventPane(
  asked: string,
  event: OpenedEvent | undefined,
  options: {
    /** Starts each block's id: two tabs show the same event. */
    prefix: string;
    admin: boolean;
    timezone: string;
  },
): OpenPane {
  if (!event) {
    return {
      forId: asked,
      title: "Not here",
      blocks: [
        {
          type: "text",
          id: `${options.prefix}-gone`,
          text: "This event is not here, or it is not yours to read.",
        },
      ],
    };
  }
  return {
    forId: event.id,
    title: event.title,
    // The event is a record of its own: Studio offers Share on it.
    record: { entityType: EVENT_ENTITY_TYPE, id: event.id },
    blocks: [
      ...(event.cancelled
        ? [
            {
              type: "notice" as const,
              id: `${options.prefix}-cancelled`,
              tone: "warn" as const,
              text: "This event is cancelled.",
            },
          ]
        : []),
      facts(event, options.timezone),
      ...words(event, options),
      ...(options.admin
        ? [
            {
              type: "actions" as const,
              id: `${options.prefix}-moves`,
              items: [
                {
                  action: detailsAction,
                  label: event.cancelled ? "Put back on" : "Cancel event",
                  input: { event: event.id, cancelled: !event.cancelled },
                },
              ],
            },
          ]
        : []),
      {
        type: "links",
        id: `${options.prefix}-links`,
        items: [
          ...(event.url?.startsWith("https://")
            ? [{ label: "Web page", target: { external: event.url } }]
            : []),
          {
            label: "Open in editor",
            target: { entity: eventEntity, id: event.id },
          },
        ],
      },
    ],
  };
}
