import {
  DEFAULT_PROJECT_GROUPING,
  projectGroupingContract,
} from "@brains/contracts";
import type {
  ContentVisibility,
  ServiceGroupingReads,
  ServiceRuntime,
} from "@brains/sdk/internal/service-runtime";
import { parseMarkdown } from "@brains/utils/markdown-frontmatter";
import {
  decisionSchema,
  insightSchema,
  type DecisionEntity,
  type InsightEntity,
} from "../schemas/conversation-memory";

export interface PickupProject {
  field: string;
  value: string;
  types: readonly string[];
}

export interface MemoryProjects {
  key: string;
  field: string;
  types: readonly string[];
  values?: readonly string[] | undefined;
  reads: Pick<
    ServiceGroupingReads,
    "queryGroupingCatalog" | "queryGroupingMembers"
  >;
}
export async function projectDefinition(
  runtime: ServiceRuntime,
): Promise<MemoryProjects | undefined> {
  const reply = runtime.hasPlugin("action-board")
    ? await runtime.messaging.request(projectGroupingContract, {})
    : null;
  const key = reply
    ? reply.status === "answered"
      ? reply.data
      : null
    : DEFAULT_PROJECT_GROUPING;
  if (!key) return undefined;
  const reads = runtime.groupingReads;
  await reads.ensureGroupingsCurrent();
  const group = reads.getGroupings().find((item) => item.key === key);
  return group
    ? {
        key,
        field: group.field,
        types: group.types,
        values: group.values,
        reads,
      }
    : undefined;
}

type Claim = DecisionEntity | InsightEntity;
export function projectsOf(
  project: MemoryProjects | undefined,
  claim: Claim,
): string[] {
  if (!project?.types.includes(claim.entityType)) return [];
  const values: unknown = parseMarkdown(claim.content).frontmatter[
    project.field
  ];
  return Array.isArray(values)
    ? values.filter(
        (value: unknown): value is string =>
          typeof value === "string" &&
          !!value.trim() &&
          value.length <= 160 &&
          (!project.values || project.values.includes(value)),
      )
    : [];
}

/** Project filters read the index before the ordinary recent-memory limit. */
export async function projectMemory(
  group: MemoryProjects | undefined,
  visibilityScope: ContentVisibility,
  value: string | undefined,
): Promise<{ options: { value: string; label: string }[]; members?: Claim[] }> {
  const entityTypes =
    group?.types.filter((type) => type === "decision" || type === "insight") ??
    [];
  if (!group || !entityTypes.length)
    return { options: [], ...(value && { members: [] }) };
  const scope = { grouping: group.key, entityTypes, visibilityScope };
  const catalog = await group.reads.queryGroupingCatalog({
    ...scope,
    limit: 100,
    offset: 0,
  });
  const allowed = (v: string): boolean =>
    v.length <= 160 &&
    !!v.trim() &&
    (!group.values || group.values.includes(v));
  const options = catalog.values
    .filter((row) => allowed(row.value))
    .map((row) => ({ value: row.value, label: row.value }));
  if (!value) return { options };
  if (!allowed(value)) return { options, members: [] };
  const members: Claim[] = [];
  const seen = new Set<string>();
  let total: number | undefined;
  do {
    const page = await group.reads.queryGroupingMembers({
      ...scope,
      value,
      source: true,
      sort: "created-desc",
      offset: members.length,
      limit: 100,
    });
    total ??= page.total;
    if (
      page.total !== total ||
      (!page.entities.length && members.length < total)
    )
      throw new Error("Project membership changed during the read");
    for (const entity of page.entities) {
      const key = JSON.stringify([entity.entityType, entity.id]);
      if (seen.has(key) || members.length >= total)
        throw new Error("Inconsistent project page");
      seen.add(key);
      members.push(
        entity.entityType === "decision"
          ? decisionSchema.parse(entity)
          : insightSchema.parse(entity),
      );
    }
  } while (members.length < total);
  if (members.length && !options.some((item) => item.value === value))
    options.splice(0, options.length === 100 ? 1 : 0, { value, label: value });
  return { options, members };
}
