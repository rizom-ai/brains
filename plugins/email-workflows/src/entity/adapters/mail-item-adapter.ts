import {
  generateMarkdownWithFrontmatter,
  parseMarkdownWithFrontmatter,
  parseTypedFrontmatter,
} from "@brains/sdk/internal/entity-runtime";
import { isPlainRecord } from "@brains/utils/predicates";
import { z } from "@brains/utils/zod";
import {
  mailItemFrontmatterSchema,
  withNestedSource,
  type MailItemEntity,
  type MailItemFrontmatter,
} from "../schemas/mail-item";

/** A stored header in either form, read with its source nested. */
const storedHeaderSchema = {
  parse: (data: unknown): MailItemFrontmatter =>
    mailItemFrontmatterSchema.parse(
      isPlainRecord(data) ? withNestedSource(data) : data,
    ),
};

const mailItemSummarySchema = z.string().min(1).max(1_000);
const frontmatterRecordSchema = z.record(z.string(), z.unknown());

/**
 * How a mail item's document is written and read: the routing fields and
 * the source in its header, the content-safe summary as its body, and the
 * routing fields and thread position as its metadata. What triage, the
 * projection and the declared type write and read with.
 */
export const mailItemAdapter: {
  createMailItemContent(
    frontmatter: MailItemFrontmatter,
    summary: string,
  ): string;
  parseMailItemContent(content: string): {
    frontmatter: MailItemFrontmatter;
    summary: string;
  };
  fromMarkdown(markdown: string): Partial<MailItemEntity>;
} = Object.freeze({
  createMailItemContent(
    frontmatter: MailItemFrontmatter,
    summary: string,
  ): string {
    return generateMarkdownWithFrontmatter(
      mailItemSummarySchema.parse(summary),
      mailItemFrontmatterSchema.parse(frontmatter),
    );
  },

  parseMailItemContent(content: string): {
    frontmatter: MailItemFrontmatter;
    summary: string;
  } {
    return {
      frontmatter: parseTypedFrontmatter(
        "mail-item",
        content,
        storedHeaderSchema,
      ),
      summary: mailItemSummarySchema.parse(
        parseMarkdownWithFrontmatter(
          content,
          frontmatterRecordSchema,
        ).content.trim(),
      ),
    };
  },

  fromMarkdown(markdown: string): Partial<MailItemEntity> {
    const { frontmatter } = mailItemAdapter.parseMailItemContent(markdown);
    return {
      content: markdown,
      entityType: "mail-item",
      metadata: {
        title: frontmatter.title,
        category: frontmatter.category,
        priority: frontmatter.priority,
        status: frontmatter.status,
        needsReply: frontmatter.needsReply,
        receivedAt: frontmatter.receivedAt,
        bulk: frontmatter.bulk ?? false,
        automated: frontmatter.automated ?? false,
        ...(frontmatter.source.threadKey
          ? { threadKey: frontmatter.source.threadKey }
          : {}),
        ...(frontmatter.source.threadOrdinal !== undefined
          ? { threadOrdinal: frontmatter.source.threadOrdinal }
          : {}),
      },
    };
  },
});
