import {
  ENTRY_COMMENT_REMARKS,
  ENTRY_COMMENT_THREADS,
  entryCommentText,
  type CommentThread,
  type StudioEntryComment,
  type StudioEntryContext,
} from "@brains/contracts";
import type { StudioContext } from "./studio-context";
import {
  entityTypeLabels,
  isRawEntityType,
  zodFieldToStudioWidget,
} from "./config";
import { entityDisplayTitle } from "./entity-display-title";

/** Widgets whose value is prose an answer could propose. */
const PROSE_WIDGETS: ReadonlySet<string> = new Set(["string", "text"]);

/** Threads as a turn is given them: the newest threads, the last remarks of each. */
function entryComments(threads: CommentThread[]): StudioEntryComment[] {
  return threads.slice(-ENTRY_COMMENT_THREADS).map(({ passage, remarks }) => ({
    quote: entryCommentText(passage.quote),
    remarks: remarks.slice(-ENTRY_COMMENT_REMARKS).map(({ name, text }) => ({
      name,
      text: entryCommentText(text),
    })),
  }));
}

/**
 * One entry as Chat beside it reads it: its title, its stored document, and
 * the text fields an answer may propose a value for. Null when the asker
 * cannot read it or it does not exist; the two are not told apart.
 */
export async function studioEntryContext(
  context: StudioContext,
  request: {
    entityType: string;
    entityId: string;
    visibilityScope: "public" | "shared" | "restricted";
  },
  type: {
    /** What the brain calls the kind, when not by its own name. */
    label?: string | undefined;
    /** Whether it has a page of its own, whose actions change it. */
    hasPage?: boolean | undefined;
  } = {},
  /** The open threads of comments on an entry; none where nothing keeps any. */
  openThreads?: (entry: {
    entityType: string;
    entityId: string;
  }) => Promise<CommentThread[]>,
): Promise<StudioEntryContext> {
  if (!context.entityService.getEntityTypes().includes(request.entityType))
    return null;
  const entity = await context.entityService.getEntityRaw({
    entityType: request.entityType,
    id: request.entityId,
    visibilityScope: request.visibilityScope,
    source: true,
  });
  if (!entity) return null;
  const schema = isRawEntityType(request.entityType, context.entities)
    ? undefined
    : context.entities.getEffectiveFrontmatterSchema(request.entityType);
  const fields = Object.entries(schema?.shape ?? {}).flatMap(
    ([name, fieldSchema]) => {
      const field = zodFieldToStudioWidget(name, fieldSchema);
      return PROSE_WIDGETS.has(field.widget) && !field.secret
        ? [{ name, label: field.label }]
        : [];
    },
  );
  // Whoever reads the entry reads its comments, and they are never public.
  const comments =
    request.visibilityScope === "public"
      ? []
      : entryComments(
          (await openThreads?.({
            entityType: request.entityType,
            entityId: request.entityId,
          })) ?? [],
        );
  return {
    entityType: request.entityType,
    entityId: request.entityId,
    ...(comments.length > 0 && { comments }),
    title: entityDisplayTitle(context, entity) ?? entity.id,
    typeLabel: entityTypeLabels(request.entityType, {
      ...(type.label ? { label: type.label } : {}),
    }).label.toLowerCase(),
    markdown: entity.content,
    fields: type.hasPage
      ? []
      : [...fields, { name: "body", label: "Body" }].slice(0, 40),
  };
}
