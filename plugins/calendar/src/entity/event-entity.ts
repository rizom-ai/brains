import { defineEntity, type EntityDefinition } from "@brains/sdk/entities";
import { eventCreateRoutes } from "./create";
import { EVENT_INSTRUCTIONS } from "./instructions";
import { EVENT_ENTITY_TYPE, eventMetadataSchema } from "./schema";

/**
 * An event: something that happens at a time, once or repeating. Its fields
 * are its file's header and its notes the body. It is the owner's
 * (restricted) or the team's (shared), never public. It records a plan, not
 * knowledge, so it is no projection source.
 */
export const eventEntity: EntityDefinition<
  "event",
  typeof eventMetadataSchema
> = defineEntity({
  type: EVENT_ENTITY_TYPE,
  purpose:
    "One event in the brain's calendar: what it is, when it starts and ends, where, and how it repeats; its notes are the body. The calendar is the list of these.",
  metadata: eventMetadataSchema,
  config: { projectionSource: false, projectionSourceRole: "excluded" },
  instructions: EVENT_INSTRUCTIONS,
  create: eventCreateRoutes(() => eventEntity),
  validatePersist: ({ visibility }) => {
    if (visibility === "public") {
      throw new Error(
        "Events are never public: keep it restricted, or shared with the team",
      );
    }
  },
  reader: {
    fields: [
      { key: "start", label: "Starts" },
      { key: "end", label: "Ends" },
      { key: "location", label: "Where" },
      { key: "url", label: "Link" },
    ],
  },
});
