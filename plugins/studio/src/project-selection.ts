import type { StudioContext } from "./studio-context";
import type {
  EditorRouteOptions,
  StudioRequestAccess,
} from "./editor-contracts";
import { getTypeCapabilities } from "./editor-access";
import {
  admittedGroupDescriptor,
  groupMemberRow,
  groupingsInitializing,
} from "./editor-groupings";
import { jsonResponse } from "./editor-response";
import { projectFields, projectId } from "./entity/project";
import type { OwnView } from "./group-notes";
import { configuredProjectGrouping } from "./project-binding";

/** Only a readable, still-bound brief can narrow a Library query. Never
 * interpret a title, or an unavailable binding, as a global selection. */
export async function projectMembership(
  context: StudioContext,
  access: StudioRequestAccess,
  getDefinitions: EditorRouteOptions["getGroupingDefinitions"],
  view: OwnView,
  id: string,
  entityType: string,
): Promise<{ grouping: string; value: string; title: string } | Response> {
  const selection = await projectSources(
    context,
    access,
    getDefinitions,
    view,
    id,
  );
  if (selection instanceof Response) return selection;
  if (!selection.types.includes(entityType))
    return jsonResponse({ error: "Project selection unavailable" }, 404);
  const { grouping, value, title } = selection;
  return { grouping, value, title };
}

/** A binding and its readable contributors, never a grant to their records. */
export async function projectSources(
  context: StudioContext,
  access: StudioRequestAccess,
  getDefinitions: EditorRouteOptions["getGroupingDefinitions"],
  view: OwnView,
  id: string,
): Promise<
  | {
      grouping: string;
      value: string;
      title: string;
      types: readonly string[];
      markdown: string;
      updated: string;
    }
  | Response
> {
  const unavailable = (): Response =>
    jsonResponse({ error: "Project selection unavailable" }, 404);
  if (
    !/^work-[0-9a-f]{64}$/.test(id) ||
    !(await getTypeCapabilities(context, "project", access))?.canRead
  )
    return unavailable();
  await context.entities.ensureGroupingsCurrent();
  const brief = await context.entityService.getEntity({
    ...view,
    entityType: "project",
    id,
    source: true,
  });
  if (!brief) return unavailable();
  const binding = projectFields
    .pick({ grouping: true, value: true, title: true, phase: true })
    .safeParse(groupMemberRow(context, brief).frontmatter);
  if (
    !binding.success ||
    binding.data.phase === "archived" ||
    projectId(binding.data) !== id
  )
    return unavailable();
  const key = await configuredProjectGrouping(context);
  if (!key)
    return jsonResponse({ error: "Project configuration unavailable" }, 503);
  if (key !== binding.data.grouping) return unavailable();
  const descriptor = await admittedGroupDescriptor(
    context,
    access,
    key,
    getDefinitions,
  );
  if (
    !descriptor ||
    (descriptor.rules?.values &&
      !descriptor.rules.values.includes(binding.data.value))
  )
    return unavailable();
  if (!(await context.entityService.ensureGroupingsReady()))
    return groupingsInitializing();
  const { grouping, value, title } = binding.data;
  return {
    grouping,
    value,
    title,
    types: descriptor.types,
    markdown: brief.content,
    updated: brief.updated,
  };
}
