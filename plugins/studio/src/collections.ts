import {
  collectionMembersContract,
  collectionTypesContract,
} from "@brains/contracts";
import {
  GROUPING_MAX_PAGE_LIMIT,
  type BaseEntity,
} from "@brains/sdk/internal/entity-runtime";
import type { z } from "@brains/utils/zod";
import {
  entityTypeLabels,
  TRANSLATION_TYPE,
  type StudioEntityDisplayMap,
} from "./config";
import { deriveTypeCapabilities, visibleEntityCounts } from "./editor-access";
import type {
  EditorRouteOptions,
  StudioRequestAccess,
} from "./editor-contracts";
import { entityDisplayTitle } from "./entity-display-title";
import { admittedGroupDescriptor, groupMemberRow } from "./editor-groupings";
import { ownView } from "./group-notes";
import type { StudioContext } from "./studio-context";

/*
 * A collection is a type whose entries collect others. Membership people
 * choose is a group on the member: a series is the Series group, and its
 * value is the series' title. Membership the brain works out is answered by
 * the plugin that owns the type, such as topics. Either way Studio reads the
 * members at the viewer's visibility and only of types they can read.
 */

/** What reading a collection's members needs from the request. */
export interface CollectionScope {
  context: StudioContext;
  access: StudioRequestAccess;
  entityDisplay: StudioEntityDisplayMap | undefined;
  getDefinitions: EditorRouteOptions["getGroupingDefinitions"];
}

/** How many entries a collection holds, and that count in words. */
export interface MemberCount {
  count: number;
  /** "12 posts"; "entries" when the members are of more than one type. */
  label: string;
}

type MemberRequest = z.output<typeof collectionMembersContract.schema>;
type MemberPage = NonNullable<MemberRequest["page"]>;
type Members = z.output<
  typeof collectionMembersContract.response
>["collections"][number]["members"];

interface Answer {
  counts: Map<string, number>;
  members: Members;
}

function isMemberGroup(context: StudioContext, entityType: string): boolean {
  return (
    context.entityService.getEntityTypeConfig(entityType).memberGroup !==
    undefined
  );
}

/** The types whose entries collect others, from their registrations and plugins. */
export async function collectionTypes(
  context: StudioContext,
): Promise<Set<string>> {
  const registered = context.entityService.getEntityTypes();
  const answered = await context.messaging.gather(collectionTypesContract, {});
  const owned = new Set(
    answered.status === "answered"
      ? answered.answers.flatMap((answer) => answer.types)
      : [],
  );
  return new Set(
    registered.filter(
      (type) => isMemberGroup(context, type) || owned.has(type),
    ),
  );
}

function memberLabel(
  scope: CollectionScope,
  count: number,
  types: readonly string[],
): string {
  const [only, ...others] = [...new Set(types)];
  const labels =
    only !== undefined && others.length === 0
      ? entityTypeLabels(only, scope.entityDisplay?.[only])
      : { label: "Entry", pluralLabel: "Entries" };
  const singular = labels.label.toLowerCase();
  const plural = labels.pluralLabel.toLowerCase();
  if (count === 0) return `No ${plural}`;
  return `${count} ${count === 1 ? singular : plural}`;
}

function memberCount(
  scope: CollectionScope,
  count: number,
  types: readonly string[],
): MemberCount {
  return { count, label: memberLabel(scope, count, types) };
}

function answeredCount(
  scope: CollectionScope,
  counts: ReadonlyMap<string, number> | undefined,
): MemberCount {
  const entries = [...(counts ?? [])].filter(([, count]) => count > 0);
  return memberCount(
    scope,
    entries.reduce((total, [, count]) => total + count, 0),
    entries.map(([type]) => type),
  );
}

/** A series' group value: its title, as its members name it. */
function groupValue(context: StudioContext, entity: BaseEntity): string {
  const title = entity.metadata["title"];
  return typeof title === "string" && title.trim()
    ? title
    : (entityDisplayTitle(context, entity) ?? entity.id);
}

/** The members a plugin answers for some collections, of readable types only. */
async function answeredMembers(
  scope: CollectionScope,
  entityType: string,
  ids: string[],
  page?: MemberPage,
): Promise<Map<string, Answer> | null> {
  const { context, access } = scope;
  // Match the types a Studio user can open. Excluding one after paging
  // would leave holes in pages and give the wrong offset for the next one.
  const visible = await visibleEntityCounts(context, access);
  const readable = new Set<string>();
  for (const type of context.entityService.getEntityTypes())
    if (
      type !== TRANSLATION_TYPE &&
      context.entities.getEffectiveFrontmatterSchema(type) &&
      (await deriveTypeCapabilities(
        context,
        type,
        visible.get(type) ?? 0,
        access,
      ))
    )
      readable.add(type);
  const answered = await context.messaging.gather(collectionMembersContract, {
    entityType,
    ids,
    visibilityScope: access.visibilityScope,
    memberTypes: [...readable],
    ...(page && { page }),
  });
  if (answered.status !== "answered") return null;
  const collections = answered.answers.flatMap((answer) => answer.collections);
  if (collections.length === 0 && answered.failures.length > 0) return null;
  return new Map(
    collections.map(({ id, counts, members }) => {
      const admitted = new Map(
        counts
          .filter((entry) => readable.has(entry.entityType))
          .map((entry) => [entry.entityType, entry.count]),
      );
      return [
        id,
        {
          counts: admitted,
          members: members.filter((member) => admitted.has(member.entityType)),
        },
      ];
    }),
  );
}

/**
 * Each listed collection's member count, or none when the type collects
 * nothing or its group cannot be read yet.
 */
export async function collectionMemberCounts(
  scope: CollectionScope,
  entityType: string,
  entities: BaseEntity[],
): Promise<Map<string, MemberCount> | null> {
  if (entities.length === 0) return null;
  const { context, access } = scope;
  if (isMemberGroup(context, entityType)) {
    const descriptor = await admittedGroupDescriptor(
      context,
      access,
      entityType,
      scope.getDefinitions,
    );
    if (!descriptor || !(await context.entityService.ensureGroupingsReady()))
      return null;
    const values = [
      ...new Set(entities.map((entity) => groupValue(context, entity))),
    ].slice(0, GROUPING_MAX_PAGE_LIMIT);
    const usage = await context.entityService.queryGroupingUsage({
      grouping: descriptor.key,
      entityTypes: descriptor.types,
      ...(await ownView(context, access)),
      values,
    });
    const counts = new Map(usage.values.map((entry) => [entry.value, entry]));
    return new Map(
      entities.map((entity) => [
        entity.id,
        memberCount(
          scope,
          counts.get(groupValue(context, entity))?.count ?? 0,
          descriptor.types,
        ),
      ]),
    );
  }
  if (!(await collectionTypes(context)).has(entityType)) return null;
  const members = await answeredMembers(
    scope,
    entityType,
    entities.map((entity) => entity.id),
  );
  if (!members) return null;
  return new Map(
    entities.map(({ id }) => [
      id,
      answeredCount(scope, members.get(id)?.counts),
    ]),
  );
}

/** An opened collection's members, most recently updated first. */
export interface CollectionMembersPage extends MemberCount {
  total: number;
  entities: ReturnType<typeof groupMemberRow>[];
}

/**
 * The members of one collection the viewer can read, or none when it is
 * not a collection or cannot be read. A failed read is distinct from an
 * empty collection, so the caller can offer a retry.
 */
export async function collectionMembersPage(
  scope: CollectionScope,
  entityType: string,
  id: string,
  pagination: MemberPage,
  signal: AbortSignal,
): Promise<CollectionMembersPage | "unavailable" | null> {
  const { context, access } = scope;
  const collects =
    isMemberGroup(context, entityType) ||
    (await collectionTypes(context)).has(entityType);
  if (!collects) return null;
  const entity = await context.entityService.getEntityRaw({
    entityType,
    id,
    ...(await ownView(context, access)),
    source: true,
    signal,
  });
  if (!entity) return null;
  if (isMemberGroup(context, entityType)) {
    const descriptor = await admittedGroupDescriptor(
      context,
      access,
      entityType,
      scope.getDefinitions,
    );
    if (!descriptor) return null;
    if (!(await context.entityService.ensureGroupingsReady()))
      return "unavailable";
    const page = await context.entityService.queryGroupingMembers({
      grouping: descriptor.key,
      entityTypes: descriptor.types,
      ...(await ownView(context, access)),
      value: groupValue(context, entity),
      q: "",
      sort: "updated-desc",
      ...pagination,
      signal,
      source: true,
    });
    return {
      ...memberCount(scope, page.total, descriptor.types),
      total: page.total,
      entities: page.entities.map((member) => groupMemberRow(context, member)),
    };
  }
  const answers = await answeredMembers(scope, entityType, [id], pagination);
  if (!answers) return "unavailable";
  const answer = answers.get(id);
  if (!answer) return { ...memberCount(scope, 0, []), total: 0, entities: [] };
  const members = await readMembers(scope, answer, signal);
  const summary = answeredCount(scope, answer.counts);
  return {
    ...summary,
    total: summary.count,
    entities: members.map((member) => groupMemberRow(context, member)),
  };
}

/** Read one batch per type at the viewer's current scope, preserving the
 * owner's cross-type order. A member may have disappeared since the answer. */
async function readMembers(
  { context, access }: CollectionScope,
  { counts, members }: Answer,
  signal: AbortSignal,
): Promise<BaseEntity[]> {
  const view = await ownView(context, access);
  const idsByType = new Map<string, string[]>();
  for (const { entityType, id } of members) {
    const ids = idsByType.get(entityType);
    if (ids) ids.push(id);
    else idsByType.set(entityType, [id]);
  }
  const batches = new Map(
    await Promise.all(
      [...idsByType].map(async ([entityType, ids]) => {
        const rows = await context.entityService.listEntities({
          entityType,
          options: { source: true, signal, filter: { ...view, ids } },
        });
        return [entityType, new Map(rows.map((row) => [row.id, row]))] as const;
      }),
    ),
  );
  return members.flatMap(({ entityType, id }) => {
    const row = batches.get(entityType)?.get(id);
    if (row) return [row];
    counts.set(entityType, (counts.get(entityType) ?? 1) - 1);
    return [];
  });
}
