import { isPlainRecord } from "@brains/utils/predicates";

type JsonSchema = Record<string, unknown>;

/** Keywords strict mode has no form for: a schema using one stays as it is. */
const UNSUPPORTED = [
  "propertyNames",
  "patternProperties",
  "allOf",
  "not",
  "if",
];

// Editor and translation hints are not constraints in a tool schema.
const EDITOR_HINTS = new Set([
  "studioColumn",
  "studioWidget",
  "translatable",
  "translationKey",
]);

// Kept as a branch of its own. Written as type: ["string", "null"], an optional
// field was filled in by the model instead of left null, at the cost of a lookup.
const nullSchema = { type: "null" };

/**
 * String formats strict mode holds output to. Another format is left out of
 * the model's schema; the tool's own schema still checks the value.
 */
const STRICT_FORMATS = new Set([
  "date-time",
  "time",
  "date",
  "duration",
  "email",
  "hostname",
  "ipv4",
  "ipv6",
  "uuid",
]);

/** Keywords whose values are schemas; every other keyword's value is data. */
const SCHEMA_LISTS = ["anyOf", "oneOf", "prefixItems"];
const SCHEMA_MAPS = ["$defs", "definitions"];

function acceptsNull(schema: unknown): boolean {
  if (!isPlainRecord(schema)) return false;
  if (schema["type"] === "null") return true;
  if (Array.isArray(schema["type"]) && schema["type"].includes("null"))
    return true;
  const branches = schema["anyOf"] ?? schema["oneOf"];
  return Array.isArray(branches) && branches.some(acceptsNull);
}

/** An object's own keys may be open: a map, or unknown keys kept. */
function isOpenObject(schema: JsonSchema): boolean {
  const additional = schema["additionalProperties"];
  return additional !== undefined && additional !== false;
}

/** The strict form of a keyword's value: a schema, schemas, or data as is. */
function strictValue(key: string, value: unknown): unknown {
  if (key === "items") return strictNode(value);
  if (SCHEMA_LISTS.includes(key)) {
    if (!Array.isArray(value)) return undefined;
    const schemas = value.map(strictNode);
    return schemas.includes(undefined) ? undefined : schemas;
  }
  if (SCHEMA_MAPS.includes(key)) {
    if (!isPlainRecord(value)) return undefined;
    const entries = Object.entries(value).map(
      ([name, schema]) => [name, strictNode(schema)] as const,
    );
    return entries.some(([, schema]) => schema === undefined)
      ? undefined
      : Object.fromEntries(entries);
  }
  return value;
}

function strictNode(schema: unknown): unknown {
  if (!isPlainRecord(schema)) return schema;
  // A schema used twice is written once and referred to; Zod wraps the
  // reference in a one-schema allOf, which says no more than the reference.
  const allOf = schema["allOf"];
  if (Array.isArray(allOf) && allOf.length === 1) {
    const { allOf: _wrapper, ...rest } = schema;
    return strictNode({ ...rest, ...allOf[0] });
  }
  // Strict mode takes a reference alone: one with keywords beside it is
  // the only branch of an anyOf, the keywords kept on the anyOf.
  const { $ref: reference, ...besides } = schema;
  if (typeof reference === "string" && Object.keys(besides).length > 0)
    return strictNode({ ...besides, anyOf: [{ $ref: reference }] });
  if (UNSUPPORTED.some((keyword) => keyword in schema)) return undefined;
  if (isOpenObject(schema)) return undefined;

  const out: JsonSchema = {};
  for (const [key, value] of Object.entries(schema)) {
    if (key === "properties" || key === "required" || EDITOR_HINTS.has(key))
      continue;
    if (key === "format" && !STRICT_FORMATS.has(String(value))) continue;
    // A discriminated union's branches exclude each other by their
    // discriminator, so anyOf says the same; strict mode only has anyOf.
    const target = key === "oneOf" ? "anyOf" : key;
    const converted = strictValue(key, value);
    if (converted === undefined) return undefined;
    out[target] = converted;
  }

  const properties = schema["properties"];
  if (schema["type"] !== "object" && !isPlainRecord(properties)) return out;
  const required = new Set(
    Array.isArray(schema["required"]) ? schema["required"] : [],
  );
  const strictProperties: JsonSchema = {};
  for (const [name, property] of Object.entries(
    isPlainRecord(properties) ? properties : {},
  )) {
    const converted = strictNode(property);
    if (converted === undefined) return undefined;
    // Strict mode lists every property: one the caller may leave out is
    // listed as accepting null, which stands for leaving it out.
    strictProperties[name] =
      required.has(name) || acceptsNull(converted)
        ? converted
        : { anyOf: [converted, nullSchema] };
  }
  return {
    ...out,
    type: "object",
    properties: strictProperties,
    required: Object.keys(strictProperties),
    additionalProperties: false,
  };
}

/**
 * A tool's input schema in the form OpenAI's strict mode holds the model to:
 * every object closed, every property listed, and one the caller may leave
 * out accepting null instead. Undefined when the schema needs a form strict
 * mode cannot express, such as a map of any keys; that tool stays as it is.
 * The tool's own schema still validates every call.
 */
export function toStrictModelSchema(
  schema: JsonSchema,
): JsonSchema | undefined {
  const strict = strictNode(schema);
  return isPlainRecord(strict) ? strict : undefined;
}

/**
 * The branches of a union a value can be: those whose constants it matches
 * and, for a closed branch, whose properties hold every key it has.
 */
function matchingBranches(
  branches: unknown[],
  value: unknown,
  root: unknown,
): unknown[] {
  if (!isPlainRecord(value)) return branches;
  return branches
    .map((branch) => resolved(branch, root))
    .filter((branch) => {
      if (!isPlainRecord(branch) || !isPlainRecord(branch["properties"]))
        return true;
      const properties = branch["properties"];
      if (
        branch["additionalProperties"] === false &&
        Object.keys(value).some((name) => !(name in properties))
      )
        return false;
      return Object.entries(properties).every(
        ([name, property]) =>
          !isPlainRecord(property) ||
          value[name] === undefined ||
          ((!("const" in property) || value[name] === property["const"]) &&
            (typeof value[name] !== "string" ||
              !Array.isArray(property["enum"]) ||
              property["enum"].includes(value[name]))),
      );
    });
}

/** A schema with the reference it is, if any, followed. */
function resolved(schema: unknown, root: unknown): unknown {
  return isPlainRecord(schema) && typeof schema["$ref"] === "string"
    ? resolved(resolveReference(schema["$ref"], root), root)
    : schema;
}

/**
 * A strict call with every null the model wrote for a left-out field
 * dropped, read against the tool's own schema: a null that field accepts
 * stays.
 */
export function dropModelNulls(
  value: unknown,
  schema: unknown,
  root: unknown = schema,
): unknown {
  if (!isPlainRecord(schema)) return value;
  const reference = schema["$ref"];
  if (typeof reference === "string")
    return dropModelNulls(value, resolveReference(reference, root), root);
  const allOf = schema["allOf"];
  if (Array.isArray(allOf) && allOf.length === 1)
    return dropModelNulls(value, allOf[0], root);
  const branches = schema["anyOf"] ?? schema["oneOf"];
  if (Array.isArray(branches)) {
    const [branch] = matchingBranches(branches, value, root);
    return branch === undefined ? value : dropModelNulls(value, branch, root);
  }
  if (Array.isArray(value))
    return value.map((item) => dropModelNulls(item, schema["items"], root));
  if (!isPlainRecord(value) || !isPlainRecord(schema["properties"]))
    return value;
  const properties = schema["properties"];
  const required = new Set(
    Array.isArray(schema["required"]) ? schema["required"] : [],
  );
  return Object.fromEntries(
    Object.entries(value).flatMap(([name, field]) => {
      const property = properties[name];
      if (field === null && !required.has(name) && !acceptsNull(property))
        return [];
      return [[name, dropModelNulls(field, property, root)]];
    }),
  );
}

/** The schema a local reference names, such as `#/definitions/x`. */
function resolveReference(reference: string, root: unknown): unknown {
  return reference
    .replace(/^#\//, "")
    .split("/")
    .reduce<unknown>(
      (node, key) => (isPlainRecord(node) ? node[key] : undefined),
      root,
    );
}
