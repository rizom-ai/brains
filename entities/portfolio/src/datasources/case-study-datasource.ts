import type { JsonObject } from "@brains/contracts";
import {
  defineDataSource,
  type EntityDataSourceDefinition,
  type EntityDefinition,
  type EntityOf,
} from "@brains/sdk/entities";
import {
  caseStudyDocument,
  caseStudySections,
} from "../lib/case-study-markdown";
import {
  caseStudyFrontmatterSchema,
  caseStudyWithDataSchema,
  type CaseStudyContent,
  type CaseStudyWithData,
  type caseStudyMetadataSchema,
} from "../schemas/case-study";
import { caseStudyViewSchema } from "../templates/case-study-view";

// Re-export for convenience
export type { CaseStudyWithData };

type CaseStudyDefinition = EntityDefinition<
  "case-study",
  typeof caseStudyMetadataSchema
>;

/**
 * A project as the site reads it, as the project plugin class's data
 * source read it: its record, its content the document it is stored as,
 * its metadata the fields the class indexed, its frontmatter, its body and
 * its structured sections.
 */
function caseStudyWithData(
  entity: EntityOf<CaseStudyDefinition>,
): CaseStudyWithData {
  const { metadata } = entity;
  let structuredContent: CaseStudyContent | undefined;
  try {
    structuredContent = caseStudySections(entity.content);
  } catch {
    // A free-form body has no case study sections to read.
    structuredContent = undefined;
  }
  return caseStudyWithDataSchema.parse({
    ...entity,
    content: caseStudyDocument(entity),
    metadata: {
      title: metadata.title,
      status: metadata.status,
      ...(metadata.publishedAt !== undefined && {
        publishedAt: metadata.publishedAt,
      }),
      year: metadata.year,
      slug: metadata.slug,
      description: metadata.description,
      ...(metadata.error !== undefined && { error: metadata.error }),
    },
    frontmatter: caseStudyFrontmatterSchema.parse(metadata),
    body: entity.content,
    ...(structuredContent && { structuredContent }),
  });
}

/**
 * Fetches and transforms projects for rendering: a paged list, or one
 * project with its neighbors.
 */
export function caseStudyDataSource(
  caseStudy: CaseStudyDefinition,
): EntityDataSourceDefinition<
  CaseStudyDefinition,
  CaseStudyWithData,
  JsonObject
> {
  return defineDataSource({
    id: "entities",
    name: "Portfolio Project DataSource",
    description: "Fetches and transforms project entities for rendering",
    entity: caseStudy,
    defaultSort: [
      { field: "year", direction: "desc" },
      { field: "title", direction: "asc" },
    ],
    defaultLimit: 10,
    enableNavigation: true,
    transform: caseStudyWithData,
    list: (items, pagination, query) => ({
      caseStudies: items.map((item) => caseStudyViewSchema.parse(item)),
      pagination,
      baseUrl: query.baseUrl ?? null,
    }),
    detail: ({ item, navigation }) => ({
      caseStudy: item,
      prevCaseStudy: navigation?.prev ?? null,
      nextCaseStudy: navigation?.next ?? null,
    }),
  });
}
