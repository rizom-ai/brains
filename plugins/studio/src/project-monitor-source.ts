import type { AuthPrincipal } from "@brains/contracts";
import { permissionToVisibilityScope } from "@brains/sdk/internal/interface-runtime";
import type { StudioContext } from "./studio-context";
import type {
  EditorRouteOptions,
  StudioRequestAccess,
} from "./editor-contracts";
import { ownView } from "./group-notes";
import { getTypeCapabilities } from "./editor-access";
import { configuredProjectGrouping } from "./project-binding";
import { admittedGroupDescriptor, groupMemberRow } from "./editor-groupings";
import { projectSources } from "./project-selection";
import type { Fact } from "./project-monitor";
/** Read only the selected brief and visible contributors, never a service-wide snapshot. */
export async function projectFacts(
  context: StudioContext,
  getDefinitions: EditorRouteOptions["getGroupingDefinitions"],
  principal: AuthPrincipal,
  id: string,
  evidence = false,
): Promise<Fact[] | null> {
  if (principal.status !== "active" || principal.permissionLevel === "public")
    return null;
  const access: StudioRequestAccess = {
    principal,
    actor: {
      kind: "user",
      userId: principal.userId,
      ...(principal.canonicalId ? { canonicalId: principal.canonicalId } : {}),
    },
    permissionLevel: principal.permissionLevel,
    visibilityScope: permissionToVisibilityScope(principal.permissionLevel),
    isAnchor: principal.isAnchor,
  };
  await context.entities.ensureGroupingsCurrent();
  if (!(await getTypeCapabilities(context, "project", access))?.canRead)
    return null;
  const scope = await ownView(context, access);
  const binding = evidence
    ? await projectSources(context, access, getDefinitions, scope, id)
    : undefined;
  if (binding instanceof Response) return null;
  const entity = await context.entityService.getEntity({
    entityType: "project",
    id,
    ...scope,
    source: true,
  });
  if (!entity) return null;
  const brief = groupMemberRow(context, entity);
  const { grouping, value, phase } = brief.frontmatter;
  if (
    typeof grouping !== "string" ||
    typeof value !== "string" ||
    phase === "archived"
  )
    return null;
  const key = await configuredProjectGrouping(context);
  if (!key) throw new Error("Project configuration unavailable");
  if (grouping !== key) return null;
  const descriptor = await admittedGroupDescriptor(
    context,
    access,
    key,
    getDefinitions,
  );
  if (!descriptor) return null;
  if (binding && (binding.grouping !== grouping || binding.value !== value))
    return null;
  const entityTypes = (binding?.types ?? descriptor.types).filter((t) =>
    [
      "action-item",
      "decision",
      "milestone",
      "assignment",
      "insight",
      "review",
      ...(evidence ? ["document", "note", "opportunity", "post", "event"] : []),
    ].includes(t),
  );
  if (!entityTypes.length) return null;
  if (!(await context.entityService.ensureGroupingsReady()))
    throw new Error("Grouping unavailable");
  const rows: Fact[] = [brief];
  const seen = new Set<string>();
  let total: number | undefined;
  do {
    const page = await context.entityService.queryGroupingMembers({
      ...scope,
      grouping,
      value,
      entityTypes,
      offset: seen.size,
      limit: 100,
      source: true,
    });
    total ??= page.total;
    if (
      total !== page.total ||
      total > 500 ||
      page.entities.length > 100 ||
      seen.size + page.entities.length > total ||
      (!page.entities.length && seen.size < total)
    )
      throw new Error("Incomplete project");
    for (const row of page.entities) {
      const ref = JSON.stringify([row.entityType, row.id]);
      if (seen.has(ref)) throw new Error("Project changed");
      seen.add(ref);
      rows.push(groupMemberRow(context, row));
    }
  } while (seen.size < total);
  return rows;
}
