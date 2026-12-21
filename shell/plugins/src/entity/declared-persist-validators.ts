import type { EntityTypeConfig } from "@brains/entity-service";
import { z } from "@brains/utils/zod";
import type { AnyEntityDefinition } from "./entity-definition-contract";
import { recordPersistValidatorOf } from "./entity-definition-marks";
import { missingGroupingMembership } from "./grouping-placement";
import type { DeclaredEntityHost } from "./declared-entity-host";

/**
 * The checks every create and update of a declared type passes before it is
 * stored: the type's own, the id-reading one a first-party definition
 * carries, and grouping membership when the type must belong somewhere.
 */
export function registerPersistValidators(
  host: DeclaredEntityHost,
  validatePersist: AnyEntityDefinition["validatePersist"],
  entityTypeConfig: EntityTypeConfig,
): void {
  const context = host.context();
  if (validatePersist) {
    context.entities.registerPersistValidator(
      host.entityType,
      async (entity): Promise<void> => {
        await validatePersist(
          Object.freeze({
            content: entity.content,
            visibility: entity.visibility,
          }),
        );
      },
    );
  }
  const recordValidator = recordPersistValidatorOf(host.definition);
  if (recordValidator) {
    context.entities.registerPersistValidator(
      host.entityType,
      async (entity): Promise<void> => {
        await recordValidator(
          Object.freeze({
            id: entity.id,
            content: entity.content,
            visibility: entity.visibility,
          }),
        );
      },
    );
  }
  if (entityTypeConfig.requiresGroupingMembership === true) {
    context.entities.registerPersistValidator(
      host.entityType,
      async (entity): Promise<void> => {
        const issue = missingGroupingMembership(
          entity,
          context.entities.getGroupings(),
        );
        if (issue) throw new z.ZodError([issue]);
      },
    );
  }
}
