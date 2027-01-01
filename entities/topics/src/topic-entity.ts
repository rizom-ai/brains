import { defineEntity, z, type EntityDefinition } from "@brains/sdk/entities";
import {
  parseMarkdownWithFrontmatter,
  storedDocumentCodec,
  withFrontmatterSchema,
} from "@brains/sdk/internal/entity-runtime";
import { topicAtproto } from "./atproto-projection";
import { topicBodyShape, withoutLegacySources } from "./lib/topic-document";
import { topicFrontmatterSchema } from "./schemas/topic";

/** A topic indexes nothing: its title and text are its document. */
const topicMetadata: z.ZodObject<Record<string, never>> = z.object({});

const storedTopic = storedDocumentCodec<
  typeof topicFrontmatterSchema,
  typeof topicMetadata
>({
  header: topicFrontmatterSchema,
  deriveMetadata: () => ({}),
  readAsWritten: true,
  shape: topicBodyShape,
  // A read is the stored document as written. A write drops the Sources
  // section old topics kept, and states a header that names no title under
  // "Unknown Topic", as the topics class wrote every topic.
  prepare: (document) => {
    const { visibility: _visibility, ...header } = document.frontmatter;
    return topicFrontmatterSchema.safeParse(header).success
      ? { ...document, content: withoutLegacySources(document.content) }
      : {
          content: document.content,
          frontmatter: { ...document.frontmatter, title: "Unknown Topic" },
        };
  },
});

/** The title a topic's header states, or none. */
function headerTitle(content: string): string | undefined {
  try {
    const title = parseMarkdownWithFrontmatter(
      content,
      topicFrontmatterSchema.partial(),
    ).metadata.title?.trim();
    return title === "" ? undefined : title;
  } catch {
    // A label is informational: a header that cannot be read leaves the
    // caller its own fallback, the id, rather than failing what it lists.
    return undefined;
  }
}

/**
 * A topic: a recurring theme derived from the brain's content. Read as its
 * stored document, as the topics class read it: its title is the header
 * every title reader takes, and metadata indexes nothing, as the class
 * indexed nothing, so a topic stored before the conversion reads at once.
 * A write keeps the header as the document states it, in its order, and
 * drops the legacy Sources section old topics kept, as the class did.
 */
export const topic: EntityDefinition<"topic", typeof topicMetadata> =
  withFrontmatterSchema(
    defineEntity({
      type: "topic",
      purpose: "A recurring theme or subject derived from the user's content.",
      classification: "content",
      metadata: topicMetadata,
      markdown: storedTopic,
      // Its metadata indexes nothing, so it names itself by its header.
      displayTitle: ({ content }) => headerTitle(content),
      config: {
        weight: 0.5,
        projectionSource: false,
        projectionSourceRole: "excluded",
      },
      atproto: topicAtproto,
    }),
    topicFrontmatterSchema,
  );
