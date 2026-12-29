import type { BaseEntity } from "@brains/sdk/internal/entity-runtime";
import { decodeEntityIdPath } from "@brains/sdk/internal/entity-runtime";
import { getErrorMessage } from "@brains/utils/error";
import { parseMarkdown } from "@brains/utils/markdown-frontmatter";
import type { FormDefinition } from "./definition";
import { parseFormMarkdown } from "./form-markdown";
import type { FormEntityService } from "./records";
import type { FormRuntime } from "./service-options";
import type { FormTarget } from "./target";

/**
 * The language versions content holds for forms, by form id and language:
 * each a `translation` entry `form:<form id>:<language>`, its texts in
 * the form's shape. A brain without the translation type holds none.
 */
export async function readStoredVersions(
  entityService: FormEntityService,
): Promise<Map<string, Record<string, unknown>>> {
  const entities = await entityService
    .listEntities({
      entityType: "translation",
      options: { limit: 1000, filter: { visibilityScope: "public" } },
    })
    .catch(() => []);
  const versions = new Map<string, Record<string, unknown>>();
  for (const entity of entities) {
    const [type, form, language, ...rest] = decodeEntityIdPath(entity.id);
    if (type !== "form" || !form || !language || rest.length > 0) continue;
    versions.set(form, {
      ...versions.get(form),
      [language]: parseMarkdown(entity.content).frontmatter,
    });
  }
  return versions;
}

/** The forms content defines for this target, each as the engine runs it.
 * One its target cannot hold, or that takes a
 * built-in form's path is left out, and said so in the log. */
export async function readContentForms<E extends BaseEntity>(
  runtime: FormRuntime,
  entityService: FormEntityService,
  builtIn: {
    target: FormTarget<E>;
    /** The built-in forms, whose paths content's forms may not take. */
    builtIns: readonly { definition: FormDefinition }[];
    isBuiltIn: (id: string) => boolean;
  },
): Promise<FormDefinition[]> {
  const { target, builtIns, isBuiltIn } = builtIn;
  const entities = await entityService
    .listEntities({
      entityType: "form",
      options: {
        limit: 1000,
        filter: {
          visibilityScope: "public",
          metadata: { target: target.entityType },
        },
      },
    })
    .catch(() => {
      // A brain without the form type holds no forms in its content.
      return [];
    });
  const builtInPaths = new Set(
    builtIns.flatMap(({ definition }) => [
      definition.path,
      `${definition.path}/thanks`,
      `${definition.path}/token`,
    ]),
  );
  return entities.flatMap((entity): FormDefinition[] => {
    try {
      const definition = parseFormMarkdown(entity.id, entity.content);
      if (definition.target !== target.entityType) return [];
      const refusal = target.refuse(definition);
      if (refusal) throw new Error(refusal);
      if (
        !isBuiltIn(definition.id) &&
        [definition.path, `${definition.path}/thanks`].some((path) =>
          builtInPaths.has(path),
        )
      )
        throw new Error(`Form "${definition.id}" takes a built-in form's path`);
      return [definition];
    } catch (error) {
      // One broken form must not take the others down: it is left out,
      // and the log says which and why; the owner fixes it in content.
      runtime.logger.warn("A form in content is not served", {
        form: entity.id,
        reason: getErrorMessage(error, "invalid"),
      });
      return [];
    }
  });
}
