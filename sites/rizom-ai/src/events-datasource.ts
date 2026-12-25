// A published site bundles its declarations; this entry carries no runtime.
import {
  defineDataSource,
  type DataSourceDefinition,
} from "@brains/sdk/internal/site-runtime";
import { eventsSchema } from "./activities/events";

/** How many planned and how many past events the page lists. */
const LIMIT = 12;

/**
 * The activities page's events: the brain's public events, read through the
 * calendar's own datasource, so only what the brain made public reaches the
 * site and this site carries no calendar. None where the brain keeps no
 * calendar.
 */
export const eventsDataSource: DataSourceDefinition = defineDataSource({
  id: "events",
  name: "Rizom Events DataSource",
  description: "The brain's public events for the activities page",
  fetch: async (_query, _entities, context) =>
    (await context.dataSources.fetch(
      "@brains/calendar:events",
      { query: { limit: LIMIT, previousLimit: LIMIT } },
      eventsSchema,
    )) ?? eventsSchema.parse({}),
});
