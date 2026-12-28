import { ACTION_ITEM_ENTITY_TYPE } from "@brains/action-items";
import type { BaseEntity } from "@brains/sdk/internal/entity-runtime";
import { parseMarkdown } from "@brains/utils/markdown-frontmatter";
import { entityTypeLabel } from "@brains/utils/string-utils";
import { z } from "@brains/utils/zod";
import type { BoardContext, CardView } from "./board-context";

/**
 * What another entry waits for next, such as an opportunity: work to do that
 * has no card. It stays that entry's own, so Tasks shows it and leads there,
 * and whoever can't read the entry doesn't see its step.
 */
export const nextStepSchema: z.ZodObject<{
  id: z.ZodString;
  title: z.ZodString;
  status: z.ZodLiteral<"open">;
  updated: z.ZodString;
  projects: z.ZodArray<z.ZodString>;
  entry: z.ZodObject<{
    entityType: z.ZodString;
    id: z.ZodString;
    kind: z.ZodString;
    title: z.ZodString;
  }>;
}> = z.object({
  /** Its row's id, which no card has. */
  id: z.string(),
  title: z.string(),
  /** It is always still to do: once done, the entry names the next. */
  status: z.literal("open"),
  updated: z.string(),
  projects: z.array(z.string()),
  entry: z.object({
    entityType: z.string(),
    id: z.string(),
    /** What people call its type: "Opportunity". */
    kind: z.string(),
    title: z.string(),
  }),
});
export type NextStep = z.output<typeof nextStepSchema>;

/** Batch size, not a ceiling on the number of matching steps. */
const READ_LIMIT = 500;
const TITLE_LENGTH = 500;

const words = z.string().trim().min(1);
const memberships = z.array(z.string().min(1).max(160)).catch([]);

function toStep(
  context: BoardContext,
  entity: BaseEntity,
  field: string,
  grouping: { field: string; types: readonly string[] } | undefined,
): NextStep | undefined {
  const { entityType, id, updated } = entity;
  const step = words.safeParse(entity.metadata[field]);
  if (!step.success) return undefined;
  return {
    id: `${entityType}:${id}`,
    title: step.data.slice(0, TITLE_LENGTH),
    status: "open",
    updated,
    projects: grouping?.types.includes(entityType)
      ? memberships.parse(
          parseMarkdown(entity.content).frontmatter[grouping.field],
        )
      : [],
    entry: {
      entityType,
      id,
      kind: entityTypeLabel(entityType),
      title: context.entries.titleOf(entity) ?? id,
    },
  };
}

/** The next steps a reader may see, last changed first. */
export async function nextSteps(
  context: BoardContext,
  viewOf: (entityType: string) => CardView,
  narrowed: {
    grouping?: { field: string; types: readonly string[] } | undefined;
    project?: string | undefined;
    text?: string | undefined;
  },
): Promise<NextStep[]> {
  const { grouping, project } = narrowed;
  const text = narrowed.text?.toLowerCase();
  const declared = context.entityService
    .getEntityTypes()
    .filter((entityType) => entityType !== ACTION_ITEM_ENTITY_TYPE)
    .flatMap((entityType) => {
      const nextStep = context.entries.nextStepOf(entityType);
      return nextStep ? [{ entityType, ...nextStep }] : [];
    });
  const read = await Promise.all(
    declared.flatMap(({ entityType, field, statuses }) =>
      (statuses ?? [undefined]).map(async (status) => {
        const steps: NextStep[] = [];
        const seen = new Set<string>();
        for (;;) {
          const entities = await context.entityService.listEntities({
            entityType,
            options: {
              filter: {
                ...viewOf(entityType),
                ...(status ? { metadata: { status } } : {}),
              },
              sortFields: [{ field: "updated", direction: "desc" }],
              limit: READ_LIMIT,
              offset: seen.size,
              // As stored: its projects are only in the document's header.
              source: true,
            },
          });
          for (const entity of entities) {
            if (seen.has(entity.id))
              throw new Error("Tasks changed. Refresh and try again.");
            seen.add(entity.id);
            const step = toStep(context, entity, field, grouping);
            if (step) steps.push(step);
          }
          if (entities.length < READ_LIMIT) return steps;
        }
      }),
    ),
  );
  return read
    .flat()
    .filter(
      (step) =>
        (!project || step.projects.includes(project)) &&
        (!text ||
          [step.title, step.entry.title].some((said) =>
            said.toLowerCase().includes(text),
          )),
    )
    .sort((one, other) => other.updated.localeCompare(one.updated));
}

/**
 * One page of the cards and the steps together. The steps are few and all
 * here, so reading that many cards before the page finds where it begins.
 */
export async function withNextSteps<TCard>(
  steps: readonly NextStep[],
  page: { offset: number; limit: number },
  order: (one: TCard | NextStep, other: TCard | NextStep) => number,
  readCards: (page: {
    offset: number;
    limit: number;
  }) => Promise<{ cards: TCard[]; total: number }>,
): Promise<{ rows: (TCard | NextStep)[]; total: number }> {
  const from = Math.max(0, page.offset - steps.length);
  const { cards, total } = await readCards({
    offset: from,
    limit: page.offset - from + page.limit,
  });
  const skipped = page.offset - from;
  return {
    rows: [...cards, ...steps].sort(order).slice(skipped, skipped + page.limit),
    total: total + steps.length,
  };
}
