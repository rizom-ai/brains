import { beforeEach, describe, expect, it } from "bun:test";
import {
  calendarBrain,
  MEMBER,
  type Answer,
  type CalendarBrain,
} from "./brain";

interface Stored {
  id: string;
  content: string;
  visibility: string;
  metadata: Record<string, unknown>;
}

// Planning takes a day and clock times as people say them; the calendar
// works out the instants, so nobody computes an offset by hand.
describe("planning an event", () => {
  let brain: CalendarBrain;

  async function act(
    action: string,
    item: Record<string, unknown>,
    caller?: typeof MEMBER,
  ): Promise<Answer> {
    return brain.call("calendar_act", { action, items: [item] }, caller);
  }

  async function stored(): Promise<Stored[]> {
    return brain.harness.getEntityService().listEntities({
      entityType: "event",
      options: { filter: { visibilityScope: "restricted" } },
    });
  }

  beforeEach(async () => {
    brain = await calendarBrain();
  });

  it("keeps a timed event at its clock time in the calendar's zone", async () => {
    const added = await act("add", {
      title: "Kickoff",
      date: "2027-07-05",
      startTime: "10:00",
      endTime: "11:30",
      location: "Room 1",
      notes: "Bring the plan.",
    });
    expect(JSON.stringify(added)).toContain("kickoff-2027-07-05");
    const [event] = await stored();
    expect(event).toMatchObject({
      id: "kickoff-2027-07-05",
      visibility: "restricted",
      metadata: {
        title: "Kickoff",
        // Amsterdam is two hours ahead of UTC in July.
        start: "2027-07-05T10:00:00+02:00",
        end: "2027-07-05T11:30:00+02:00",
        timezone: "Europe/Amsterdam",
        location: "Room 1",
      },
    });
    expect(event?.content).toContain("Bring the plan.");
  });

  it("keeps a public event, with how its date reads", async () => {
    await act("add", {
      title: "Open evening",
      date: "2027-02-01",
      dateLabel: "Early February 2027",
      visibility: "public",
    });
    const [event] = await stored();
    expect(event?.visibility).toBe("public");
    expect(event?.metadata).toMatchObject({ dateLabel: "Early February 2027" });
  });

  it("keeps an event without times as whole days", async () => {
    await act("add", {
      title: "Retreat",
      date: "2027-05-04",
      endDate: "2027-05-06",
      visibility: "shared",
    });
    const [event] = await stored();
    expect(event?.visibility).toBe("shared");
    expect(event?.metadata).toEqual({
      title: "Retreat",
      start: "2027-05-04T00:00:00Z",
      end: "2027-05-06T00:00:00Z",
      allDay: true,
    });
  });

  it("plans in another zone when one is named, and repeats by a rule", async () => {
    await act("add", {
      title: "Call with Taipei",
      date: "2027-03-15",
      startTime: "16:00",
      timezone: "Asia/Taipei",
      recurrence: "FREQ=WEEKLY;BYDAY=MO",
    });
    expect((await stored())[0]?.metadata).toEqual({
      title: "Call with Taipei",
      start: "2027-03-15T16:00:00+08:00",
      timezone: "Asia/Taipei",
      recurrence: "FREQ=WEEKLY;BYDAY=MO",
    });
  });

  it("refuses times that make no event, and says why", async () => {
    const backwards = await act("add", {
      title: "Backwards",
      date: "2027-03-15",
      startTime: "11:00",
      endTime: "10:00",
    });
    expect(JSON.stringify(backwards)).toContain("ends before it starts");
    const endless = await act("add", {
      title: "Endless",
      date: "2027-03-15",
      endTime: "10:00",
    });
    expect(JSON.stringify(endless)).toContain("startTime");
    await act("add", { title: "Twice", date: "2027-03-15" });
    const twice = await act("add", { title: "Twice", date: "2027-03-15" });
    expect(JSON.stringify(twice)).toContain("already");
    expect(await stored()).toHaveLength(1);
  });

  it("moves an event to another day and time, keeping the rest", async () => {
    await act("add", {
      title: "Kickoff",
      date: "2027-07-05",
      startTime: "10:00",
      endTime: "11:30",
      location: "Room 1",
    });
    const moved = await act("reschedule", {
      event: "kickoff-2027-07-05",
      date: "2027-11-08",
      startTime: "14:00",
      endTime: "15:00",
    });
    expect(moved.success).not.toBe(false);
    const [event] = await stored();
    expect(event?.metadata).toMatchObject({
      title: "Kickoff",
      // Winter time: one hour ahead of UTC.
      start: "2027-11-08T14:00:00+01:00",
      end: "2027-11-08T15:00:00+01:00",
      timezone: "Europe/Amsterdam",
      location: "Room 1",
    });
    const missing = await act("reschedule", {
      event: "nothing",
      date: "2027-11-08",
    });
    expect(JSON.stringify(missing)).toContain("No event");
  });

  it("is an Admin's to do", async () => {
    await act("add", { title: "Mine", date: "2027-03-15" }, MEMBER);
    expect(await stored()).toHaveLength(0);
  });
});
