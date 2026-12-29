import { bodyFields } from "@brains/content-formatters";
import {
  askContentFrontmatterSchema,
  askContentFromRecord,
  type AskContent,
  type AskContentFrontmatter,
} from "@brains/contracts";
import { bodyFieldsCodec } from "@brains/sdk/internal/entity-runtime";
import {
  defineDataSource,
  defineEntity,
  defineEntityPackage,
  type DataSourceDefinition,
  type EntityDefinition,
  type EntityOf,
  type EntityPackageDefinition,
} from "@brains/sdk/entities";
import {
  generateMarkdown,
  headerlessDocument,
  parseMarkdown,
} from "@brains/utils/markdown-frontmatter";

/**
 * The copy the next stored form (docs/external-plugin-authoring.md, The stored format) states in
 * the body, under the introduction: the contact note and the refusal.
 */
const BODY_FIELDS = ["contactNote", "refusal"] as const;

const askContentBody = bodyFields(askContentFrontmatterSchema, BODY_FIELDS);

/**
 * The authored welcome and suggested topics public Ask surfaces share: one
 * record, its copy in frontmatter, read as metadata, and its introduction
 * as the body. Not model instructions or access policy, and kept out of
 * search embeddings.
 */
export const askContent: EntityDefinition<
  "ask-content",
  typeof askContentFrontmatterSchema
> = defineEntity({
  type: "ask-content",
  purpose:
    "Authored welcome and suggested topics shared by public Ask surfaces. Not model instructions or access policy.",
  metadata: askContentFrontmatterSchema,
  singleton: true,
  hasBody: true,
  markdown: bodyFieldsCodec({
    metadata: askContentFrontmatterSchema,
    bodyFields: BODY_FIELDS,
  }),
  config: { embeddable: false },
});

export type AskContentEntity = EntityOf<typeof askContent>;

/**
 * The public Ask copy for a page that presents the box: its title,
 * introduction, suggested questions and the heading over the published FAQs.
 * Nothing while the brain keeps none, or keeps it out of public view.
 */
export const askContentDataSource: DataSourceDefinition = defineDataSource({
  id: "content",
  name: "Ask Content DataSource",
  description:
    "The public Ask copy: title, introduction, suggested questions and FAQ heading",
  fetch: async (_query, entities) => {
    const entity = await entities.get(askContent, "ask-content");
    if (entity?.visibility !== "public") return {};
    try {
      // An ordinary read of the declared copy: its content is the
      // introduction, whatever it opens with, and its fields are metadata.
      return askContentFromRecord(entity, "body");
    } catch {
      // Malformed optional copy is omitted, never replaced with fallback prose.
      return {};
    }
  },
});

export const askContentPackage: EntityPackageDefinition<
  readonly [typeof askContent],
  readonly []
> = defineEntityPackage({
  id: "ask-content",
  entities: [askContent],
  dataSources: [askContentDataSource],
});

export default askContentPackage;

/** An Ask copy's markdown: its copy as frontmatter, its introduction below. */
export function createAskContent(
  frontmatter: AskContentFrontmatter,
  introduction = "",
): string {
  const fields = Object.fromEntries(
    Object.entries(askContentFrontmatterSchema.parse(frontmatter)).filter(
      ([, value]) => value !== undefined,
    ),
  );
  return Object.keys(fields).length > 0
    ? generateMarkdown(fields, introduction)
    : headerlessDocument(introduction);
}

/**
 * Server-side authoring parser: the Ask presentation an ask-content
 * document holds, in either stored form.
 */
export function parseAskContent(markdown: string): AskContent {
  const { frontmatter, content } = parseMarkdown(markdown);
  const read = askContentBody.read(frontmatter, content);
  // The lead is the text below the header: a body.
  return askContentFromRecord(
    { content: read.lead, metadata: read.header },
    "body",
  );
}

export { type AskContent, type AskContentFrontmatter };
