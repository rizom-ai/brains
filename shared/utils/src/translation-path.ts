/**
 * Where a translated text sits in a language version of an entry: a field
 * name, or a list item named by its key (`{ key: "id", value: "q1" }`),
 * never by its position. Free of schemas, so an editor can use it as is.
 */
export type TranslationSegment = string | { key: string; value: string };
export type TranslationPath = readonly TranslationSegment[];

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function itemOf(
  list: unknown,
  segment: { key: string; value: string },
): Record<string, unknown> | undefined {
  return Array.isArray(list)
    ? list.find(
        (item): item is Record<string, unknown> =>
          isRecord(item) && item[segment.key] === segment.value,
      )
    : undefined;
}

/** The translated text a version holds at a path, if it holds one. */
export function textAt(
  version: unknown,
  path: TranslationPath,
): string | undefined {
  const value = path.reduce<unknown>(
    (node, segment) =>
      typeof segment === "string"
        ? isRecord(node)
          ? node[segment]
          : undefined
        : itemOf(node, segment),
    version,
  );
  return typeof value === "string" && value.trim() !== "" ? value : undefined;
}

/** An item that holds nothing but its key, or an object with nothing in it. */
function isEmpty(value: unknown, key?: string): boolean {
  if (Array.isArray(value)) return value.length === 0;
  if (!isRecord(value)) return value === undefined || value === "";
  return Object.keys(value).every((name) => name === key);
}

function written(node: unknown, path: TranslationPath, text: string): unknown {
  const [segment, ...rest] = path;
  if (segment === undefined) return text === "" ? undefined : text;
  if (typeof segment === "string") {
    const current = isRecord(node) ? node : {};
    const next = written(current[segment], rest, text);
    const { [segment]: _previous, ...others } = current;
    return isEmpty(next) ? others : { ...others, [segment]: next };
  }
  const list = Array.isArray(node) ? node : [];
  const index = list.findIndex(
    (item) => isRecord(item) && item[segment.key] === segment.value,
  );
  const item = written(
    index >= 0 ? list[index] : { [segment.key]: segment.value },
    rest,
    text,
  );
  const kept = isEmpty(item, segment.key) ? [] : [item];
  return index >= 0
    ? [...list.slice(0, index), ...kept, ...list.slice(index + 1)]
    : [...list, ...kept];
}

/**
 * The version with a text written at a path, or removed when the text is
 * empty; whatever the removal leaves empty goes too.
 */
export function withText(
  version: unknown,
  path: TranslationPath,
  text: string,
): Record<string, unknown> {
  const next = written(version, path, text);
  return isRecord(next) ? next : {};
}
