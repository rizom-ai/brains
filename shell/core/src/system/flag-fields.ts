import {
  canonicalContentVisibilitySchema,
  internalFullScope,
  type BaseEntity,
} from "@brains/entity-service";
import { z } from "@brains/utils/zod";
import type { UpdateOperation } from "./entity-update-operation";
import { valueOf } from "./field-changes";
import type { SystemServices } from "./types";

type FlagServices = Pick<SystemServices, "entityRegistry" | "entityService">;

/** Whether a value names something, rather than being words of the writer's. */
type NamesOnly = (
  services: FlagServices,
  entity: BaseEntity,
  value: unknown,
) => boolean | Promise<boolean>;

/** The id of an image this brain has. Its content is not read. */
const existingImage: NamesOnly = async ({ entityService }, _entity, value) =>
  typeof value === "string" &&
  entityService.hasEntityType("image") &&
  (await entityService.getEntity({
    entityType: "image",
    id: value,
    visibilityScope: internalFullScope(
      "whether an image reference names an image; nothing of it is returned",
    ),
  })) !== null;

/** One of the values the type's own schema lists for its status. */
const listedStatus: NamesOnly = ({ entityRegistry }, entity, value) => {
  const field = entityRegistry.getEffectiveFrontmatterSchema(entity.entityType)
    ?.shape["status"];
  const schema = field && valueOf(field);
  return (
    (schema instanceof z.ZodEnum || schema instanceof z.ZodLiteral) &&
    schema.safeParse(value).success
  );
};

/**
 * The fields that say who reads an entry, where it stands or what it links
 * to, each with the check that a value of it does only that.
 */
const FLAG_FIELDS: ReadonlyMap<string, NamesOnly> = new Map([
  [
    "visibility",
    (_services, _entity, value): boolean =>
      canonicalContentVisibilitySchema.safeParse(value).success,
  ],
  [
    "groups",
    // A group's name is free text: one the entry is not kept for may be any.
    (_services, { groups = [] }, value): boolean =>
      Array.isArray(value) && value.every((name) => groups.includes(name)),
  ],
  ["status", listedStatus],
  ["coverImageId", existingImage],
  ["ogImageId", existingImage],
]);

/**
 * Whether an operation sets flags and links alone, so nothing that was read
 * can be in it. A flag's field that is given other text counts as text.
 */
export async function setsFlagsOnly(
  services: FlagServices,
  entity: BaseEntity,
  operation: UpdateOperation,
): Promise<boolean> {
  if (operation.kind !== "fields") return false;
  const flags = await Promise.all(
    Object.entries(operation.fields).map(async ([field, value]) =>
      // An emptied field holds nothing, and a yes or no is no text.
      value === null || value === undefined || typeof value === "boolean"
        ? true
        : ((await FLAG_FIELDS.get(field)?.(services, entity, value)) ?? false),
    ),
  );
  return flags.every(Boolean);
}
