export {
  entityContentFormSchema,
  entityWriteConditionSchema,
  type EntityContentForm,
  type EntityWriteCondition,
} from "@brains/contracts";

export class EntityWriteConflictError extends Error {
  constructor(entityType: string, entityId: string) {
    super(`Entity write conflict: ${entityType}/${entityId}`);
    this.name = "EntityWriteConflictError";
  }
}
