import { SdkError } from "@brains/sdk/services";
import type { entityGroupingSchema } from "@brains/sdk/internal/entity-runtime";
import { z } from "@brains/utils/zod";
import type { BoardContext, CardView } from "./board-context";
import { nextSteps } from "./next-steps";
import {
  ACTION_ITEM_ENTITY_TYPE,
  actionItemFrontmatter,
  actionItemSchema,
  type ActionItemEntity,
} from "@brains/action-items";

/** Grouping reads page at most this many entries. */
const PAGE_LIMIT = 100;
/** How long the names in a refusal may be together: its message has a limit. */
const NAMES_LENGTH = 700;
/** Filter options carry the value as a label, so it must be one. */
const LABEL_LENGTH = 160;

type Definition = z.output<typeof entityGroupingSchema>;

const memberships = z.array(z.string().min(1).max(LABEL_LENGTH));
export function cardProjects(
  card: ActionItemEntity,
  field: string,
  editing = false,
): string[] {
  const values = actionItemFrontmatter(card)[field];
  if (values === undefined) return [];
  const parsed = memberships.safeParse(values);
  if (parsed.success) return parsed.data;
  // One malformed import must neither break the Board nor be overwritten.
  if (editing)
    throw new SdkError("invalid_input", {
      publicMessage: "Repair this task’s project values in the editor first.",
    });
  return [];
}

export function projectChange(
  grouping: Definition | undefined,
  current: string[],
  input: { project?: string | undefined; previousProject?: string | undefined },
): { field: string; values: string[] } {
  const { project, previousProject } = input;
  if (
    !grouping ||
    (project && grouping.values && !grouping.values.includes(project)) ||
    (previousProject && !current.includes(previousProject))
  )
    throw new SdkError("invalid_input", {
      publicMessage: "Choose an available project.",
    });
  const values = current.filter((value) => value !== previousProject);
  if (project && !values.includes(project)) values.push(project);
  if (grouping.multiple === false && values.length > 1)
    throw new SdkError("invalid_input", {
      publicMessage: "Replace the existing project first.",
    });
  return { field: grouping.field, values };
}

/** Only expose memberships where the configured grouping admits cards. */
export async function definedProjectGrouping(
  context: BoardContext,
  key: string | undefined,
): Promise<Definition | undefined> {
  if (!key) return undefined;
  await context.groupings.ensureGroupingsCurrent();
  return context.groupings
    .getGroupings()
    .find(
      (grouping) =>
        grouping.key === key &&
        grouping.types.includes(ACTION_ITEM_ENTITY_TYPE),
    );
}

/** What to say of a project there is none of: the names there are to choose. */
export async function unknownProject(
  context: BoardContext,
  grouping: string | undefined,
  view: CardView,
  asked: string,
): Promise<string> {
  const names = grouping
    ? (await projectOptions(context, grouping, view)).map(({ value }) => value)
    : [];
  const listed = names.filter(
    (_, index) => names.slice(0, index + 1).join(", ").length <= NAMES_LENGTH,
  );
  return `No project has the exact name "${asked.slice(0, LABEL_LENGTH)}". ${
    listed.length
      ? `Choose one of: ${listed.join(", ")}.`
      : "No task here has a project."
  }`;
}

/** Each project the caller can see, with how many action items it holds. */
export async function projectOptions(
  context: BoardContext,
  grouping: string,
  view: CardView,
  requested?: string,
): Promise<{ value: string; label: string; count: number }[]> {
  const catalog = await context.groupings.queryGroupingCatalog({
    grouping,
    entityTypes: [ACTION_ITEM_ENTITY_TYPE],
    ...view,
    limit: PAGE_LIMIT,
  });
  // A direct launch may be an empty project or beyond the first 100 options.
  if (
    requested?.trim() &&
    requested.length <= LABEL_LENGTH &&
    !catalog.values.some(({ value }) => value === requested)
  ) {
    const page = await context.groupings.queryGroupingMembers({
      grouping,
      entityTypes: [ACTION_ITEM_ENTITY_TYPE],
      ...view,
      value: requested,
      limit: 1,
    });
    catalog.values = [
      { value: requested, count: page.total },
      ...catalog.values.slice(0, PAGE_LIMIT - 1),
    ];
  }
  return catalog.values
    .filter(
      ({ value }) =>
        value.length > 0 &&
        value.length <= LABEL_LENGTH &&
        value.trim() === value,
    )
    .map(({ value, count }) => ({ value, label: value, count }));
}

/** Whether a project has one page of its own, and is not archived. */
export async function activeProject(
  context: BoardContext,
  deps: { projectPages?: boolean },
  view: CardView,
  grouping: string | undefined,
  project: string | undefined,
): Promise<boolean> {
  if (
    !project ||
    !grouping ||
    !deps.projectPages ||
    !context.entityService.getEntityTypes().includes("project")
  )
    return false;
  const briefs = await context.entityService.listEntities({
    entityType: "project",
    options: {
      filter: {
        visibilityScope: view.visibilityScope,
        metadata: { grouping, value: project },
      },
      limit: 2,
    },
  });
  return briefs.length === 1 && briefs[0]?.metadata["phase"] !== "archived";
}

/**
 * Whether there is such a project at all, for a caller who found no card in
 * it: another entry's next step stands in it, or it has a page, archived or not.
 */
export async function projectExists(
  context: BoardContext,
  view: CardView,
  grouping: Definition,
  project: string,
): Promise<boolean> {
  const steps = await nextSteps(context, () => view, { grouping, project });
  if (steps.length) return true;
  if (!context.entityService.getEntityTypes().includes("project")) return false;
  const pages = await context.entityService.listEntities({
    entityType: "project",
    options: {
      filter: {
        visibilityScope: view.visibilityScope,
        metadata: { grouping: grouping.key, value: project },
      },
      limit: 1,
    },
  });
  return pages.length > 0;
}

/** Every action item in a project, newest first, read page by page. */
export async function projectMembers(
  context: BoardContext,
  request: {
    grouping: string;
    value: string;
    view: CardView;
  },
): Promise<ActionItemEntity[]> {
  const members = new Map<string, ActionItemEntity>();
  let total: number | undefined;
  do {
    const page = await context.groupings.queryGroupingMembers({
      grouping: request.grouping,
      value: request.value,
      entityTypes: [ACTION_ITEM_ENTITY_TYPE],
      ...request.view,
      limit: PAGE_LIMIT,
      offset: members.size,
      sort: "updated-desc",
    });
    total ??= page.total;
    const expected = members.size + page.entities.length;
    for (const entity of page.entities)
      members.set(entity.id, actionItemSchema.parse(entity));
    if (
      total !== page.total ||
      members.size !== expected ||
      expected > total ||
      (!page.entities.length && expected < total)
    )
      throw new Error("Project selection changed. Refresh the Board.");
  } while (members.size < total);
  return [...members.values()];
}
