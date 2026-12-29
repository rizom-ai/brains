import { StructuredContentFormatter } from "@brains/content-formatters";
import type { JsonValue } from "@brains/contracts";
import type { Template } from "@brains/template-definitions";
import { z } from "@brains/utils/zod";
import type {
  ComponentType,
  RuntimeScript,
  UserPermissionLevel,
} from "@rizom/site";

// The instance's src/site-content.ts format, not the section authoring SDK.
export interface SiteContentStringFieldDefinition {
  type: "string";
  label: string;
  optional?: boolean;
}

export interface SiteContentNumberFieldDefinition {
  type: "number";
  label: string;
  optional?: boolean;
}

export interface SiteContentEnumFieldDefinition {
  type: "enum";
  label: string;
  options: [string, ...string[]] | readonly [string, ...string[]];
  optional?: boolean;
}

export interface SiteContentObjectFieldDefinition {
  type: "object";
  label: string;
  fields: Record<string, SiteContentFieldDefinition>;
  optional?: boolean;
}

export interface SiteContentArrayFieldDefinition {
  type: "array";
  label: string;
  items:
    | SiteContentStringFieldDefinition
    | SiteContentNumberFieldDefinition
    | SiteContentEnumFieldDefinition
    | SiteContentObjectFieldDefinition;
  minItems?: number;
  length?: number;
  optional?: boolean;
}

export type SiteContentFieldDefinition =
  | SiteContentStringFieldDefinition
  | SiteContentNumberFieldDefinition
  | SiteContentEnumFieldDefinition
  | SiteContentObjectFieldDefinition
  | SiteContentArrayFieldDefinition;

export interface SiteContentSectionDefinition {
  description: string;
  title: string;
  layout: ComponentType<unknown>;
  fields: Record<string, SiteContentFieldDefinition>;
  requiredPermission?: UserPermissionLevel;
  fullscreen?: boolean;
  runtimeScripts?: RuntimeScript[];
}

export interface SiteContentDefinition {
  namespace: string;
  sections: Record<string, SiteContentSectionDefinition>;
}

export interface SiteContentPluginConfig {
  definitions?: SiteContentDefinition | SiteContentDefinition[];
}

interface FormatterFieldMapping {
  key: string;
  label: string;
  type: "string" | "number" | "object" | "array" | "custom";
  children?: FormatterFieldMapping[];
  itemType?: "string" | "number" | "object";
  itemMappings?: FormatterFieldMapping[];
  formatter?: (value: unknown) => string;
  parser?: (text: string) => unknown;
}

// Every field schema this module builds produces JSON: optional fields become
// `.nullable().default(null)`, and null is a JsonPrimitive. Declaring that
// makes z.object(shape) output a JsonObject, where ZodTypeAny made it
// Record<string, unknown> and forced the result to be asserted.
function applyOptional<T extends z.ZodType<JsonValue>>(
  schema: T,
  optional?: boolean,
): z.ZodType<JsonValue> {
  return optional ? schema.nullable().default(null) : schema;
}

function buildFieldSchema(
  field: SiteContentFieldDefinition,
): z.ZodType<JsonValue> {
  switch (field.type) {
    case "string":
      return applyOptional(z.string(), field.optional);
    case "number":
      return applyOptional(z.number(), field.optional);
    case "enum":
      return applyOptional(z.enum(field.options), field.optional);
    case "object": {
      const shape: Record<string, z.ZodType<JsonValue>> = {};
      for (const [key, child] of Object.entries(field.fields)) {
        shape[key] = buildFieldSchema(child);
      }
      return applyOptional(z.object(shape), field.optional);
    }
    case "array": {
      let schema = z.array(buildArrayItemSchema(field));
      if (field.minItems !== undefined) {
        schema = schema.min(field.minItems);
      }
      if (field.length !== undefined) {
        schema = schema.length(field.length);
      }
      return applyOptional(schema, field.optional);
    }
  }
}

function buildArrayItemSchema(
  field: SiteContentArrayFieldDefinition,
): z.ZodType<JsonValue> {
  const { items } = field;
  switch (items.type) {
    case "string":
      return z.string();
    case "number":
      return z.number();
    case "enum":
      return z.enum(items.options);
    case "object": {
      const shape: Record<string, z.ZodType<JsonValue>> = {};
      for (const [key, child] of Object.entries(items.fields)) {
        shape[key] = buildFieldSchema(child);
      }
      return z.object(shape);
    }
  }
}

function buildFieldMapping(
  key: string,
  field: SiteContentFieldDefinition,
): FormatterFieldMapping {
  switch (field.type) {
    case "string":
    case "enum":
      return { key, label: field.label, type: "string" };
    case "number":
      return { key, label: field.label, type: "number" };
    case "object":
      return {
        key,
        label: field.label,
        type: "object",
        children: Object.entries(field.fields).map(([childKey, childField]) =>
          buildFieldMapping(childKey, childField),
        ),
      };
    case "array": {
      const mapping: FormatterFieldMapping = {
        key,
        label: field.label,
        type: "array",
      };

      switch (field.items.type) {
        case "string":
        case "enum":
          mapping.itemType = "string";
          return mapping;
        case "number":
          mapping.itemType = "number";
          return mapping;
        case "object":
          mapping.itemType = "object";
          mapping.itemMappings = Object.entries(field.items.fields).map(
            ([childKey, childField]) => buildFieldMapping(childKey, childField),
          );
          return mapping;
      }
    }
  }
}

export function createSiteContentTemplate(
  name: string,
  section: SiteContentDefinition["sections"][string],
): Template {
  const shape: Record<string, z.ZodType<JsonValue>> = {};
  for (const [key, field] of Object.entries(section.fields)) {
    shape[key] = buildFieldSchema(field);
  }

  const schema = z.object(shape);
  const formatter = new StructuredContentFormatter(schema, {
    title: section.title,
    mappings: Object.entries(section.fields).map(([key, field]) =>
      buildFieldMapping(key, field),
    ),
  });

  return {
    name,
    description: section.description,
    schema,
    formatter,
    requiredPermission: section.requiredPermission ?? "public",
    layout: {
      component: section.layout,
      ...(section.fullscreen !== undefined
        ? { fullscreen: section.fullscreen }
        : {}),
    },
    ...(section.runtimeScripts
      ? { runtimeScripts: section.runtimeScripts }
      : {}),
  };
}

export function createSiteContentTemplates(
  definition: SiteContentDefinition,
): Record<string, Template> {
  const templates: Record<string, Template> = {};
  for (const [sectionId, section] of Object.entries(definition.sections)) {
    templates[sectionId] = createSiteContentTemplate(sectionId, section);
  }
  return templates;
}
