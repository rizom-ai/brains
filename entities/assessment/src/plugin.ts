import { assessmentGapsContract } from "@brains/contracts";
import {
  defineEntityPackage,
  type EntityPackageDefinition,
} from "@brains/sdk/entities";
import { serviceRuntime } from "@brains/sdk/internal/service-runtime";
import {
  defineServicePlugin,
  type ServicePackageDefinition,
} from "@brains/sdk/services";
import { z } from "@brains/utils/zod";
import { parseSwotContent } from "./lib/swot-content";
import { derivedSwot, swot } from "./swot-entity";

export const assessmentConfigSchema: z.ZodObject<
  { enableSwotDerivation: z.ZodDefault<z.ZodBoolean> },
  z.core.$strict
> = z
  .object({
    enableSwotDerivation: z
      .boolean()
      .default(true)
      .describe(
        "Derive SWOT assessments from agent and skill evidence using AI",
      ),
  })
  .strict();

export type AssessmentConfig = z.output<typeof assessmentConfigSchema>;
export type AssessmentConfigInput = z.input<typeof assessmentConfigSchema>;

/**
 * The SWOT, derived from the brain's agents and skills. A brain installs it
 * under the id its class had, swot; with derivation off it installs
 * `swotPackage`, the same type with its rule unscheduled.
 */
export const derivedSwotPackage: EntityPackageDefinition<
  readonly [typeof derivedSwot]
> = defineEntityPackage({ id: "swot", entities: [derivedSwot] });

/** The SWOT with derivation off: nothing derives it but its eval. */
export const swotPackage: EntityPackageDefinition<readonly [typeof swot]> =
  defineEntityPackage({ id: "swot", entities: [swot] });

const gapsConfigSchema: z.ZodObject<Record<string, never>> = z.object({});

/** Tells the plugins that ask what the SWOT says the brain lacks. */
export const assessmentGapsPackage: ServicePackageDefinition<
  typeof gapsConfigSchema
> = defineServicePlugin({
  id: "assessment-gaps",
  config: gapsConfigSchema,
  setup: (context): Record<never, never> => {
    const runtime = serviceRuntime(context);
    if (runtime.executionOnly) return {};
    runtime.answer(assessmentGapsContract, async ({ request }) => {
      const [stored] = await runtime.entityReads.listEntities({
        entityType: swot.type,
        options: {
          limit: 1,
          filter: { visibilityScope: request.visibilityScope },
          source: true,
        },
      });
      return {
        assessment: stored
          ? {
              entityType: swot.type,
              id: stored.id,
              gaps: parseSwotContent(
                stored.content,
              ).frontmatter.weaknesses.slice(0, 20),
            }
          : null,
      };
    });
    return {};
  },
});
