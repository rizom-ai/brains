import type { ContentFormatter } from "../types";
import { z, type ZodType } from "@brains/utils/zod";
import { remark } from "remark";
import type { Root, RootContent } from "mdast";
import { getErrorMessage } from "@brains/utils/error";
import {
  RefusedTextError,
  unkeptText,
  unkeptTextMessage,
  type BodyShape,
} from "@brains/utils/unkept-text";
import { bodyShapeOf } from "./body-shape";
import { CompactLayout } from "./compact-layout";
import type { FieldMapping, FormatterConfig } from "./field-mappings";
import {
  escapeBlockMarkup,
  extractSimpleArrayItems,
  getHeadingText,
  getTextFromSection,
  getValueByPath,
  isLayoutHeading,
  knownHeadings,
  setValueByPath,
} from "./markdown-fields";

// Legacy: also reads the sectioned body layout written before 0.2.0-alpha.760; removed with stored-form-sectioned-body-layout (docs/legacy-code-inventory.json).

export type StructuredContentSchema<T> = ZodType<T, unknown>;

/**
 * Generic formatter for structured content that uses declarative field mappings
 * to convert between structured data and human-readable markdown.
 */
export class StructuredContentFormatter<T> implements ContentFormatter<T> {
  /**
   * Markdown ↔ typed body. `parse` decodes and `format` encodes through it,
   * so a write is validated against the same schema a read is.
   */
  public readonly codec: z.ZodCodec<z.ZodString, StructuredContentSchema<T>>;
  /** What the body takes at each heading, for a write that would drop text. */
  public readonly shape: Required<BodyShape>;
  private config: FormatterConfig;
  private processor = remark();

  private readonly compact: CompactLayout;

  constructor(schema: StructuredContentSchema<T>, config: FormatterConfig) {
    this.config = config;
    this.shape = bodyShapeOf(config.title, config.mappings);
    this.compact = new CompactLayout(config.mappings, this.processor);
    this.codec = z.codec(z.string(), schema, {
      decode: (markdown) => this.readSections(markdown),
      encode: (data) => this.render(data),
    });
  }

  /**
   * Get section labels from the formatter configuration.
   * Returns a record mapping field keys to their heading labels.
   */
  public getLabels(): Record<string, string> {
    const labels: Record<string, string> = {};
    for (const mapping of this.config.mappings) {
      labels[mapping.key] = mapping.label;
    }
    return labels;
  }

  /**
   * Generate a markdown body template with section headings.
   * Produces only the ## heading skeleton from mappings — no data, no nested subheadings.
   */
  public generateBodyTemplate(): string {
    if (this.config.mappings.length === 0) return "";
    const lines: string[] = [];
    for (const mapping of this.config.mappings) {
      lines.push(
        `## ${mapping.label}`,
        "",
        `<!-- Write your ${mapping.label.toLowerCase()} here -->`,
        "",
      );
    }
    return lines.join("\n").trimEnd() + "\n";
  }

  /**
   * Format structured data into human-readable markdown
   */
  public format(data: T): string {
    try {
      return z.encode(this.codec, data);
    } catch (error) {
      throw new Error(
        `Failed to format structured content: ${this.describeError(error)}`,
        { cause: error },
      );
    }
  }

  /**
   * A stored document as the type writes it now. A file with a heading the
   * type does not name, or with text no field holds, is refused rather than
   * written without it: it stays as written, for its author to settle.
   */
  public layOut(content: string): string {
    // A type that writes the sectioned layout restates nothing: its reader
    // ignores a heading it does not name, and writing would drop it.
    if (this.config.layout !== "compact") return content;
    try {
      this.compact.readCompact(content, true);
      const laidOut = this.format(this.parse(content));
      const unkept = unkeptText(content, laidOut, this.shape.isLayout);
      if (unkept.length > 0)
        throw new RefusedTextError(
          unkept.map((passage) =>
            unkeptTextMessage(passage, this.shape.accepts(passage.under)),
          ),
        );
      return laidOut;
    } catch (error) {
      throw new Error(
        `Failed to lay out structured content: ${this.describeError(error)}`,
        { cause: error },
      );
    }
  }

  /**
   * Parse human-readable markdown back to structured data
   */
  public parse(content: string): T {
    try {
      return z.decode(this.codec, content);
    } catch (error) {
      // Said for the person who wrote the text, and shown beside it.
      if (error instanceof RefusedTextError) throw error;
      const closed = this.closedBy(content);
      throw new RefusedTextError(
        [
          ...(closed === undefined ? [] : [closed]),
          `Failed to parse structured content: ${this.describeError(error)}`,
        ],
        { cause: error },
      );
    }
  }

  /**
   * Why the sections under a heading with a single # are not read, for a
   * body that has one: what a person is told whose field is not found.
   */
  public closedBy(content: string): string | undefined {
    if (this.config.layout !== "compact") return undefined;
    const closing = this.compact.closingHeading(content);
    return (
      closing && unkeptTextMessage(closing, this.shape.accepts(closing.under))
    );
  }

  /** Render already-validated data as markdown (the codec's encode side). */
  private render(data: unknown): string {
    if (this.config.layout === "compact")
      return this.compact.renderCompact(data);
    const lines: string[] = [`# ${this.config.title}`, ""];

    for (const mapping of this.config.mappings) {
      this.formatField(data, mapping, lines, 2);
    }

    return lines.join("\n");
  }

  /** Build unvalidated data from markdown sections (the codec's decode side). */
  private readSections(markdown: string): Record<string, unknown> {
    if (this.config.layout === "compact")
      return this.compact.readCompact(markdown);
    const tree = this.processor.parse(markdown);
    const sections = this.extractSections(tree, 2, markdown);
    return this.buildDataFromSections(sections, this.config.mappings, markdown);
  }

  /**
   * Summarize an error for inclusion in a wrapped error message,
   * flattening zod issues to "path: reason" pairs.
   */
  private describeError(error: unknown): string {
    if (error instanceof z.ZodError) {
      return error.issues
        .map((issue) => `${issue.path.join(".") || "(root)"}: ${issue.message}`)
        .join("; ");
    }
    return getErrorMessage(error);
  }

  /**
   * Format a field and add it to the lines array
   */
  private formatField(
    data: unknown,
    mapping: FieldMapping,
    lines: string[],
    depth: number,
  ): void {
    const heading = "#".repeat(depth) + " " + mapping.label;
    const value = getValueByPath(data, mapping.key);

    // Use custom formatter if provided
    if (mapping.type === "custom" && mapping.formatter) {
      if (value !== undefined && value !== null) {
        lines.push(heading, "");
        const formatted = mapping.formatter(value);
        if (formatted) {
          lines.push(formatted, "");
        }
      }
      return;
    }

    switch (mapping.type) {
      case "string":
      case "number":
        // Absent optional fields stay absent — emitting an empty heading
        // would round-trip them back as "".
        if (value === undefined || value === null) break;
        lines.push(heading, escapeBlockMarkup(String(value)), "");
        break;

      case "object":
        if (value === undefined || value === null) break;
        lines.push(heading);
        if (mapping.children) {
          for (const child of mapping.children) {
            this.formatField(value, child, lines, depth + 1);
          }
        }
        break;

      case "array":
        if (value === undefined || value === null) break;
        lines.push(heading, "");
        if (Array.isArray(value)) {
          if (mapping.itemType === "object" && mapping.itemMappings) {
            // Format array of objects with structure
            value.forEach((item, index) => {
              lines.push(
                `${"#".repeat(depth + 1)} ${mapping.label.slice(0, -1)} ${index + 1}`,
              );
              lines.push("");
              // Format each field of the object
              if (mapping.itemMappings) {
                for (const itemMapping of mapping.itemMappings) {
                  this.formatField(item, itemMapping, lines, depth + 2);
                }
              }
            });
          } else {
            // Format simple array items as a list
            for (const item of value) {
              const formatted = this.defaultArrayItemFormat(item);
              lines.push(`- ${formatted}`);
            }
            lines.push("");
          }
        }
        break;
    }
  }

  /**
   * Default formatter for array items
   */
  private defaultArrayItemFormat(item: unknown): string {
    if (typeof item === "string" || typeof item === "number") {
      return String(item);
    }
    return JSON.stringify(item);
  }

  /**
   * Extract sections from markdown AST by heading depth
   */
  private extractSections(
    tree: Root,
    targetDepth: number,
    source: string,
  ): Map<string, RootContent[]> {
    // A hand edit may underline a label the type names; the next write
    // states it as `## Label`.
    const known = knownHeadings(this.config.mappings, targetDepth);
    const sections = new Map<string, RootContent[]>();
    let currentSection: string | null = null;
    let currentContent: RootContent[] = [];

    for (const node of tree.children) {
      if (isLayoutHeading(node, source, known) && node.depth === targetDepth) {
        // Save previous section if exists
        if (currentSection) {
          sections.set(currentSection.toLowerCase(), currentContent);
        }

        // Start new section
        currentSection = getHeadingText(node);
        currentContent = [];
      } else if (currentSection) {
        currentContent.push(node);
      }
    }

    // Save last section
    if (currentSection) {
      sections.set(currentSection.toLowerCase(), currentContent);
    }

    return sections;
  }

  /**
   * Extract subsections from content array
   */
  private extractSubsections(
    content: RootContent[],
    targetDepth: number,
    source: string,
  ): Map<string, RootContent[]> {
    const subsections = new Map<string, RootContent[]>();
    let currentSubsection: string | null = null;
    let currentContent: RootContent[] = [];

    for (const node of content) {
      if (isLayoutHeading(node, source) && node.depth === targetDepth) {
        // Save previous subsection if exists
        if (currentSubsection) {
          subsections.set(currentSubsection.toLowerCase(), currentContent);
        }

        // Start new subsection
        currentSubsection = getHeadingText(node);
        currentContent = [];
      } else if (currentSubsection) {
        currentContent.push(node);
      }
    }

    // Save last subsection
    if (currentSubsection) {
      subsections.set(currentSubsection.toLowerCase(), currentContent);
    }

    return subsections;
  }

  /**
   * Build data object from sections based on mappings
   */
  private buildDataFromSections(
    sections: Map<string, RootContent[]>,
    mappings: FieldMapping[],
    source: string,
    depth: number = 2,
  ): Record<string, unknown> {
    const result: Record<string, unknown> = {};

    for (const mapping of mappings) {
      const section = sections.get(mapping.label.toLowerCase());

      // Handle custom parser if provided
      if (mapping.type === "custom" && mapping.parser && section) {
        const textValue = getTextFromSection(section, source);
        const value = mapping.parser(textValue);
        setValueByPath(result, mapping.key, value);
      } else if (mapping.type === "object" && mapping.children && section) {
        // Extract subsections for object type
        const subsections = this.extractSubsections(section, depth + 1, source);
        const objectValue = this.buildDataFromSections(
          subsections,
          mapping.children,
          source,
          depth + 1,
        );
        setValueByPath(result, mapping.key, objectValue);
      } else if (mapping.type === "array" && section) {
        // Extract array items
        if (mapping.itemType === "object" && mapping.itemMappings) {
          // Extract structured objects from subsections
          const items = this.extractObjectArrayItems(
            section,
            depth + 1,
            mapping.itemMappings,
            source,
          );
          setValueByPath(result, mapping.key, items);
        } else {
          // Extract simple list items
          const items = extractSimpleArrayItems(section, source);
          setValueByPath(
            result,
            mapping.key,
            mapping.itemType === "number" ? items.map(Number) : items,
          );
        }
      } else if (section) {
        // Extract text content for string/number types
        const textValue = getTextFromSection(section, source);
        const value = mapping.type === "number" ? Number(textValue) : textValue;
        setValueByPath(result, mapping.key, value);
      }
    }

    return result;
  }

  /**
   * Extract array of objects from structured subsections
   */
  private extractObjectArrayItems(
    content: RootContent[],
    targetDepth: number,
    itemMappings: FieldMapping[],
    source: string,
  ): Record<string, unknown>[] {
    const items: Record<string, unknown>[] = [];
    let currentItemContent: RootContent[] = [];
    let inItem = false;

    for (const node of content) {
      if (isLayoutHeading(node, source) && node.depth === targetDepth) {
        // Save previous item if exists
        if (inItem && currentItemContent.length > 0) {
          const subsections = this.extractSubsections(
            currentItemContent,
            targetDepth + 1,
            source,
          );
          const item = this.buildDataFromSections(
            subsections,
            itemMappings,
            source,
            targetDepth + 1,
          );
          items.push(item);
        }

        // Start new item
        currentItemContent = [];
        inItem = true;
      } else if (inItem) {
        currentItemContent.push(node);
      }
    }

    // Don't forget the last item
    if (inItem && currentItemContent.length > 0) {
      const subsections = this.extractSubsections(
        currentItemContent,
        targetDepth + 1,
        source,
      );
      const item = this.buildDataFromSections(
        subsections,
        itemMappings,
        source,
        targetDepth + 1,
      );
      items.push(item);
    }

    return items;
  }
}
