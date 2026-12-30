import { z } from "@brains/utils/zod";
import { publishedStatusesFor } from "./entity-read-policy";
import { withFields } from "./frontmatter-extensions";
import { generationMachine, generationState } from "./generation-machine";
import { empty } from "./generation-retention";
import { countsAsPublished } from "./published-condition";
import type { Entity } from "./schema/entities";
import type { BaseEntity, EntityRegistry } from "./types";

/** What an entry states only while a generation is to write it. */
const LIFECYCLE_FIELDS = ["status", "error", "processingError"];

/** The statuses a field allows, or none for one that takes any text. */
function statusesOf(field: unknown): readonly unknown[] {
  if (field instanceof z.ZodEnum) return field.options;
  if (!(field instanceof z.ZodType)) return [];
  const inner: unknown = Reflect.get(field._zod.def, "innerType");
  return inner === undefined ? [] : statusesOf(inner);
}

/** Whether a status says nothing but where a generation is, so that no other failure is meant. */
function tellsGenerationOnly(field: z.ZodType): boolean {
  const statuses = statusesOf(field);
  return (
    statuses.length > 0 &&
    statuses.every(
      (status) => generationState({ metadata: { status } }) !== "filled",
    )
  );
}

/**
 * The status its type gives an entry that no generation is to write: a draft
 * where there are drafts, else what the type starts from, which may be none.
 */
function ownStatus(field: z.ZodType): { status: string | undefined } | null {
  if (field.safeParse("draft").success) return { status: "draft" };
  const { success, data } = field.safeParse(undefined);
  return success && (data === undefined || typeof data === "string")
    ? { status: data }
    : null;
}

/** Whether an entry of this status is one its type publishes. */
function publishes(
  registry: EntityRegistry,
  entityType: string,
  status: string | undefined,
): boolean {
  const { publish } = registry.getEntityTypeConfig(entityType);
  return (
    countsAsPublished(status, publishedStatusesFor(registry, entityType)) ||
    (status !== undefined && publish?.publishStatuses.includes(status) === true)
  );
}

/** Whether a write leaves text in an entry that a generation has yet to fill. */
export function writesUngenerated(entity: BaseEntity): boolean {
  return (
    generationMachine.can(generationState(entity), "takeOver") &&
    !empty(entity.entityType, entity.content, entity.metadata)
  );
}

/**
 * Whether the text in an entry is held back from everyone: it is public, and
 * the status of the generation that was to write it stayed, since without it
 * everyone could read what somebody wrote there instead. It goes once the
 * entry is saved for fewer people, and stays gone when it is made public again.
 */
export function heldFromPublic(
  entity: BaseEntity,
  frontmatterSchema: z.ZodObject<z.ZodRawShape> | undefined,
): boolean {
  const field: unknown = frontmatterSchema?.shape["status"];
  return (
    entity.visibility === "public" &&
    field instanceof z.ZodType &&
    tellsGenerationOnly(field) &&
    writesUngenerated(entity)
  );
}

/**
 * The entry as somebody's own, once they wrote in what a generation was to
 * write: without the status of a generation and why it failed. It goes for
 * an entry that held nothing until then, and for any entry whose status can
 * only be a generation's; `failed` on another is a publication's, or says that
 * the text given does not fit. An entry everyone may read keeps its status where
 * losing it would publish it: whoever it is saved for decides, not who could
 * read it before.
 */
export function takenOver<T extends BaseEntity>(
  registry: EntityRegistry,
  entity: T,
  stored: Pick<Entity, "content" | "metadata">,
): T {
  const { entityType, metadata, visibility } = entity;
  const { frontmatterSchema } = registry.getAdapter(entityType);
  const field: unknown = frontmatterSchema?.shape["status"];
  if (
    !(field instanceof z.ZodType) ||
    // A write that settles the status itself says what became of the entry.
    stored.metadata["status"] !== metadata["status"] ||
    (!empty(entityType, stored.content, stored.metadata) &&
      !tellsGenerationOnly(field))
  )
    return entity;
  const own = ownStatus(field);
  if (!own) return entity;
  const withheld = visibility === "shared" || visibility === "restricted";
  if (
    publishes(registry, entityType, own.status) &&
    !(own.status === undefined && withheld)
  )
    return entity;
  const values = own.status === undefined ? {} : { status: own.status };
  return withFields(entity, LIFECYCLE_FIELDS, values, () => values);
}
