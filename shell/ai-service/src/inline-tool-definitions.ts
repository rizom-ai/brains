import { isPlainRecord } from "@brains/utils/predicates";

type Schema = Record<string, unknown>;

/** Zod can extract a definition used just once (e.g. .optional().describe()).
 * Inline those in a freshly generated draft-7 tool schema. Keep actual sharing
 * and recursion, and leave non-local references and custom scopes alone. */
export function inlineToolDefinitions(root: Schema): void {
  const existing = root["definitions"];
  if (existing !== undefined && !isPlainRecord(existing)) return;
  const definitions: Schema = existing ?? {};
  const targets = new Set(Object.values(definitions));
  const uses = new Map<string, Schema | null>();
  const wrapped = new WeakSet<Schema>();
  const dates = new Map<string, Schema[]>();
  // Independently declared ISO dates can carry the same long pattern.
  // Share only the prompt representation, never the Zod validators.
  function rememberDate(node: Schema): void {
    if (
      node["type"] === "string" &&
      (node["format"] === "date" || node["format"] === "date-time") &&
      typeof node["pattern"] === "string" &&
      node["pattern"].length > 100 &&
      Object.keys(node).length === 3 &&
      !targets.has(node)
    ) {
      const key = JSON.stringify(node);
      dates.set(key, [...(dates.get(key) ?? []), node]);
    }
  }
  function visit(node: unknown, wrapper?: Schema): boolean {
    if (!isPlainRecord(node)) return true;
    if (
      "$id" in node ||
      (node !== root && "definitions" in node) ||
      "dependencies" in node ||
      "$defs" in node ||
      // Strict conversion only descends into homogeneous items. Inlining
      // beneath an opaque keyword could hide a non-strict definition.
      Array.isArray(node["items"]) ||
      "additionalItems" in node ||
      "contains" in node ||
      "then" in node ||
      "else" in node
    )
      return false;
    if (!wrapper) rememberDate(node);
    const ref = node["$ref"];
    if (typeof ref === "string") {
      const name = /^#\/definitions\/([\w-]+)$/.exec(ref)?.[1];
      if (!name) return false;
      // Strict conversion flattens a one-branch allOf. Keep the reference
      // if flattening it would replace e.g. the outer field description.
      if (wrapper) wrapped.add(node);
      const target = definitions[name];
      const collision =
        wrapper &&
        isPlainRecord(target) &&
        Object.keys(wrapper).some((key) => Object.hasOwn(target, key));
      uses.set(
        name,
        uses.has(name) || collision || Object.keys(node).length !== 1
          ? null
          : node,
      );
    }
    // Visit schema positions only. Defaults, examples and enum values are data.
    for (const key of ["properties", "definitions", "patternProperties"]) {
      const map = node[key];
      if (
        isPlainRecord(map) &&
        !Object.values(map).every((child) => visit(child))
      )
        return false;
    }
    for (const key of [
      "anyOf",
      "oneOf",
      "allOf",
      "items",
      "additionalProperties",
      "propertyNames",
      "not",
      "if",
    ]) {
      const value = node[key];
      if (Array.isArray(value)) {
        const parent = key === "allOf" && value.length === 1 ? node : undefined;
        if (!value.every((child) => visit(child, parent))) return false;
      } else if (!visit(value)) return false;
    }
    return true;
  }
  if (!visit(root)) return;
  for (const [name, use] of uses) {
    const target = definitions[name];
    if (
      !use ||
      !Object.hasOwn(definitions, name) ||
      !isPlainRecord(target) ||
      "$ref" in target
    )
      continue;
    delete use["$ref"];
    Object.assign(use, target);
    delete definitions[name];
    // Keep the type inline when allOf will merge it with outer bounds.
    if (!wrapped.has(use)) rememberDate(use);
  }
  let index = 0;
  for (const nodes of dates.values()) {
    const [first] = nodes;
    if (!first || nodes.length < 2) continue;
    const name = `__date${index++}`;
    if (Object.hasOwn(definitions, name) || uses.has(name)) continue;
    definitions[name] = { ...first };
    for (const node of nodes) {
      delete node["type"];
      delete node["format"];
      delete node["pattern"];
      node["$ref"] = `#/definitions/${name}`;
    }
  }
  if (Object.keys(definitions).length) root["definitions"] = definitions;
  else delete root["definitions"];
}
