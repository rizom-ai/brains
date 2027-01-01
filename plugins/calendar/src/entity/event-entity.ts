import { defineEntity, type EntityDefinition } from "@brains/sdk/entities";
import { eventCreateRoutes } from "./create";
import { EVENT_INSTRUCTIONS } from "./instructions";
import { EVENT_ENTITY_TYPE, eventMetadataSchema } from "./schema";

/**
 * An event: something that happens at a time, once or repeating. Its fields
 * are its file's header and its notes the body. It starts as the owner's
 * (restricted) and is the team's (shared) or public only when asked for: a
 * site and the public calendar list public events. It records a plan, not knowledge, so it is no projection
 * source.
 */
export const eventEntity: EntityDefinition<
  "event",
  typeof eventMetadataSchema
> = defineEntity({
  type: EVENT_ENTITY_TYPE,
  purpose:
    "One event in the brain's calendar: what it is, when it starts and ends, where, and how it repeats; its notes are the body. The calendar is the list of these.",
  metadata: eventMetadataSchema,
  config: {
    projectionSource: false,
    projectionSourceRole: "excluded",
    defaultVisibility: "restricted",
  },
  instructions: EVENT_INSTRUCTIONS,
  create: eventCreateRoutes(() => eventEntity),
  reader: {
    fields: [
      { key: "start", label: "Starts" },
      { key: "end", label: "Ends" },
      { key: "location", label: "Where" },
      { key: "url", label: "Link" },
    ],
  },
});
