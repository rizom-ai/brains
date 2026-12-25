import { createCalendarPackage } from "./plugin";

export {
  createCalendarPackage,
  type CalendarDeps,
  type CalendarState,
} from "./plugin";
export {
  calendarConfigSchema,
  type CalendarConfig,
  type CalendarConfigInput,
} from "./config";
export { eventEntity } from "./entity/event-entity";
export { entryOfEvent, type StoredEvent } from "./entity/entry";
export {
  EVENT_ENTITY_TYPE,
  eventMetadataSchema,
  type EventMetadata,
} from "./entity/schema";
export type { CalendarEntry, Occurrence } from "./model";
export {
  PUBLIC_FEED_PATH,
  publicEventSchema,
  publicEventsSchema,
  type PublicEvent,
  type PublicEvents,
} from "./public-events";

/** The calendar, as a brain composes it. */
const calendarPackage: ReturnType<typeof createCalendarPackage> =
  createCalendarPackage();
export default calendarPackage;
