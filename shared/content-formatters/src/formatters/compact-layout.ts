import type { Root, RootContent } from "mdast";
import type { remark } from "remark";
import {
  RefusedTextError,
  unkeptTextMessage,
  type UnkeptText,
} from "@brains/utils/unkept-text";
import { bodyAccepts, groupAccepts } from "./body-shape";
import type { FieldMapping } from "./field-mappings";
import {
  escapeBlockMarkup,
  extractSimpleArrayItems,
  getHeadingText,
  getTextFromSection,
  getValueByPath,
  isLayoutHeading,
  isPlaceholderComment,
  knownHeadings,
  recordSchema,
  setValueByPath,
  sourceOf,
} from "./markdown-fields";

// Legacy: also reads the sectioned body layout written before 0.2.0-alpha.760; removed with stored-form-sectioned-body-layout (docs/legacy-code-inventory.json).

/** A labeled line as the compact layout writes it: `**Label:** value`. */
const LABELED_LINE = /^\*\*([^*\n]+?):\*\*[ \t]*(.*)$/su;

/** Text that would read back as a labeled line of its section. */
const LOOKS_LABELED = /^\s*[-*+] \*\*[^*\n]+:\*\*/mu;

/**
 * The compact layout of a structured body: no title line, a single-line
 * value as a labeled line, a group's one prose field as its plain text and
 * a keyed record as one heading per key.
 */
export class CompactLayout {
  private readonly mappings: FieldMapping[];
  private readonly processor: ReturnType<typeof remark>;

  constructor(mappings: FieldMapping[], processor: ReturnType<typeof remark>) {
    this.mappings = mappings;
    this.processor = processor;
  }

  renderCompact(data: unknown): string {
    const blocks: string[] = [];
    for (const mapping of this.mappings) {
      this.compactField(data, mapping, 2, blocks);
    }
    return blocks.length > 0 ? `${blocks.join("\n\n")}\n` : "";
  }

  /** One field under its own heading at `depth`. */
  private compactField(
    data: unknown,
    mapping: FieldMapping,
    depth: number,
    blocks: string[],
  ): void {
    const value = getValueByPath(data, mapping.key);
    if (value === undefined || value === null) return;
    const heading = `${"#".repeat(depth)} ${mapping.label}`;
    switch (mapping.type) {
      case "custom": {
        blocks.push(heading);
        const formatted = mapping.formatter?.(value);
        if (formatted) blocks.push(formatted);
        return;
      }
      case "string":
      case "number":
        blocks.push(heading, escapeBlockMarkup(String(value)));
        return;
      case "object":
        blocks.push(heading);
        this.compactGroup(value, mapping.children ?? [], depth + 1, blocks);
        return;
      case "record": {
        blocks.push(heading);
        const record = recordSchema.safeParse(value);
        if (!record.success) return;
        for (const [key, entry] of Object.entries(record.data)) {
          blocks.push(`${"#".repeat(depth + 1)} ${key}`);
          if (mapping.valueMappings) {
            this.compactGroup(entry, mapping.valueMappings, depth + 2, blocks);
          } else if (entry !== undefined && entry !== null) {
            blocks.push(escapeBlockMarkup(String(entry)));
          }
        }
        return;
      }
      case "array": {
        if (!Array.isArray(value)) return;
        blocks.push(heading);
        if (mapping.itemType === "object" && mapping.itemMappings) {
          const { itemTitle } = mapping;
          const fields = mapping.itemMappings.filter(
            (item) => item.key !== itemTitle,
          );
          value.forEach((item, index) => {
            const title =
              itemTitle === undefined
                ? `${mapping.itemLabel ?? mapping.label} ${index + 1}`
                : String(getValueByPath(item, itemTitle) ?? "");
            blocks.push(`${"#".repeat(depth + 1)} ${title}`);
            this.compactGroup(item, fields, depth + 2, blocks);
          });
        } else if (value.length > 0) {
          blocks.push(
            value.map((item) => `- ${this.compactListItem(item)}`).join("\n"),
          );
        }
        return;
      }
    }
  }

  /** A list item's text; a structured item has no list form and is refused. */
  private compactListItem(item: unknown): string {
    if (typeof item === "string" || typeof item === "number")
      return String(item);
    throw new Error("A list holds only text or numbers in the compact layout");
  }

  /**
   * The fields of one object under its heading: labeled lines, then its one
   * prose field as plain text (or each prose field under its own heading),
   * then its structured fields.
   */
  private compactGroup(
    data: unknown,
    mappings: readonly FieldMapping[],
    depth: number,
    blocks: string[],
  ): void {
    const present = mappings.filter((mapping) => {
      const value = getValueByPath(data, mapping.key);
      return value !== undefined && value !== null;
    });
    const text = (mapping: FieldMapping): string =>
      String(getValueByPath(data, mapping.key));
    const lines = present.filter(
      (mapping) => mapping.line === true && !text(mapping).includes("\n"),
    );
    const prose = present.filter(
      (mapping) =>
        !lines.includes(mapping) &&
        (mapping.type === "string" || mapping.type === "number"),
    );
    const structured = present.filter(
      (mapping) => !lines.includes(mapping) && !prose.includes(mapping),
    );
    if (lines.length > 0) {
      blocks.push(
        lines
          .map((mapping) => `- **${mapping.label}:** ${text(mapping)}`)
          .join("\n"),
      );
    }
    // Plain text belongs to the group's prose field only when it has no
    // other, present or not: reading it back, an empty one still claims it.
    const proseFields = mappings.filter(
      (mapping) =>
        (mapping.type === "string" || mapping.type === "number") &&
        mapping.line !== true,
    );
    const [only] = prose;
    if (
      only &&
      prose.length === 1 &&
      proseFields.length === 1 &&
      !LOOKS_LABELED.test(text(only))
    ) {
      blocks.push(escapeBlockMarkup(text(only)));
    } else {
      for (const mapping of prose)
        this.compactField(data, mapping, depth, blocks);
    }
    for (const mapping of structured) {
      this.compactField(data, mapping, depth, blocks);
    }
  }

  /** Set while a sectioned file is read: its unknown sections are ignored. */
  private ignoringUnknownSections = false;

  /**
   * The title line a document in the sectioned layout opens on, as written
   * or underlined by a hand edit; a compact document never has one.
   */
  private titleLine(tree: Root): RootContent | undefined {
    const first = tree.children.find((node) => !isPlaceholderComment(node));
    return first?.type === "heading" && first.depth === 1 ? first : undefined;
  }

  readCompact(markdown: string, strict = false): Record<string, unknown> {
    const tree = this.processor.parse(markdown);
    // A file in the sectioned layout reads as the sectioned reader read it:
    // a heading the type does not name is ignored, so no file a brain holds
    // is refused by a check it did not have. Laying it out anew is strict.
    const title = this.titleLine(tree);
    const lenient = !strict && title !== undefined;
    // The title line the sectioned layout wrote is read past; anything else
    // above the first section would be lost on the next write.
    const lead = this.leadNodes(
      tree.children,
      2,
      markdown,
      this.mappings,
    ).filter((node) => node !== title && !isPlaceholderComment(node));
    if (lead.length > 0) {
      throw new RefusedTextError([
        unkeptTextMessage(
          { under: [], text: sourceOf(lead, markdown) },
          bodyAccepts(this.mappings),
        ),
      ]);
    }
    this.ignoringUnknownSections = lenient;
    try {
      return this.readGroup(tree.children, this.mappings, 2, markdown);
    } finally {
      this.ignoringUnknownSections = false;
    }
  }

  /**
   * The heading with a single # that closes the sections above it, where a
   * body has one: what hides the sections under it from its reader.
   */
  closingHeading(markdown: string): UnkeptText | undefined {
    const headings = this.processor
      .parse(markdown)
      .children.filter((node) => node.type === "heading");
    const at = headings.findIndex(
      (node, index) => index > 0 && node.depth === 1,
    );
    const closing = headings[at];
    const above = headings
      .slice(0, at)
      .filter((node) => node.depth === 2)
      .at(-1);
    return closing && above
      ? {
          under: [getHeadingText(above).trim()],
          text: sourceOf([closing], markdown),
        }
      : undefined;
  }

  /**
   * The nodes before the first layout heading of `depth` or shallower;
   * `mappings` name the labels a hand edit may underline at `depth`.
   */
  private leadNodes(
    nodes: readonly RootContent[],
    depth: number,
    source: string,
    mappings: readonly FieldMapping[] = [],
  ): RootContent[] {
    const known = knownHeadings(mappings, depth);
    const first = nodes.findIndex(
      (node) => isLayoutHeading(node, source, known) && node.depth <= depth,
    );
    return first === -1 ? [...nodes] : nodes.slice(0, first);
  }

  /**
   * Subsections at `depth`, keyed by heading text as written, in order;
   * `mappings` name the labels a hand edit may underline at `depth`.
   */
  private headedSections(
    nodes: readonly RootContent[],
    depth: number,
    source: string,
    mappings: readonly FieldMapping[] = [],
  ): { label: string; nodes: RootContent[] }[] {
    const known = knownHeadings(mappings, depth);
    const sections: { label: string; nodes: RootContent[] }[] = [];
    for (const node of nodes) {
      if (isLayoutHeading(node, source, known) && node.depth === depth) {
        sections.push({ label: getHeadingText(node).trim(), nodes: [] });
      } else if (
        isLayoutHeading(node, source) &&
        node.depth < depth &&
        sections.length > 0
      ) {
        // A shallower heading closes the scope; one above every section,
        // such as the title line, is read past.
        break;
      } else {
        sections.at(-1)?.nodes.push(node);
      }
    }
    return sections;
  }

  /**
   * One object's fields from the nodes under its heading: subsections named
   * by a field's label, labeled lines, and plain prose for its one prose
   * field. Without a `heading` it reads the document's sections, where
   * nothing sits above.
   */
  private readGroup(
    nodes: readonly RootContent[],
    mappings: readonly FieldMapping[],
    depth: number,
    source: string,
    heading?: string,
  ): Record<string, unknown> {
    const accepts = (): string =>
      heading === undefined
        ? bodyAccepts(mappings)
        : groupAccepts(heading, mappings);
    const result: Record<string, unknown> = {};
    const byLabel = new Map(
      mappings.map((mapping) => [mapping.label.toLowerCase(), mapping]),
    );
    const sections = this.headedSections(nodes, depth, source, mappings);
    const seen = new Set<string>();
    for (const section of sections) {
      const mapping = byLabel.get(section.label.toLowerCase());
      if (!mapping) {
        if (this.ignoringUnknownSections) continue;
        throw new RefusedTextError([
          `There is no section “${section.label}” here. ${accepts()}`,
        ]);
      }
      if (seen.has(mapping.key)) {
        throw new RefusedTextError([
          `Section “${section.label}” is stated twice. Write it once.`,
        ]);
      }
      seen.add(mapping.key);
      setValueByPath(
        result,
        mapping.key,
        this.readCompactField(section.nodes, mapping, depth, source),
      );
    }
    if (heading === undefined) return result;

    const lead = this.leadNodes(nodes, depth, source, mappings).filter(
      (node) => !isPlaceholderComment(node),
    );
    // Labeled lines are written as a bulleted list only: a numbered list of
    // bold labels is the text of a prose field.
    const labeled = lead.filter(
      (node) =>
        node.type === "list" &&
        node.ordered !== true &&
        node.children.length > 0 &&
        node.children.every((item) =>
          LABELED_LINE.test(sourceOf(item.children, source)),
        ),
    );
    for (const list of labeled) {
      if (list.type !== "list") continue;
      for (const item of list.children) {
        const match = LABELED_LINE.exec(sourceOf(item.children, source));
        const label = match?.[1]?.trim() ?? "";
        const mapping = byLabel.get(label.toLowerCase());
        if (mapping?.line !== true) {
          throw new RefusedTextError([
            unkeptTextMessage(
              { under: [heading], text: `- **${label}:** …` },
              accepts(),
            ),
          ]);
        }
        if (seen.has(mapping.key)) {
          throw new RefusedTextError([
            `“${label}” is stated twice under “${heading}”. Write it once.`,
          ]);
        }
        seen.add(mapping.key);
        const value = match?.[2]?.trim() ?? "";
        setValueByPath(
          result,
          mapping.key,
          mapping.type === "number" ? Number(value) : value,
        );
      }
    }
    const prose = lead.filter((node) => !labeled.includes(node));
    if (prose.length > 0) {
      const candidates = mappings.filter(
        (mapping) =>
          !seen.has(mapping.key) &&
          (mapping.type === "string" || mapping.type === "number") &&
          mapping.line !== true,
      );
      const [only] = candidates;
      if (!only || candidates.length !== 1) {
        throw new RefusedTextError([
          unkeptTextMessage(
            { under: [heading], text: sourceOf(prose, source) },
            accepts(),
          ),
        ]);
      }
      const text = getTextFromSection(prose, source);
      setValueByPath(
        result,
        only.key,
        only.type === "number" ? Number(text) : text,
      );
    }
    return result;
  }

  /** A field's value from the nodes under its heading at `depth`. */
  private readCompactField(
    nodes: readonly RootContent[],
    mapping: FieldMapping,
    depth: number,
    source: string,
  ): unknown {
    const content = [...nodes];
    switch (mapping.type) {
      case "custom":
        return mapping.parser
          ? mapping.parser(getTextFromSection(content, source))
          : getTextFromSection(content, source);
      case "string":
        return getTextFromSection(content, source);
      case "number":
        return Number(getTextFromSection(content, source));
      case "object":
        return this.readGroup(
          content,
          mapping.children ?? [],
          depth + 1,
          source,
          mapping.label,
        );
      case "record": {
        const record: Record<string, unknown> = {};
        for (const entry of this.headedSections(content, depth + 1, source)) {
          if (Object.hasOwn(record, entry.label)) {
            throw new RefusedTextError([
              `“${entry.label}” is stated twice under “${mapping.label}”. Write it once.`,
            ]);
          }
          record[entry.label] = mapping.valueMappings
            ? this.readGroup(
                entry.nodes,
                mapping.valueMappings,
                depth + 2,
                source,
                entry.label,
              )
            : getTextFromSection(entry.nodes, source);
        }
        return record;
      }
      case "array":
        if (mapping.itemType === "object" && mapping.itemMappings) {
          const { itemTitle } = mapping;
          const fields = mapping.itemMappings.filter(
            (item) => item.key !== itemTitle,
          );
          // A numbered item's heading is its place; a titled one's, its title.
          return this.headedSections(content, depth + 1, source).map(
            (item) => ({
              ...(itemTitle !== undefined && { [itemTitle]: item.label }),
              ...this.readGroup(
                item.nodes,
                fields,
                depth + 2,
                source,
                item.label,
              ),
            }),
          );
        }
        return mapping.itemType === "number"
          ? extractSimpleArrayItems(content, source).map(Number)
          : extractSimpleArrayItems(content, source, true);
    }
  }
}
