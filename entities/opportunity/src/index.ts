import {
  defineEntityPackage,
  type EntityPackageDefinition,
} from "@brains/sdk/entities";
import { opportunityCreateRoutes } from "./lib/create";
import { opportunity } from "./opportunity";
import { opportunityConfigSchema } from "./schemas/config";

/**
 * The opportunity pipeline: one entity, an opportunity, per grant,
 * fellowship, programme, call, client or partnership. New records are for
 * the configured `defaultApplicant` unless the request names another.
 */
export const opportunityPackage: EntityPackageDefinition<
  readonly [typeof opportunity],
  readonly [],
  typeof opportunityConfigSchema
> = defineEntityPackage({
  id: "opportunity",
  config: opportunityConfigSchema,
  entities: [opportunity],
  configure: ({ config }) => ({
    entities: [
      {
        entity: opportunity,
        create: opportunityCreateRoutes(opportunity, config.defaultApplicant),
      },
    ],
  }),
});

export default opportunityPackage;

export { opportunity } from "./opportunity";
export { OPPORTUNITY_INSTRUCTIONS } from "./instructions";
export {
  dueSoon,
  waitingOn,
  DUE_WINDOW_DAYS,
  type OpportunityRow,
  type DatedRow,
} from "./lib/views";
export {
  opportunitiesDueWidget,
  opportunitiesWaitingWidget,
} from "./widgets/pipeline";
export {
  opportunityKindSchema,
  opportunityStatusSchema,
  opportunityMetadataSchema,
  opportunityRuleViolations,
  OPEN_STATUSES,
  type OpportunityKind,
  type OpportunityStatus,
  type OpportunityMetadata,
  type OpportunityMetadataInput,
} from "./schemas/opportunity";
export {
  opportunityConfigSchema,
  type OpportunityConfig,
  type OpportunityConfigInput,
} from "./schemas/config";
