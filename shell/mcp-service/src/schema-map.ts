import { z } from "@brains/utils/zod";
import { isPlainRecord } from "@brains/utils/predicates";
import { closestName } from "@brains/utils/string-utils";
import type { ToolInputSchema } from "./types";

/** Local Zod tools and remote MCP tools use the same CLI field vocabulary. */
export interface CliToolField {
  name: string;
  boolean: boolean;
  coerce?: "number" | "json";
}

function isStructured(schema: unknown): boolean {
  if (!isPlainRecord(schema)) return false;
  if (schema["type"] === "object" || schema["type"] === "array") return true;
  const branches = schema["oneOf"] ?? schema["anyOf"];
  // Never parse JSON-looking text in a field that also accepts strings.
  return (
    Array.isArray(branches) &&
    branches.length > 0 &&
    branches.every(isStructured)
  );
}

export function jsonToolFields(
  properties: Record<string, unknown>,
): CliToolField[] {
  return Object.entries(properties).map(([name, schema]) => {
    const type = isPlainRecord(schema) ? schema["type"] : undefined;
    const field: CliToolField = { name, boolean: type === "boolean" };
    if (type === "integer" || type === "number") field.coerce = "number";
    if (isStructured(schema)) field.coerce = "json";
    return field;
  });
}

export function cliToolFields(inputSchema: ToolInputSchema): CliToolField[] {
  const schema = z.toJSONSchema(z.object(inputSchema), {
    io: "input",
    unrepresentable: "any",
  });
  return jsonToolFields(schema.properties ?? {});
}

function coerceValue(field: CliToolField, value: unknown): unknown {
  if (typeof value !== "string") return value;
  if (field.boolean) {
    if (value === "true" || value === "false") return value === "true";
    throw new Error(`${field.name} must be true or false.`);
  }
  if (field.coerce === "number") {
    if (value.trim() && Number.isFinite(Number(value))) return Number(value);
    throw new Error(`${field.name} must be a number.`);
  }
  if (field.coerce === "json") {
    try {
      return JSON.parse(value);
    } catch {
      throw new Error(`${field.name} must be valid JSON.`);
    }
  }
  return value;
}

/** Flags fill named fields first. Positional arguments fill the rest in order. */
export function mapCliFields(
  fields: readonly CliToolField[],
  args: readonly string[],
  flags: Record<string, unknown>,
  toolName?: string,
): Record<string, unknown> {
  const entries: [string, unknown][] = [];
  let position = 0;
  for (const field of fields) {
    const value = Object.hasOwn(flags, field.name)
      ? flags[field.name]
      : args[position++];
    if (value !== undefined)
      entries.push([field.name, coerceValue(field, value)]);
    else if (toolName === "system_search" && field.name === "scope") {
      // Only the CLI has a short form. MCP and model calls still require scope.
      entries.push([field.name, { kind: "all" }]);
    }
  }
  return Object.fromEntries(entries);
}

export function mapArgsToInput(
  inputSchema: ToolInputSchema,
  args: string[],
  flags: Record<string, unknown>,
  toolName?: string,
): Record<string, unknown> {
  const result = mapCliFields(
    cliToolFields(inputSchema),
    args,
    flags,
    toolName,
  );
  for (const [name, schema] of Object.entries(inputSchema)) {
    if (Object.hasOwn(result, name)) continue;
    const parsed = z.safeParse(schema, undefined);
    if (parsed.success && parsed.data !== undefined) result[name] = parsed.data;
  }
  return result;
}

/** The input field the CLI's `--preview` flag selects the preview of. */
const PREVIEW_FIELD = "environment";

function unknownFlag(
  command: string,
  flag: string,
  detail: string,
): { error: string } {
  return {
    error: `Unknown flag --${flag} for \`brain ${command}\`${detail} Run \`brain ${command} --help\` for the flags it accepts.`,
  };
}

/** Why a flag cannot set the field it names, if it cannot. */
function flagProblem(
  command: string,
  fields: ReadonlyMap<string, CliToolField>,
  name: string,
  value: unknown,
): { error: string } | undefined {
  const field = fields.get(name);
  if (!field) {
    const suggestion = closestName(name, [...fields.keys()]);
    return unknownFlag(
      command,
      name,
      suggestion ? `. Did you mean --${suggestion}?` : ".",
    );
  }
  if (
    field.boolean &&
    typeof value === "string" &&
    !/^(true|false)$/.test(value)
  ) {
    return {
      error: `--${name} is a switch and takes no value, but got "${value}". Put it after \`brain ${command}\`'s arguments, or write --${name}=true.`,
    };
  }
  if (!field.boolean && value === true) {
    return {
      error: `--${name} needs a value: \`brain ${command} --${name} <value>\`.`,
    };
  }
  return undefined;
}

/**
 * Check a brain command's flags against its tool's input fields, before
 * `mapArgsToInput` sets each field from the flag of the same name.
 *
 * - `--<field> <value>` sets a field; a switch takes `--<field>` alone.
 * - `--preview` names no field (unless the tool has one by that name): it
 *   asks for the preview of the tool's `environment`, as `brain build
 *   preview` does, and is refused by a tool without one.
 * - Any other flag is refused, suggesting the nearest field.
 */
export function resolveCliToolFlags(
  command: string,
  fields: readonly CliToolField[],
  flags: Record<string, unknown>,
): { flags: Record<string, unknown> } | { error: string } {
  const byName = new Map(fields.map((field) => [field.name, field]));
  const previewAsEnvironment =
    flags["preview"] === true && !byName.has("preview");
  if (previewAsEnvironment && !byName.has(PREVIEW_FIELD)) {
    return unknownFlag(
      command,
      "preview",
      ": it has no environment to preview.",
    );
  }

  const entries = Object.entries(flags).filter(
    ([name]) => !(previewAsEnvironment && name === "preview"),
  );
  const problem = entries
    .map(([name, value]) => flagProblem(command, byName, name, value))
    .find((found) => found !== undefined);
  if (problem) return problem;

  const resolved = Object.fromEntries(entries);
  return {
    flags: previewAsEnvironment
      ? { ...resolved, [PREVIEW_FIELD]: "preview" }
      : resolved,
  };
}
