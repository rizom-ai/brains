import { describe, expect, test } from "bun:test";
import type { DataSource } from "@brains/entity-service";
import type { PluginTestHarness } from "@brains/plugins/test";
import { eventsSchema } from "../src/activities/events";
import { installedSite, siteSource } from "./installed-site";

async function events(
  harness: PluginTestHarness,
): Promise<ReturnType<typeof eventsSchema.parse>> {
  const data = await siteSource(harness, "rizom:events").fetch?.(
    {},
    eventsSchema,
    { publishedOnly: true, entityService: harness.getEntityService() },
  );
  if (!data) throw new Error("The source answered nothing");
  return data;
}

const event = {
  id: "open-evening-2027-03-20",
  title: "Open evening",
  day: "2027-03-20",
  lastDay: null,
  time: "19:00–21:00",
  dateLabel: null,
  location: "The harbor hall",
  url: "https://events.example/open-evening",
  text: "Everyone is welcome.",
  repeats: false,
  cancelled: false,
};

/** The calendar's source, recording the query it was asked. */
function calendar(asked: unknown[]): DataSource & { publicId: string } {
  return {
    id: "calendar:events",
    publicId: "@brains/calendar:events",
    name: "calendar",
    description: "calendar",
    async fetch<T>(
      query: unknown,
      schema: { parse(value: unknown): T },
    ): Promise<T> {
      asked.push(query);
      return schema.parse({
        timezone: "Europe/Amsterdam",
        feed: "/calendar/public.ics",
        upcoming: [event],
        previous: [],
      });
    },
  };
}

describe("the events the activities page lists", () => {
  test("reads the brain's public events through the calendar's own datasource", async () => {
    const asked: unknown[] = [];
    const data = await events(installedSite([calendar(asked)]));
    expect(asked).toEqual([{ query: { limit: 12, previousLimit: 12 } }]);
    expect(data.upcoming).toEqual([event]);
    expect(data.feed).toBe("/calendar/public.ics");
  });

  test("lists nothing where the brain keeps no calendar", async () => {
    const data = await events(installedSite());
    expect(data).toMatchObject({ upcoming: [], previous: [], feed: null });
  });
});
