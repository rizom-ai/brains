import type { z } from "@brains/utils/zod";
import type { BaseEntity } from "@brains/entity-service";

/**
 * What a first-party service reads of a registered entity type: its
 * shape, its body fields and a template's fields.
 *
 * Tracked in docs/legacy-code-inventory.json (first-party-service-runtime).
 */

/**
 * Fields a type's stored form keeps in its body, though they are fields and
 * not writing: how an editor presents them, and how they are read from and
 * written into a stored document by the type's own codec.
 */
export interface StoredBodyFields {
  readonly schema: z.ZodObject<z.ZodRawShape>;
  /** Their values in a stored document; a field it does not hold is left out. */
  read(document: string): Record<string, unknown>;
  /**
   * The stored document with these values in its body, written as the type
   * writes it: everything else it holds as it was. A value left undefined
   * removes its field.
   */
  write(document: string, values: Record<string, unknown>): string;
}

/**
 * A template's content as fields: what an editor presents, read from the
 * text the template stores and written back as the template writes it.
 */
export interface TemplateFields {
  readonly schema: z.ZodObject<z.ZodRawShape>;
  /** The content a stored text holds. Throws when it does not fit. */
  read(text: string): Record<string, unknown>;
  /**
   * The text the template stores for content, its defaults filled in.
   * Throws when the content does not fit, or would not read back as it is.
   */
  write(content: Record<string, unknown>): string;
}

/** What a registered entity type looks like to a package that renders it. */
export interface ServiceEntityShapes {
  /** Every registered entity type. */
  types(): string[];
  /** The type's frontmatter schema with every extension; none when unknown. */
  frontmatterSchema(type: string): z.ZodObject<z.ZodRawShape> | undefined;
  /** Whether the type keeps one record; false when unknown. */
  isSingleton(type: string): boolean;
  /** The body a new record of the type starts with; empty when unknown. */
  bodyTemplate(type: string): string;
  /**
   * The extension the type's files take in the form the store writes:
   * `.yaml` for a YAML type once it writes the next form, else `.md`.
   */
  fileExtension(type: string): ".md" | ".yaml";
  /** Whether the type's records have a body; true when unknown. */
  hasBody(type: string): boolean;
  /**
   * Whether the type's records carry a cover image, in `coverImageId`;
   * false when unknown.
   */
  hasCoverImage(type: string): boolean;
  /**
   * Whether the type's own frontmatter declares a field as a list of names,
   * as a group's member does, rather than having one a group added to it;
   * false when unknown.
   */
  declaresNameList(type: string, field: string): boolean;
  /** Whether a frontmatter write carries into the type's metadata. */
  metadataFromFrontmatter(type: string): boolean;
  /**
   * The fields the type's stored form keeps in its body that an editor
   * edits beside its header; none when it presents none.
   */
  bodyFields(type: string): StoredBodyFields | undefined;
  /**
   * How the type names the folders above a record, from the record; none
   * when the type names none.
   */
  folderTitles(
    type: string,
  ):
    | ((entity: { readonly content: string }) => Array<string | undefined>)
    | undefined;
  /** Whether the type contributes groupings, by the shell's own rule. */
  isGroupingContributor(type: string): boolean;
  /**
   * How a record is named to people, by the shared rule: its adapter's own
   * title, else the title its adapter reads from the content, else the one
   * its metadata holds; none when none does.
   */
  displayTitle(entity: BaseEntity): string | undefined;
}
