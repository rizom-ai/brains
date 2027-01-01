import { readMarkdownFrontmatter } from "@brains/utils/markdown-frontmatter";
import { isPlainRecord } from "@brains/utils/predicates";
import type { DeleteEntityRequest } from "./types";

/**
 * Which files an entry shows, by its text and its header. Showing a file says
 * nothing of who may read it: this only tells which entry an upload for a new
 * entry was for, and which entry an image was fetched for before images said
 * so themselves.
 */

type Address = Pick<DeleteEntityRequest, "entityType" | "id">;

/** An id as it may be written in an address, also where it is percent-encoded. */
function decoded(id: string): string[] {
  try {
    return [id, decodeURIComponent(id)];
  } catch {
    return [id];
  }
}

/** The files a text addresses, `entity://<type>/<id>`, as a picture or a link. */
function filesInText(types: readonly string[], text: string): Address[] {
  const addresses = text.matchAll(
    new RegExp(`entity://(${types.join("|")})/([^)\\n]{1,512})(\\)?)`, "g"),
  );
  return [...addresses].flatMap(([, entityType = "", rest = "", closed]) => {
    // A title may follow the address; an id may hold a space.
    const first = rest.split(/[\s"'<>\]]/, 1)[0] ?? rest;
    return (closed ? [first, rest] : [first])
      .flatMap(decoded)
      .map((id) => ({ entityType, id }));
  });
}

/** The ids a field holds: one, a list of them, or records that have one. */
function idsIn(value: unknown): string[] {
  if (typeof value === "string") return [value];
  if (Array.isArray(value)) return value.flatMap(idsIn);
  return isPlainRecord(value) ? idsIn(value["id"]) : [];
}

/**
 * The files the fields of an entry name, at any depth, by what the fields
 * are called: `coverImageId` names an image, `documents` and `documentIds`
 * name documents.
 */
function filesInFields(types: readonly string[], value: unknown): Address[] {
  if (Array.isArray(value))
    return value.flatMap((item) => filesInFields(types, item));
  if (!isPlainRecord(value)) return [];
  return Object.entries(value).flatMap(([field, held]) => {
    const name = field.toLowerCase();
    const entityType = types.find((type) =>
      ["", "s", "id", "ids"].some((end) => name.endsWith(type + end)),
    );
    return [
      ...(entityType ? idsIn(held).map((id) => ({ entityType, id })) : []),
      ...filesInFields(types, held),
    ];
  });
}

/** The fields in the header of a stored text. */
export function headerOf(content: string): Record<string, unknown> {
  try {
    const { data } = readMarkdownFrontmatter(content);
    return isPlainRecord(data) ? data : {};
  } catch {
    // A header nothing can read names nothing for its readers either.
    return {};
  }
}

/** The files of these types that an entry shows, in its text or its fields. */
export function filesShownBy(
  types: readonly string[],
  { content, metadata }: { content: string; metadata: Record<string, unknown> },
): Address[] {
  return types.length === 0
    ? []
    : [
        ...filesInText(types, content),
        ...filesInFields(types, metadata),
        ...filesInFields(types, headerOf(content)),
      ];
}
