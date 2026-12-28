/** @jsxImportSource react */
import * as stylex from "@stylexjs/stylex";
import { toneText } from "@brains/app-ui-react";
import type {
  RuntimeOperatorLaunchIntent,
  RuntimeStudioOperatorPanelBlock,
} from "@brains/sdk/internal/service-runtime";
import {
  useContext,
  useLayoutEffect,
  useRef,
  useState,
  type MouseEvent,
  type ReactElement,
} from "react";
import { OperatorRendererHostContext } from "./operator-view-host";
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

/** So many of a thing, in words; nothing when there are none. */
function countOf(count: number, one: string): string[] {
  if (count === 0) return [];
  return [count === 1 ? `1 ${one}` : `${count} ${one}s`];
}

/** What a day holds, as the name of the control that chooses it. */
function holds(items: readonly MonthItem[]): string {
  const dates = items.filter(({ label }) => label !== undefined).length;
  return (
    [...countOf(items.length - dates, "event"), ...countOf(dates, "date")].join(
      " and ",
    ) || "nothing planned"
  );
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
  const label = `${props.day}, ${item.time ? `${item.time} ` : ""}${item.label ? `${item.label}: ` : ""}${item.title}`;
  // A date says what it is where an event says when it starts.
  const lead = item.time ?? item.label;
  const mark = (
    <span
      aria-hidden="true"
      {...(item.label ? { "data-month-date": "" } : {})}
      {...stylex.props(s.mark, !whole && s.dayMark, !!item.label && s.dateMark)}
    />
  );
  const words = (
    <>
      {lead && (
        <>
          <span {...stylex.props(s.time, whole && s.wholeTime)}>
            {lead}
          </span>{" "}
        </>
      )}
      {item.title}
    </>
  );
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
        <span
          aria-hidden="true"
          {...stylex.props(s.title, whole && s.wholeTitle)}
        >
          {words}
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
  const line = (
    <>
      {mark}
      <span {...stylex.props(s.title, whole && s.wholeTitle)}>{words}</span>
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
      {line}
    </button>
  ) : (
    <div
      data-tone={item.tone ?? "neutral"}
      title={label}
      {...stylex.props(s.event, whole && s.wholeEvent, toneText(item.tone))}
    >
      {line}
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
  const place = useContext(OperatorRendererHostContext).components.monthPlace?.(
    block.month,
  );
  const root = useRef<HTMLElement>(null);
  const [initial] = useState(() => place?.saved);
  const [picked, setPicked] = useState(initial?.day);
  /** The full day shown whole in the grid, when one was asked for. */
  const [unfolded, setUnfolded] = useState<string | null>(() => {
    if (!initial?.event) return null;
    const events = block.items.filter((item) => item.day === initial.day);
    return events.slice(SHOWN).some((item) => item.id === initial.event)
      ? initial.day
      : null;
  });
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
    (picked && shown.has(picked) ? picked : undefined) ??
    (block.chosen !== undefined && shown.has(block.chosen)
      ? block.chosen
      : undefined) ??
    (block.today !== undefined && shown.has(block.today)
      ? block.today
      : (days.find((day) => day.startsWith(block.month) && byDay.has(day)) ??
        `${block.month}-01`));
  const chosenEvents = byDay.get(chosenDay) ?? [];
  const chosenName = dayName.format(at(chosenDay));

  useLayoutEffect(() => {
    if (
      !initial?.event ||
      !root.current ||
      document.activeElement !== document.body
    )
      return;
    // Only the visible copy (grid or agenda), and only the same event.
    for (const row of root.current.querySelectorAll<HTMLElement>(
      "[data-month-event]",
    )) {
      if (
        row.dataset["monthEvent"] !== initial.event ||
        !row.getClientRects().length
      )
        continue;
      const day =
        row.closest<HTMLElement>("[data-month-day]")?.dataset["monthDay"] ??
        initial.day;
      if (day === initial.day)
        row.querySelector<HTMLElement>("a,button")?.focus();
    }
  }, [initial]);

  return (
    <section
      ref={root}
      aria-label={block.label}
      {...stylex.props(s.root)}
      onClickCapture={(e) => {
        if (
          !place ||
          !(e.target instanceof Element) ||
          !e.target.closest("a,button")
        )
          return;
        const row = e.target.closest<HTMLElement>("[data-month-event]");
        const event = row?.dataset["monthEvent"];
        const day =
          row?.closest<HTMLElement>("[data-month-day]")?.dataset["monthDay"] ??
          chosenDay;
        if (event) place.save({ day, event });
      }}
    >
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
          const rest = events.length - SHOWN;
          const whole = day === unfolded;
          return (
            <div
              key={day}
              data-month-day={day}
              {...(outside ? { "data-outside": "" } : {})}
              {...stylex.props(
                s.day,
                outside && s.outsideDay,
                day === chosenDay &&
                  (outside ? s.pickedOutsideDay : s.pickedDay),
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
                    {(whole ? events : events.slice(0, SHOWN)).map((item) => (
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
                    {rest > 0 && (
                      <li>
                        <button
                          type="button"
                          data-month-more=""
                          aria-label={`${name}, ${whole ? "show less" : `${rest} more`}`}
                          aria-expanded={whole}
                          onClick={() => setUnfolded(whole ? null : day)}
                          {...stylex.props(s.more)}
                        >
                          {whole ? "Show less" : `+${rest} more`}
                        </button>
                      </li>
                    )}
                  </ul>
                  <span aria-hidden="true" {...stylex.props(s.dots)}>
                    {events.slice(0, SHOWN).map((item) => (
                      <span
                        key={item.id}
                        data-month-dot=""
                        {...stylex.props(
                          s.dot,
                          !!item.label && s.dateMark,
                          toneText(item.tone),
                        )}
                      />
                    ))}
                  </span>
                </>
              )}
              {/* Only a narrow screen shows this: it covers the day. */}
              <button
                type="button"
                data-month-pick=""
                aria-label={`${name}, ${holds(events)}`}
                aria-pressed={day === chosenDay}
                onClick={() => {
                  setPicked(day);
                  place?.save({ day });
                }}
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
