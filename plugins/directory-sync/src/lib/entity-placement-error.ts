import { MAX_FILE_NAME_BYTES } from "@brains/entity-placement";

/** A historical ID cannot be exported under the current placement rules. */
export class EntityPlacementError extends Error {
  readonly entityType: string;
  readonly entityId: string;
  readonly relativePath: string;
  readonly owner: { entityType: string; id: string };

  constructor(
    entityType: string,
    entityId: string,
    relativePath: string,
    owner: { entityType: string; id: string },
    nameTooLong = false,
  ) {
    super(
      nameTooLong
        ? `its file name would be longer than the ${MAX_FILE_NAME_BYTES} bytes a disk takes. Copy the text into a new entry with a shorter name, then delete this one.`
        : `${entityType}/${entityId} cannot use ${relativePath}: invalid placement (reads as ${owner.entityType}/${owner.id})`,
    );
    this.name = "EntityPlacementError";
    this.entityType = entityType;
    this.entityId = entityId;
    this.relativePath = relativePath;
    this.owner = owner;
  }
}
