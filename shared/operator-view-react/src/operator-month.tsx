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

export function MonthBlock(props: {
  block: MonthBlockData;
  onOpenEntity: (entityType: string, id: string) => void;
  onLaunch: (launch: RuntimeOperatorLaunchIntent) => void;
}): ReactElement {
  const { block } = props;
  const [active, setActive] = useState<string | null>(null);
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
          const name = dayName.format(new Date(`${day}T00:00:00Z`));
          return (
            <div
              key={day}
              data-month-day={day}
              {...(outside ? { "data-outside": "" } : {})}
              {...stylex.props(s.day, outside && s.outsideDay)}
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
                <ul {...stylex.props(s.events)}>
                  {events.slice(0, SHOWN).map((item) => {
                    const label = `${name}, ${item.time ? `${item.time} ` : ""}${item.title}`;
                    const words = (
                      <>
                        <span aria-hidden="true" {...stylex.props(s.mark)} />
                        {item.time && (
                          <span {...stylex.props(s.time)}>{item.time}</span>
                        )}
                        <span {...stylex.props(s.title)}>{item.title}</span>
                      </>
                    );
                    return (
                      <li key={item.id} data-month-event="">
                        {item.link ? (
                          <div
                            data-tone={item.tone ?? "neutral"}
                            title={label}
                            {...stylex.props(
                              s.event,
                              s.linked,
                              toneText(item.tone),
                            )}
                          >
                            <span
                              aria-hidden="true"
                              {...stylex.props(s.mark)}
                            />
                            {item.time && (
                              <span {...stylex.props(s.time)}>{item.time}</span>
                            )}
                            <span aria-hidden="true" {...stylex.props(s.title)}>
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
                        ) : item.target ? (
                          <button
                            type="button"
                            data-tone={item.tone ?? "neutral"}
                            aria-label={label}
                            title={label}
                            aria-pressed={active === item.id}
                            onClick={(event) => choose(item, event)}
                            {...stylex.props(
                              s.event,
                              s.chosen,
                              toneText(item.tone),
                              active === item.id && s.activeEvent,
                            )}
                          >
                            {words}
                          </button>
                        ) : (
                          <div
                            data-tone={item.tone ?? "neutral"}
                            title={label}
                            {...stylex.props(s.event, toneText(item.tone))}
                          >
                            {words}
                          </div>
                        )}
                      </li>
                    );
                  })}
                  {events.length > SHOWN && (
                    <li {...stylex.props(s.more)}>
                      +{events.length - SHOWN} more
                    </li>
                  )}
                </ul>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
}
