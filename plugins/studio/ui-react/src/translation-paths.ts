import { isRecord } from "@brains/utils/is-record";

/** A place in an entry: a field's name, a map's key, or a list position. */
export type FieldPath = ReadonlyArray<string | number>;

/**
 * Where a type keeps its translations: the field that holds them by
 * language, and for each text it translates, where that text's translation
 * sits in a language's entry.
 *
 * A source path names fields with dots. A list is followed by brackets: `[]`
 * is any item, captured by its position; `[*]` is any item, not captured;
 * `[id]` is any item, captured by its `id`. A target names where the
 * translation goes, `$1`, `$2`… standing for what was captured, in order; a
 * captured position stands for a place in a list.
 */
export interface TranslationDeclaration {
  field: string;
  paths: Record<string, string>;
}

type Step =
  | { kind: "field"; name: string }
  | { kind: "item"; capture: "position" | "none" | { key: string } };

type Capture = string | number;

function parseSource(source: string): Step[] {
  return source.split(".").flatMap((part) => {
    const [name = "", ...brackets] = part.split("[");
    return [
      ...(name ? [{ kind: "field" as const, name }] : []),
      ...brackets.map((bracket): Step => {
        const inner = bracket.replace(/\]$/u, "");
        return {
          kind: "item",
          capture:
            inner === "" ? "position" : inner === "*" ? "none" : { key: inner },
        };
      }),
    ];
  });
}

function valueAt(root: unknown, path: FieldPath): unknown {
  return path.reduce<unknown>(
    (node, segment) =>
      Array.isArray(node) && typeof segment === "number"
        ? node[segment]
        : isRecord(node) && typeof segment === "string"
          ? node[segment]
          : undefined,
    root,
  );
}

/**
 * What a path's steps capture, when the path follows them all the way
 * (`full`) or as far as it goes (`prefix`); none when it strays.
 */
function follow(
  steps: readonly Step[],
  path: FieldPath,
  root: unknown,
): Capture[] | undefined {
  if (path.length > steps.length) return undefined;
  const captures: Capture[] = [];
  for (const [index, segment] of path.entries()) {
    const step = steps[index];
    if (!step) return undefined;
    if (step.kind === "field") {
      if (segment !== step.name) return undefined;
      continue;
    }
    if (typeof segment !== "number") return undefined;
    if (step.capture === "position") captures.push(segment);
    else if (step.capture !== "none") {
      const item = valueAt(root, path.slice(0, index + 1));
      const key = isRecord(item) ? item[step.capture.key] : undefined;
      if (typeof key !== "string" || key === "") return undefined;
      captures.push(key);
    }
  }
  return captures;
}

function resolveTarget(target: string, captures: Capture[]): FieldPath {
  return target.split(".").map((segment) => {
    const match = /^\$(\d+)$/u.exec(segment);
    return match ? (captures[Number(match[1]) - 1] ?? segment) : segment;
  });
}

/** What a path is in translation: a text with its translation's place, a
 * structure leading to texts, or nothing to translate. */
export type TranslationRole =
  { kind: "text"; target: FieldPath } | { kind: "branch" } | { kind: "none" };

export function translationRole(
  declaration: TranslationDeclaration,
  path: FieldPath,
  root: unknown,
): TranslationRole {
  let branch = false;
  for (const [source, target] of Object.entries(declaration.paths)) {
    const steps = parseSource(source);
    const captures = follow(steps, path, root);
    if (!captures) continue;
    if (path.length === steps.length)
      return { kind: "text", target: resolveTarget(target, captures) };
    branch = true;
  }
  return branch ? { kind: "branch" } : { kind: "none" };
}

/** Every text an entry has to translate: where it is, what it says, and
 * where its translation goes. Empty texts have nothing to translate. */
export function translatableTexts(
  declaration: TranslationDeclaration,
  root: unknown,
): Array<{ path: FieldPath; original: string; target: FieldPath }> {
  const expand = (steps: readonly Step[], path: FieldPath): FieldPath[] => {
    const [step, ...rest] = steps;
    if (!step) return [path];
    const node = valueAt(root, path);
    if (step.kind === "field")
      return isRecord(node) ? expand(rest, [...path, step.name]) : [];
    return Array.isArray(node)
      ? node.flatMap((_, index) => expand(rest, [...path, index]))
      : [];
  };
  return Object.entries(declaration.paths).flatMap(([source, target]) => {
    const steps = parseSource(source);
    return expand(steps, []).flatMap((path) => {
      const original = valueAt(root, path);
      const captures = follow(steps, path, root);
      return isText(original) && captures
        ? [{ path, original, target: resolveTarget(target, captures) }]
        : [];
    });
  });
}

/** Whether an original is a text to translate: written, not empty. */
export function isText(value: unknown): value is string {
  return typeof value === "string" && value.trim() !== "";
}

/** The text a translation keeps at a place, if it keeps one. */
export function translationAt(entry: unknown, target: FieldPath): string {
  const value = valueAt(entry, target);
  return typeof value === "string" ? value : "";
}

function isEmpty(value: unknown): boolean {
  return (
    value === undefined ||
    (isRecord(value) && Object.keys(value).length === 0) ||
    (Array.isArray(value) && value.length === 0)
  );
}

/**
 * An entry with one text set at a place, or removed when the text is empty.
 * A place in a list that does not reach that far yet is reached through
 * empty items; what is left empty by a removal goes with it.
 */
export function withTranslation(
  entry: unknown,
  target: FieldPath,
  text: string,
): unknown {
  const [segment, ...rest] = target;
  if (segment === undefined) return text === "" ? undefined : text;
  if (typeof segment === "number") {
    const list = Array.isArray(entry) ? [...entry] : [];
    while (list.length < segment) list.push({});
    const next = withTranslation(list[segment], rest, text);
    list[segment] = next === undefined ? {} : next;
    // Trailing items left empty go; earlier ones hold their place.
    while (list.length > 0 && isEmpty(list.at(-1))) list.pop();
    return list.length === 0 ? undefined : list;
  }
  const record = isRecord(entry) ? { ...entry } : {};
  const next = withTranslation(record[segment], rest, text);
  if (isEmpty(next)) delete record[segment];
  else record[segment] = next;
  return Object.keys(record).length === 0 ? undefined : record;
}
