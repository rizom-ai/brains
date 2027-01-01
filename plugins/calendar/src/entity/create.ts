import type {
  EntityCreateContext,
  EntityCreateResolution,
  EntityCreateRouting,
  EntityDefinition,
} from "@brains/sdk/entities";
import { slugify } from "@brains/utils/string-utils";
import { repeatProblem, startDay } from "./entry";
import { eventMetadataSchema } from "./schema";

type EventDefinition = EntityDefinition<"event", typeof eventMetadataSchema>;
type Resolution = EntityCreateResolution<typeof eventMetadataSchema>;

/**
 * What a create request means: one record per event, seen by whom the
 * request says, with the fields the caller states. The same title on the same day is the
 * same event.
 */
async function resolveEvent(
  context: EntityCreateContext,
  definition: EventDefinition,
): Promise<Resolution> {
  const { input } = context;
  // An event is public only when asked for, never by default.
  if (input.visibility === undefined) {
    return {
      refuse:
        'Say who sees the event: create it again with visibility "restricted", "shared" for one the whole team sees, or "public" for one anyone may see.',
    };
  }
  // A prompt stands in for notes the event does not have; it is no title.
  const title = (input.title ?? "").trim();
  if (!title) return { refuse: "Name the event: pass a title." };
  const parsed = eventMetadataSchema.safeParse({ ...input.fields, title });
  if (!parsed.success) {
    const problems = parsed.error.issues.map(
      (issue) => `${issue.path.join(".") || "fields"}: ${issue.message}`,
    );
    return {
      refuse: `The event was not saved: ${problems.join("; ")}. Pass its times in fields, such as start "2027-03-15T10:00:00+01:00".`,
    };
  }
  const problem = repeatProblem(parsed.data);
  if (problem) return { refuse: `The event was not saved: ${problem}` };
  const id = `${slugify(title)}-${startDay(parsed.data)}`;
  if (await context.entities.get(definition, id)) return { existing: { id } };
  return {
    create: { id, content: input.content ?? "", metadata: parsed.data },
  };
}

/** Prompts and written content reach the same resolution; uploads do not. */
export function eventCreateRoutes(
  definition: () => EventDefinition,
): EntityCreateRouting<typeof eventMetadataSchema> {
  const route = {
    resolve: (context: EntityCreateContext): Promise<Resolution> =>
      resolveEvent(context, definition()),
  };
  return {
    fromPrompt: route,
    fromContent: route,
    fromUpload: {
      reject:
        "An event is written, not uploaded: say when it is and what it is called.",
    },
  };
}
