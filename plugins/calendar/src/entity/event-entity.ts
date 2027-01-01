import { defineEntity, type EntityDefinition } from "@brains/sdk/entities";
import { parseMarkdown } from "@brains/utils/markdown-frontmatter";
import { z } from "@brains/utils/zod";
import { eventCreateRoutes } from "./create";
import { repeatProblem } from "./entry";
import { EVENT_INSTRUCTIONS } from "./instructions";
import { EVENT_ENTITY_TYPE, eventMetadataSchema } from "./schema";

/** What a written event says of how it repeats, its start as YAML reads it. */
const repeatSchema = z.object({
  start: z.coerce.date(),
  allDay: z.boolean().optional(),
  timezone: eventMetadataSchema.shape.timezone,
  recurrence: z.string(),
  cancelled: z.boolean().optional(),
});

/**
 * An event: something that happens at a time, once or repeating. Its fields
 * are its file's header and its notes the body. It starts as the owner's
 * (restricted) and is the team's (shared) or public only when asked for: a
 * site and the public calendar list public events. It records a plan, not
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
  config: {
    projectionSource: false,
    projectionSourceRole: "excluded",
    defaultVisibility: "restricted",
  },
  instructions: EVENT_INSTRUCTIONS,
  create: eventCreateRoutes(() => eventEntity),
  // However an event is written: its fields say a rule reads as one, and here
  // it is followed to see that it has dates. What the calendar's own actions
  // create comes as its notes alone, and they check it themselves.
  validatePersist: ({ content }) => {
    const { frontmatter } = parseMarkdown(content);
    const event = repeatSchema.safeParse(frontmatter);
    const problem = event.success ? repeatProblem(event.data) : undefined;
    if (!problem) return;
    throw new z.ZodError([
      {
        code: "custom",
        path: ["recurrence"],
        message: problem,
        input: frontmatter["recurrence"],
      },
    ]);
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
