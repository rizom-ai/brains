import { beforeEach, describe, expect, it } from "bun:test";
import { createPluginHarness } from "@brains/plugins/test";
import type { CreateInput, CreateInterceptionResult } from "@brains/plugins";
import type { StoredEvent } from "../src/entity/entry";
import { entryOfEvent, eventMetadataSchema } from "../src";
import { calendarPlugins } from "./calendar-plugins";

const base = { title: "Kickoff", start: "2027-03-15T10:00:00+01:00" };

function problems(metadata: Record<string, unknown>): string {
  const parsed = eventMetadataSchema.safeParse(metadata);
  return parsed.success
    ? ""
    : parsed.error.issues
        .map((issue) => `${issue.path.join(".")}: ${issue.message}`)
        .join("; ");
}

describe("an event's fields", () => {
  it("needs only a title and a start", () => {
    expect(problems(base)).toBe("");
    expect(problems({ title: "Kickoff" })).toMatch(/start/);
  });

  it("does not end before it starts", () => {
    expect(problems({ ...base, end: "2027-03-15T08:00:00Z" })).toMatch(
      /end: .*before/,
    );
    expect(problems({ ...base, end: "2027-03-15T11:00:00+01:00" })).toBe("");
  });

  it("keeps an all-day event on whole days", () => {
    expect(problems({ ...base, allDay: true })).toMatch(
      /start: .*midnight UTC/,
    );
    expect(
      problems({
        title: "Retreat",
        allDay: true,
        start: "2027-05-04T00:00:00Z",
        end: "2027-05-05T00:00:00Z",
      }),
    ).toBe("");
  });

  it("takes a real time zone and a real recurrence rule", () => {
    expect(problems({ ...base, timezone: "Amsterdam" })).toMatch(/timezone/);
    expect(problems({ ...base, timezone: "Europe/Amsterdam" })).toBe("");
    expect(problems({ ...base, recurrence: "weekly" })).toMatch(/recurrence/);
    expect(problems({ ...base, recurrence: "FREQ=WEEKLY;BYDAY=MO" })).toBe("");
  });
});

describe("an event as the calendar reads it", () => {
  const record = (
    metadata: Record<string, unknown>,
    content = "",
  ): StoredEvent => ({
    id: "kickoff-2027-03-15",
    content,
    updated: "2027-02-01T12:00:00.000Z",
    metadata: eventMetadataSchema.parse(metadata),
  });

  it("has no length without an end", () => {
    const entry = entryOfEvent(record(base, "Bring the plan."));
    expect(entry).toMatchObject({
      uid: "kickoff-2027-03-15",
      title: "Kickoff",
      allDay: false,
      cancelled: false,
      description: "Bring the plan.",
    });
    expect(entry.start.toISOString()).toBe("2027-03-15T09:00:00.000Z");
    expect(entry.end.toISOString()).toBe("2027-03-15T09:00:00.000Z");
  });

  it("ends an all-day event after its last day", () => {
    const entry = entryOfEvent(
      record({
        title: "Retreat",
        allDay: true,
        start: "2027-05-04T00:00:00Z",
        end: "2027-05-05T00:00:00Z",
      }),
    );
    expect(entry.end.toISOString()).toBe("2027-05-06T00:00:00.000Z");
    expect(
      entryOfEvent(
        record({ title: "Day", allDay: true, start: "2027-05-04T00:00:00Z" }),
      ).end.toISOString(),
    ).toBe("2027-05-05T00:00:00.000Z");
  });
});

// Events arrive through system_create: the title, the fields the caller
// states and the notes as the body, or the request itself when there are no
// notes: a create with neither reaches no route.
describe("creating an event", () => {
  let harness: ReturnType<typeof createPluginHarness>;

  async function create(
    input: Omit<CreateInput, "entityType">,
  ): Promise<CreateInterceptionResult | undefined> {
    return harness.getEntityRegistry().getCreateInterceptor("event")?.(
      { entityType: "event", ...input },
      { interfaceType: "mcp", actor: { kind: "user", userId: "yeehaa" } },
    );
  }

  async function stored(): Promise<
    Array<{
      id: string;
      content: string;
      visibility: string;
      metadata: Record<string, unknown>;
    }>
  > {
    return harness.getEntityService().listEntities({
      entityType: "event",
      options: { filter: { visibilityScope: "restricted" } },
    });
  }

  beforeEach(async () => {
    harness = createPluginHarness({ dataDir: "/tmp/test-calendar-event" });
    for (const plugin of calendarPlugins()) await harness.installPlugin(plugin);
  });

  it("keeps the event under its title and day", async () => {
    const result = await create({
      title: "Kickoff",
      visibility: "restricted",
      content: "Bring the plan.",
      fields: {
        start: "2027-03-15T10:00:00+01:00",
        end: "2027-03-15T11:00:00+01:00",
        timezone: "Europe/Amsterdam",
        location: "Room 1",
      },
    });
    expect(result).toMatchObject({
      kind: "handled",
      result: { success: true, data: { status: "created" } },
    });
    const [record] = await stored();
    expect(record?.id).toBe("kickoff-2027-03-15");
    expect(record?.visibility).toBe("restricted");
    expect(record?.metadata).toMatchObject({
      title: "Kickoff",
      start: "2027-03-15T10:00:00+01:00",
      end: "2027-03-15T11:00:00+01:00",
      timezone: "Europe/Amsterdam",
      location: "Room 1",
    });
    expect(record?.content).toContain("Bring the plan.");
  });

  it("names the day as the event's zone has it", async () => {
    await create({
      title: "Late call",
      visibility: "restricted",
      prompt: "Put a late call in my calendar",
      fields: { start: "2027-03-15T23:30:00Z", timezone: "Asia/Taipei" },
    });
    expect((await stored())[0]?.id).toBe("late-call-2027-03-16");
  });

  it("is kept only once the request says who sees it", async () => {
    const result = await create({
      title: "Kickoff",
      content: "Bring the plan.",
      fields: { start: "2027-03-15T10:00:00+01:00" },
    });
    expect(JSON.stringify(result)).toContain("restricted");
    expect(await stored()).toHaveLength(0);
  });

  it("can be public, with how its date reads while it is not fixed", async () => {
    await create({
      title: "Open evening",
      visibility: "public",
      content: "Everyone is welcome.",
      fields: {
        start: "2027-02-01T00:00:00Z",
        allDay: true,
        dateLabel: "Early February 2027",
      },
    });
    const [event] = await stored();
    expect(event?.visibility).toBe("public");
    expect(event?.metadata).toMatchObject({ dateLabel: "Early February 2027" });
  });

  it("can be shared with the team", async () => {
    await create({
      title: "Team day",
      visibility: "shared",
      prompt: "Add the team day",
      fields: { start: "2027-05-04T00:00:00Z", allDay: true },
    });
    expect((await stored())[0]?.visibility).toBe("shared");
  });

  it("says what is wrong with the fields", async () => {
    const missing = await create({
      title: "Kickoff",
      visibility: "restricted",
      content: "Bring the plan.",
    });
    expect(JSON.stringify(missing)).toContain("start");
    const wrong = await create({
      title: "Kickoff",
      visibility: "restricted",
      prompt: "A weekly kickoff",
      fields: { start: "2027-03-15T10:00:00Z", recurrence: "weekly" },
    });
    expect(JSON.stringify(wrong)).toContain("recurrence");
    expect(await stored()).toHaveLength(0);
  });

  it("does not keep the same event twice", async () => {
    const input = {
      title: "Kickoff",
      visibility: "restricted" as const,
      prompt: "Plan the kickoff",
      fields: { start: "2027-03-15T10:00:00+01:00" },
    };
    await create(input);
    await create(input);
    expect(await stored()).toHaveLength(1);
  });
});
