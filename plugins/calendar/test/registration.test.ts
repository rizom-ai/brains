import { describe, expect, it } from "bun:test";
import type {
  ScheduledJob,
  SchedulerBackend,
} from "@brains/sdk/internal/service-runtime";
import { calendarBrain } from "./brain";

const HOLIDAYS = [
  "BEGIN:VCALENDAR",
  "VERSION:2.0",
  "BEGIN:VEVENT",
  "UID:spring",
  "DTSTART;VALUE=DATE:20270320",
  "SUMMARY:Spring festival",
  "END:VEVENT",
  "END:VCALENDAR",
].join("\r\n");

/** A timer that records what it was asked to run and runs nothing. */
function recordingScheduler(): SchedulerBackend & {
  readonly intervals: { ms: number; callback: () => void | Promise<void> }[];
  stopped: number;
} {
  const intervals: { ms: number; callback: () => void | Promise<void> }[] = [];
  const scheduler = {
    intervals,
    stopped: 0,
    scheduleCron: (): ScheduledJob => {
      throw new Error("no cron here");
    },
    scheduleInterval: (
      ms: number,
      callback: () => void | Promise<void>,
    ): ScheduledJob => {
      intervals.push({ ms, callback });
      return {
        stop: async (): Promise<void> => {
          scheduler.stopped += 1;
        },
      };
    },
    validateCron: (): void => {},
  };
  return scheduler;
}

describe("the calendar's refresh timer", () => {
  it("reads the other calendars again as often as configured, once the brain is ready", async () => {
    const scheduler = recordingScheduler();
    let reads = 0;
    const brain = await calendarBrain(
      {
        scheduler,
        fetchCalendar: async () => {
          reads += 1;
          return HOLIDAYS;
        },
      },
      { timezone: "Europe/Amsterdam", refreshMinutes: 15 },
    );
    await brain.call("calendar_act", {
      action: "subscribe",
      items: [{ url: "https://holidays.example/nl.ics" }],
    });
    expect(scheduler.intervals).toEqual([]);

    for (const plugin of brain.plugins) await plugin.ready?.();
    expect(scheduler.intervals.map(({ ms }) => ms)).toEqual([15 * 60_000]);

    const before = reads;
    await scheduler.intervals[0]?.callback();
    expect(reads).toBe(before + 1);
  });

  it("stops with the brain", async () => {
    const scheduler = recordingScheduler();
    const brain = await calendarBrain({ scheduler });
    for (const plugin of brain.plugins) await plugin.ready?.();
    for (const plugin of brain.plugins) await plugin.shutdown?.();
    expect(scheduler.stopped).toBe(1);
  });
});
