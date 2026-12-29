import { jsonObjectSchema, type JsonObject } from "@brains/contracts";
import {
  createTemplate,
  type ComponentType,
  type Template,
} from "@brains/templates";
import type {
  ServiceSchema,
  ServiceTemplateFormatter,
  ServiceTemplateGenerationDefinition,
} from "./service-definition-contract";

/**
 * A service package's templates once their schema types are erased: what
 * formats a value as one, and the templates the runtime registers.
 */

/**
 * A template with its schema type erased: `format` and the component bound
 * to that schema, so a value is parsed before either runs.
 */
export interface ErasedServiceTemplate {
  readonly schema: ServiceSchema;
  readonly description?: string | undefined;
  readonly generation?: ServiceTemplateGenerationDefinition | undefined;
  readonly format?: ((value: unknown) => string) | undefined;
  readonly component?: ComponentType<JsonObject> | undefined;
}

export function serviceTemplateFormatter(
  formatters: ReadonlyMap<string, ErasedServiceTemplate>,
): ServiceTemplateFormatter {
  return {
    format(name, value): string {
      const format = formatters.get(name)?.format;
      if (!format) throw new Error(`No template formats as ${name}`);
      return format(value);
    },
  };
}

export function runtimeServiceTemplates(
  publicId: string,
  templates: ReadonlyMap<string, ErasedServiceTemplate>,
): Record<string, Template> {
  const result: Record<string, Template> = {};
  for (const [name, template] of templates) {
    const { format, component, generation } = template;
    if (generation && !generation.prompt.trim()) {
      throw new Error(
        `Service "${publicId}" generation template "${name}" requires a non-empty prompt`,
      );
    }
    if (generation && !format) {
      throw new Error(
        `Service "${publicId}" generation template "${name}" must format what it generates`,
      );
    }
    const base = {
      name,
      description: template.description ?? `${publicId} ${name}`,
      schema: template.schema,
      requiredPermission: "admin" as const,
      ...(format
        ? {
            formatter: {
              format,
              parse: (): never => {
                throw new Error(`Template "${name}" is format-only`);
              },
            },
            ...(generation
              ? {
                  basePrompt: generation.prompt,
                  dataSourceId: "shell:ai-content",
                  ...(generation.useKnowledgeContext !== undefined
                    ? { useKnowledgeContext: generation.useKnowledgeContext }
                    : {}),
                }
              : {}),
          }
        : {}),
    };
    result[name] = component
      ? createTemplate<JsonObject>({
          ...base,
          // The registry stores and serializes what renders, so it is held
          // to JSON; the author's schema stays on the input side, which is
          // what a generation's structured output is derived from.
          schema: template.schema.pipe(jsonObjectSchema),
          layout: { component },
        })
      : createTemplate(base);
  }
  return result;
}
