import { entityStarterSchema, type EntityStarter } from "@brains/contracts";
import type { BaseEntity } from "@brains/sdk/internal/entity-runtime";
import { getErrorMessage } from "@brains/utils/error";
import { slugify, truncateSlug } from "@brains/utils/string-utils";
import { formDefinitionSchema, type FormDefinitionInput } from "./definition";
import type { FormTarget } from "./target";

/**
 * A new form a target package offers to start from in Studio: a form for
 * its own target, valid as it stands, so it saves straight away. Its id is
 * the file name its title gives, as Studio names a new entry.
 */
export interface FormStarter {
  /** Unique among the package's starters, such as "contact". */
  id: string;
  /** What the chooser calls it. */
  label: string;
  /** One line on what the form does. */
  description: string;
  definition: Omit<FormDefinitionInput, "id">;
}

/** The id Studio files a new entry under: its title as a slug. */
function idFromTitle(title: string): string {
  return truncateSlug(slugify(title), 80);
}

/**
 * A target package's starters as `form` starters: each form's fields as its
 * file holds them, its introduction one of them. Throws when one is not a
 * form for the target that the engine and the target would run.
 */
export function formEntityStarters<E extends BaseEntity>(
  starters: readonly FormStarter[],
  target: FormTarget<E>,
): EntityStarter[] {
  const ids = new Set<string>();
  return starters.map((starter) => {
    const refuse = (reason: string): never => {
      throw new Error(`Form starter "${starter.id}": ${reason}`);
    };
    if (ids.has(starter.id)) refuse("offered more than once");
    ids.add(starter.id);
    const { definition } = starter;
    if (definition.target !== target.entityType)
      refuse(
        `starts a form for "${definition.target}", but its package holds "${target.entityType}"`,
      );
    const parsed = formDefinitionSchema.safeParse({
      ...definition,
      id: idFromTitle(definition.title),
    });
    if (!parsed.success) return refuse(getErrorMessage(parsed.error));
    const refusal = target.refuse(parsed.data);
    if (refusal) refuse(refusal);
    return entityStarterSchema.parse({
      id: starter.id,
      label: starter.label,
      description: starter.description,
      fields: JSON.parse(JSON.stringify(definition)),
    });
  });
}
