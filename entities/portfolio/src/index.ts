import {
  defineEntityPackage,
  type EntityPackageDefinition,
} from "@brains/sdk/entities";
import { portfolioConfigSchema } from "./config";
import { caseStudyDataSource } from "./datasources/case-study-datasource";
import { caseStudy } from "./case-study";

/**
 * The portfolio owns case studies. Sites choose the public label and route.
 */
export const portfolioPackage: EntityPackageDefinition<
  readonly [typeof caseStudy],
  readonly [],
  typeof portfolioConfigSchema
> = defineEntityPackage({
  id: "portfolio",
  config: portfolioConfigSchema,
  entities: [caseStudy],
  dataSources: [caseStudyDataSource(caseStudy)],
});

export default portfolioPackage;

export { caseStudy } from "./case-study";

// Config
export {
  portfolioConfigSchema,
  type PortfolioConfig,
  type PortfolioConfigInput,
} from "./config";

// Schemas
export type {
  CaseStudy,
  CaseStudyStatus,
  CaseStudyFrontmatter,
  CaseStudyMetadata,
  CaseStudyContent,
  CaseStudyWithData,
  EnrichedCaseStudy,
} from "./schemas/case-study";
export {
  caseStudySchema,
  caseStudyStatusSchema,
  caseStudyFrontmatterSchema,
  caseStudyMetadataSchema,
  caseStudyContentSchema,
  caseStudyWithDataSchema,
  enrichedCaseStudySchema,
  templateCaseStudySchema,
} from "./schemas/case-study";

export {
  buildCaseStudyAtprotoRecord,
  caseStudyAtproto,
} from "./atproto-projection";

// Templates
export { CaseStudyListTemplate } from "./templates/case-study-list";
export { CaseStudyDetailTemplate } from "./templates/case-study-detail";
export { caseStudyGenerationTemplate } from "./templates/generation-template";

export { caseStudyGeneration } from "./handlers/generation-handler";
