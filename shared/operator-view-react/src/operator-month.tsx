/** @jsxImportSource react */
import * as stylex from "@stylexjs/stylex";
import { toneText } from "@brains/app-ui-react";
import type {
  RuntimeOperatorLaunchIntent,
  RuntimeStudioOperatorPanelBlock,
} from "@brains/sdk/internal/service-runtime";
import { useState, type MouseEvent, type ReactElement } from "react";
import { monthStyles as s } from "./operator-month.styles";
import { highlightRow } from "./operator-timeline";
import { OperatorLink } from "./operator-view-links";

type MonthBlockData = Extract<
  RuntimeStudioOperatorPanelBlock,
  { type: "month" }
>;
type MonthItem = MonthBlockData["items"][number];

const DAY_MS = 86_400_000;
const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"] as const;
/** How many events a day shows before it counts the rest. */
const SHOWN = 3;

const dayName = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "long",
  timeZone: "UTC",
});

const iso = (time: number): string => new Date(time).toISOString().slice(0, 10);

/** The days the grid shows: the month's weeks, whole, from Monday. */
function daysOf(month: string): readonly string[] {
  const [year = 0, number = 1] = month.split("-").map(Number);
  const first = Date.UTC(year, number - 1, 1);
  const last = Date.UTC(year, number, 0);
  // getUTCDay counts from Sunday; a week here starts on Monday.
  const start = first - ((new Date(first).getUTCDay() + 6) % 7) * DAY_MS;
  const end = last + ((7 - new Date(last).getUTCDay()) % 7) * DAY_MS;
  return Array.from({ length: (end - start) / DAY_MS + 1 }, (_, index) =>
    iso(start + index * DAY_MS),
  );
}

const weekdayName = new Intl.DateTimeFormat("en-GB", {
  weekday: "long",
  day: "numeric",
  month: "long",
  timeZone: "UTC",
});
const at = (day: string): Date => new Date(`${day}T00:00:00Z`);

/** What a day holds, as the name of the control that chooses it. */
function holds(count: number): string {
  if (count === 0) return "nothing planned";
  return count === 1 ? "1 event" : `${count} events`;
}

interface Opening {
  onOpenEntity: (entityType: string, id: string) => void;
  onLaunch: (launch: RuntimeOperatorLaunchIntent) => void;
}

/**
 * One event: a link when it opens something, a control when it points at a
 * row, words otherwise. In a day's cell it is one short line; in the chosen
 * day's list it shows whole.
 */
function EventChip(
  props: Opening & {
    item: MonthItem;
    /** The day's name, which starts what the event is called. */
    day: string;
    whole?: boolean;
    active: boolean;
    onChoose: (item: MonthItem, event: MouseEvent<HTMLElement>) => void;
  },
): ReactElement {
  const { item, whole = false } = props;
  const label = `${props.day}, ${item.time ? `${item.time} ` : ""}${item.title}`;
  const time = item.time && (
    <span {...stylex.props(s.time, whole && s.wholeTime)}>{item.time}</span>
  );
  const mark = <span aria-hidden="true" {...stylex.props(s.mark)} />;
  if (item.link) {
    return (
      <div
        data-tone={item.tone ?? "neutral"}
        title={label}
        {...stylex.props(
          s.event,
          whole && s.wholeEvent,
          s.linked,
          toneText(item.tone),
        )}
      >
        {mark}
        {time}
        <span
          aria-hidden="true"
          {...stylex.props(s.title, whole && s.wholeTitle)}
        >
          {item.title}
        </span>
        {/* The link covers the chip; its name is read, the words above are seen. */}
        <OperatorLink
          target={item.link}
          emphasis="title"
          stretch
          onOpenEntity={props.onOpenEntity}
          onLaunch={props.onLaunch}
        >
          <span {...stylex.props(s.named)}>{label}</span>
        </OperatorLink>
      </div>
    );
  }
  const words = (
    <>
      {mark}
      {time}
      <span {...stylex.props(s.title, whole && s.wholeTitle)}>
        {item.title}
      </span>
    </>
  );
  return item.target ? (
    <button
      type="button"
      data-tone={item.tone ?? "neutral"}
      aria-label={label}
      title={label}
      aria-pressed={props.active}
      onClick={(event) => props.onChoose(item, event)}
      {...stylex.props(
        s.event,
        whole && s.wholeEvent,
        s.chosen,
        toneText(item.tone),
        props.active && s.activeEvent,
      )}
    >
      {words}
    </button>
  ) : (
    <div
      data-tone={item.tone ?? "neutral"}
      title={label}
      {...stylex.props(s.event, whole && s.wholeEvent, toneText(item.tone))}
    >
      {words}
    </div>
  );
}

/**
 * A month as a calendar. On a wide screen each day shows its events. A
 * narrow screen has no room for their words: a day shows a dot for each, and
 * choosing a day lists its events whole under the grid.
 */
export function MonthBlock(
  props: Opening & { block: MonthBlockData },
): ReactElement {
  const { block } = props;
  const [active, setActive] = useState<string | null>(null);
  const [picked, setPicked] = useState<string | null>(null);
  const days = daysOf(block.month);
  const shown = new Set(days);
  const byDay = block.items
    .filter((item) => shown.has(item.day))
    .reduce(
      (found, item) =>
        found.set(item.day, [...(found.get(item.day) ?? []), item]),
      new Map<string, MonthItem[]>(),
    );
  const choose = (item: MonthItem, event: MouseEvent<HTMLElement>): void => {
    setActive(item.id);
    if (item.target) highlightRow(event.currentTarget, item.target);
  };
  // Until a day is picked: the one the view chose, today when the grid shows
  // it, else the month's first day with something planned, else its first day.
  const chosenDay =
    picked ??
    (block.chosen !== undefined && shown.has(block.chosen)
      ? block.chosen
      : undefined) ??
    (block.today !== undefined && shown.has(block.today)
      ? block.today
      : (days.find((day) => day.startsWith(block.month) && byDay.has(day)) ??
        `${block.month}-01`));
  const chosenEvents = byDay.get(chosenDay) ?? [];
  const chosenName = dayName.format(at(chosenDay));

  return (
    <section aria-label={block.label} {...stylex.props(s.root)}>
      <div {...stylex.props(s.grid)}>
        {WEEKDAYS.map((weekday) => (
          <div
            key={weekday}
            data-month-weekday=""
            aria-hidden="true"
            {...stylex.props(s.weekday)}
          >
            {weekday}
          </div>
        ))}
        {days.map((day) => {
          const events = byDay.get(day) ?? [];
          const outside = !day.startsWith(block.month);
          const today = day === block.today;
          const name = dayName.format(at(day));
          return (
            <div
              key={day}
              data-month-day={day}
              {...(outside ? { "data-outside": "" } : {})}
              {...stylex.props(
                s.day,
                outside && s.outsideDay,
                day === chosenDay && s.pickedDay,
              )}
            >
              <time
                dateTime={day}
                aria-label={name}
                {...(today ? { "aria-current": "date" as const } : {})}
                {...stylex.props(s.number, today && s.todayNumber)}
              >
                {Number(day.slice(8))}
              </time>
              {events.length > 0 && (
                <>
                  <ul {...stylex.props(s.events)}>
                    {events.slice(0, SHOWN).map((item) => (
                      <li key={item.id} data-month-event={item.id}>
                        <EventChip
                          item={item}
                          day={name}
                          active={active === item.id}
                          onChoose={choose}
                          onOpenEntity={props.onOpenEntity}
                          onLaunch={props.onLaunch}
                        />
                      </li>
                    ))}
                    {events.length > SHOWN && (
                      <li {...stylex.props(s.more)}>
                        +{events.length - SHOWN} more
                      </li>
                    )}
                  </ul>
                  <span aria-hidden="true" {...stylex.props(s.dots)}>
                    {events.slice(0, SHOWN).map((item) => (
                      <span
                        key={item.id}
                        data-month-dot=""
                        {...stylex.props(s.dot, toneText(item.tone))}
                      />
                    ))}
                  </span>
                </>
              )}
              {/* Only a narrow screen shows this: it covers the day. */}
              <button
                type="button"
                data-month-pick=""
                aria-label={`${name}, ${holds(events.length)}`}
                aria-pressed={day === chosenDay}
                onClick={() => setPicked(day)}
                {...stylex.props(s.pick)}
              />
            </div>
          );
        })}
      </div>
      <div data-month-agenda="" {...stylex.props(s.agenda)}>
        <h3 {...stylex.props(s.agendaDay)}>
          {weekdayName.format(at(chosenDay)).replace(",", "")}
        </h3>
        {chosenEvents.length > 0 ? (
          <ul {...stylex.props(s.agendaEvents)}>
            {chosenEvents.map((item) => (
              <li key={item.id} data-month-event={item.id}>
                <EventChip
                  item={item}
                  day={chosenName}
                  whole
                  active={active === item.id}
                  onChoose={choose}
                  onOpenEntity={props.onOpenEntity}
                  onLaunch={props.onLaunch}
                />
              </li>
            ))}
          </ul>
        ) : (
          <p {...stylex.props(s.agendaEmpty)}>Nothing planned.</p>
        )}
      </div>
    </section>
  );
}
