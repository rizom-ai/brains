import type {
  BaseEntity,
  EntityAdapter,
  EntityTypeConfig,
} from "@brains/entity-service";
import { parseMarkdown } from "@brains/utils/markdown-frontmatter";

/** One labeled value a reader sees, as plain text. */
export interface ReaderFact {
  readonly label: string;
  readonly value: string;
}

/**
 * What one record says to a person it is shared with, or to a reader who may
 * read it by role. It never carries undeclared metadata, references or the
 * record's id.
 */
export interface ReaderView {
  readonly title?: string;
  /** The type's declared reader fields, in order, each with a value. */
  readonly facts?: readonly ReaderFact[];
  /** The record's own Markdown body, without its frontmatter. */
  readonly body?: string;
  /** The record is its own stored file, read through a trusted handler. */
  readonly file?: true;
}

export interface ReaderViewInput {
  readonly adapter: Pick<EntityAdapter<BaseEntity>, "hasBody" | "reader">;
  readonly config: Pick<EntityTypeConfig, "classification" | "binaryStorage">;
  readonly entity: Pick<BaseEntity, "content" | "metadata">;
  /** The record's display title, resolved by the shared naming rule. */
  readonly title: string | undefined;
}

/** Whether a type's records can be read by a person they are shared with. */
export function isReadable(
  input: Pick<ReaderViewInput, "adapter" | "config">,
): boolean {
  return (
    input.config.classification !== "system" &&
    input.adapter.reader?.exclude === undefined
  );
}

/**
 * Ordinary content reads as its title and own body; a type that declares
 * reader fields adds those, and may pick its reader's body. A system type, or
 * one that declares itself excluded, never reads at all.
 */
export function readerViewOf(input: ReaderViewInput): ReaderView | undefined {
  if (!isReadable(input)) return undefined;
  const reader = input.adapter.reader;
  const title = input.title && { title: input.title };
  const facts = (reader?.fields ?? []).flatMap(({ key, label, values }) => {
    const stored = input.entity.metadata[key];
    const value =
      (typeof stored === "string" ? values?.[stored] : undefined) ??
      readerValue(stored);
    return value === undefined ? [] : [{ label, value }];
  });
  const head = { ...title, ...(facts.length > 0 && { facts }) };
  if (input.config.binaryStorage === "asset") return { ...head, file: true };
  if (input.adapter.hasBody === false) return head;
  const body = reader?.body
    ? readerBody(() => reader.body?.(input.entity.content))
    : readerBody(
        () => parseMarkdown(input.entity.content, { cache: false }).content,
      );
  return body === undefined ? head : { ...head, body };
}

/**
 * A declared field as plain text: a string, number or date as written, and a
 * list of them, or of people by name, joined. An object never reads, so a
 * field holding ids, references or nested data shows nothing.
 */
function readerValue(value: unknown): string | undefined {
  if (typeof value === "string") return value.trim() || undefined;
  if (typeof value === "number" || typeof value === "boolean")
    return String(value);
  if (value instanceof Date) return value.toISOString();
  if (!Array.isArray(value)) return undefined;
  const items = value.flatMap((item: unknown) => {
    if (typeof item === "object" && item !== null && "name" in item)
      return readerValue(item.name) ?? [];
    return typeof item === "object" ? [] : (readerValue(item) ?? []);
  });
  return items.length > 0 ? items.join(", ") : undefined;
}

/** A body whose frontmatter cannot be separated is not shown at all. */
function readerBody(read: () => string | undefined): string | undefined {
  try {
    const body = read();
    return body?.trim() ? body : undefined;
  } catch {
    return undefined;
  }
}
