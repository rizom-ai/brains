import {
  generateMarkdownWithFrontmatter,
  parseMarkdownWithFrontmatter,
  parseTypedFrontmatter,
} from "@brains/sdk/internal/entity-runtime";
import type { BodyShape } from "@brains/utils/unkept-text";
import { z } from "@brains/utils/zod";
import { topicFrontmatterSchema, type TopicBody } from "../schemas/topic";
import { TOPIC_ENTITY_TYPE } from "./constants";

const anyFrontmatter = z.record(z.string(), z.unknown());

/**
 * One source as old topics listed it, `- Title (slug) [type] <id|hash>` or
 * `- [Title](type:id)`, or what they said of none.
 */
const LEGACY_SOURCE = String.raw`(?:- .+ \([^)\n]+\) \[[^\]\n]+\] <[^|\n]+\|[^>\n]+>|- \[[^\]\n]+\]\((?!https?:|mailto:)[a-z-]+:[^)\s]+\)|_No sources_)`;
const LEGACY_SOURCES = new RegExp(
  String.raw`\n*^## Sources\s*(?:${LEGACY_SOURCE}\s*)*$(?![\s\S])`,
  "mu",
);

/**
 * A topic's body without the legacy Sources section old topics closed on. A
 * section a person titled so, or wrote anything else in, is theirs.
 */
export function withoutLegacySources(body: string): string {
  return body.replace(LEGACY_SOURCES, "").trim();
}

/** What a topic's body holds that a write leaves out: its legacy sources. */
export const topicBodyShape: BodyShape = {
  isLayout: ({ under, text }) =>
    /^## Sources\s*$/u.test(text) ||
    (under.at(-1) === "Sources" &&
      new RegExp(`^${LEGACY_SOURCE}$`, "u").test(text)),
};

/**
 * A topic's document as its readers take it: its title from the header and
 * its body without the legacy Sources section. Stored content is
 * hand-editable, so a header that does not parse is a user state rather
 * than a fault: the raw document still renders, under "Unknown Topic".
 */
function parseTopicBody(
  body: string,
): TopicBody & { formatted: string; title: string } {
  if (body.startsWith("---")) {
    try {
      const frontmatter = parseTypedFrontmatter(
        TOPIC_ENTITY_TYPE,
        body,
        topicFrontmatterSchema,
      );
      const bodyText = parseMarkdownWithFrontmatter(
        body,
        anyFrontmatter,
      ).content;
      return {
        content: withoutLegacySources(bodyText),
        formatted: body,
        title: frontmatter.title,
      };
    } catch {
      // A hand-edited header that does not parse renders as written.
      return { content: body, formatted: body, title: "Unknown Topic" };
    }
  }
  return { content: body, formatted: body, title: "Unknown Topic" };
}

/** A topic's document: its title as the header, its text as the body. */
function createTopicBody(params: { title: string; content: string }): string {
  return generateMarkdownWithFrontmatter(params.content, {
    title: params.title,
  });
}

/**
 * How a topic's document is read and written, as the topics class's
 * adapter read and wrote it. A topic is read as its stored document.
 */
export const topicDocument: {
  parseTopicBody: typeof parseTopicBody;
  createTopicBody: typeof createTopicBody;
} = Object.freeze({ parseTopicBody, createTopicBody });
