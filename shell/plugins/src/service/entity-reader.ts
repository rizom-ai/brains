import type {
  BaseEntity,
  EntityAdapter,
  EntityTypeConfig,
} from "@brains/entity-service";
import { parseMarkdown } from "@brains/utils/markdown-frontmatter";

/**
 * What one record says to a person it is shared with, or to a reader who may
 * read it by role. It never carries metadata, references or the record's id.
 */
export interface ReaderView {
  readonly title?: string;
  /** The record's own Markdown body, without its frontmatter. */
  readonly body?: string;
  /** The record is its own stored file, read through a trusted handler. */
  readonly file?: true;
}

export interface ReaderViewInput {
  readonly adapter: Pick<EntityAdapter<BaseEntity>, "hasBody" | "reader">;
  readonly config: Pick<EntityTypeConfig, "classification" | "binaryStorage">;
  readonly entity: Pick<BaseEntity, "content">;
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
 * Ordinary content reads as its title and own body. A system type, or one
 * that declares itself excluded, never reads at all.
 */
export function readerViewOf(input: ReaderViewInput): ReaderView | undefined {
  if (!isReadable(input)) return undefined;
  const title = input.title && { title: input.title };
  if (input.config.binaryStorage === "asset") return { ...title, file: true };
  if (input.adapter.hasBody === false) return { ...title };
  const body = ownBody(input.entity.content);
  return body === undefined ? { ...title } : { ...title, body };
}

/** A body whose frontmatter cannot be separated is not shown at all. */
function ownBody(content: string): string | undefined {
  try {
    return parseMarkdown(content, { cache: false }).content;
  } catch {
    return undefined;
  }
}
