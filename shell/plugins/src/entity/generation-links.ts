import type { BaseEntity } from "@brains/entity-service";
import { parseMarkdown, updateFrontmatterField } from "@brains/utils/markdown";
import { writeOnCurrent } from "@brains/utils/write-on-current";
import { z } from "@brains/utils/zod";
import type { EntityPluginContext } from "./context";
import type { EntityGenerationLink } from "./entity-definition-contract";
import type { EntityRunAuthority } from "./entity-run-authority";

/** Checking and writing the link a generation points its target at. */

/**
 * Why a link cannot be made, checked before anything is saved: a write of the
 * target its run may not make, a target the run cannot see, or a cover on a
 * type that never declared one — the same refusal `system_update` makes.
 */
export async function generationLinkProblem(
  context: EntityPluginContext,
  link: EntityGenerationLink,
  authority: EntityRunAuthority,
): Promise<string | undefined> {
  return (
    authority.refusal(link.entityType, "update") ??
    (await linkTargetProblem(context, link, authority))
  );
}

/**
 * Why a link's target cannot hold it: one the run cannot see, a cover on a
 * type that never declared one, or a field or list a declared type's
 * metadata cannot hold. The target's action policy is not asked.
 */
export async function linkTargetProblem(
  context: EntityPluginContext,
  link: EntityGenerationLink,
  authority: EntityRunAuthority,
): Promise<string | undefined> {
  // A target the run cannot see is not there for it, so the link never
  // writes an entry its requester may not write.
  const target = await context.entityService.getEntity({
    entityType: link.entityType,
    id: link.entityId,
    visibilityScope: authority.scope(link.entityType),
  });
  if (!target) {
    return `Target entity not found: ${link.entityType}/${link.entityId}`;
  }
  if (
    "field" in link &&
    link.field === "coverImageId" &&
    context.entities.getAdapter(link.entityType)?.supportsCoverImage !== true
  ) {
    return `Entity type '${link.entityType}' doesn't support cover images`;
  }
  // A declared type's metadata is its frontmatter, so a link writes one of
  // its metadata fields; one the schema does not declare would be stored
  // where no read reaches it. Other types keep free-form frontmatter.
  if (
    context.entities.getAdapter(link.entityType)?.metadataFromFrontmatter !==
    true
  ) {
    return undefined;
  }
  const schema = context.entities.getEffectiveFrontmatterSchema(
    link.entityType,
  );
  if (!schema) return undefined;
  const linked = "field" in link ? link.field : link.list;
  // The metadata as the link would leave it, with a stand-in for the id.
  const probe = {
    ...target.metadata,
    [linked]:
      "field" in link
        ? "linked-entity"
        : appendToList(
            target.metadata[link.list],
            link,
            "linked-entity",
            listHoldsText(context, link.entityType, link.list),
          ),
  };
  let parsed: unknown;
  try {
    parsed = schema.parse(probe);
  } catch {
    return `Entity type '${link.entityType}' field '${linked}' cannot hold a link`;
  }
  return typeof parsed === "object" &&
    parsed !== null &&
    Object.hasOwn(parsed, linked)
    ? undefined
    : `Entity type '${link.entityType}' declares no metadata field '${linked}' to link into`;
}

/** A schema with its optional, nullable and defaulted wrappers off. */
function unwrapped(schema: unknown): unknown {
  return schema instanceof z.ZodOptional ||
    schema instanceof z.ZodNullable ||
    schema instanceof z.ZodDefault ||
    schema instanceof z.ZodPrefault
    ? unwrapped(schema.unwrap())
    : schema;
}

/**
 * Whether the target type's metadata declares the list as plain text: then
 * a link writes the id itself, so a flat header holds the list with no
 * codec of the type's own. Otherwise it writes `{ id }`, as it always did.
 */
function listHoldsText(
  context: EntityPluginContext,
  entityType: string,
  list: string,
): boolean {
  const entity = unwrapped(context.entities.getAdapter(entityType)?.schema);
  const metadata =
    entity instanceof z.ZodObject
      ? unwrapped(entity.shape["metadata"])
      : undefined;
  const field =
    metadata instanceof z.ZodObject
      ? unwrapped(metadata.shape[list])
      : undefined;
  const element =
    field instanceof z.ZodArray ? unwrapped(field.element) : undefined;
  return element instanceof z.ZodType && element.def.type === "string";
}

/** A list entry's id: the text itself, or an `{ id }` entry's id. */
function entryId(item: unknown): string | undefined {
  if (typeof item === "string") return item;
  return typeof item === "object" &&
    item !== null &&
    "id" in item &&
    typeof item.id === "string"
    ? item.id
    : undefined;
}

/**
 * The target's list with this entity in it and superseded entries out, in
 * order, without listing an entity twice: ids as text for a list of text,
 * `{ id }` entries otherwise.
 */
function appendToList(
  held: unknown,
  link: {
    readonly list: string;
    readonly replaces?: readonly string[] | undefined;
  },
  entityId: string,
  asText: boolean,
): string[] | { id: string }[] {
  const dropped = new Set(link.replaces ?? []);
  const kept = (Array.isArray(held) ? held : []).flatMap((item: unknown) => {
    const id = entryId(item);
    return id !== undefined && !dropped.has(id) ? [id] : [];
  });
  const ids = kept.includes(entityId) ? kept : [...kept, entityId];
  return asText ? ids : ids.map((id) => ({ id }));
}

/** Point the target at what a generation produced. */
export async function writeGenerationLink(
  context: EntityPluginContext,
  entityId: string,
  link: EntityGenerationLink,
  authority: EntityRunAuthority,
): Promise<void> {
  const outcome = await writeOnCurrent<BaseEntity>({
    // As stored, so the target is written back with its own references rather
    // than their resolved data; read as the run reads, as the check was.
    read: () =>
      context.entityService.getEntityRaw({
        entityType: link.entityType,
        id: link.entityId,
        visibilityScope: authority.scope(link.entityType),
      }),
    change: (target) => linkedTarget(context, target, entityId, link),
    write: (entity, expectedContentHash) =>
      context.entityService.updateEntity({
        entity,
        options: { expectedContentHash, carriesNoReadContent: true },
      }),
  });
  if (outcome === "gone") {
    throw new Error(
      `Cannot link ${entityId} into ${link.entityType}/${link.entityId}, which does not exist`,
    );
  }
}

/** The target with the link in it. */
function linkedTarget(
  context: EntityPluginContext,
  target: BaseEntity,
  entityId: string,
  link: EntityGenerationLink,
): BaseEntity {
  // A declared type's metadata is its frontmatter and its content is the
  // body, so the link is a metadata write. Other types keep the field in the
  // file, and their content is the file.
  const declared =
    context.entities.getAdapter(link.entityType)?.metadataFromFrontmatter ===
    true;
  const fields = declared
    ? target.metadata
    : parseMarkdown(target.content).frontmatter;
  const [field, value] =
    "field" in link
      ? [link.field, entityId]
      : [
          link.list,
          appendToList(
            fields[link.list],
            link,
            entityId,
            listHoldsText(context, link.entityType, link.list),
          ),
        ];
  return {
    ...target,
    content: declared
      ? target.content
      : updateFrontmatterField(target.content, field, value),
    // Metadata that already carries the field must agree with the file.
    metadata:
      declared || Object.hasOwn(target.metadata, field)
        ? { ...target.metadata, [field]: value }
        : target.metadata,
  };
}
