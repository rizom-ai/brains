import {
  defineEntity,
  defineEntityPackage,
  z,
  type EntityDefinition,
  type EntityOf,
  type EntityPackageDefinition,
} from "@brains/sdk/entities";
import { withBodyTemplate } from "@brains/sdk/internal/entity-runtime";
import { methodMetadataSchema } from "./schema";
import { parseMethodSteps } from "./steps";

export const method: EntityDefinition<"method", typeof methodMetadataSchema> =
  withBodyTemplate(
    defineEntity({
      type: "method",
      purpose:
        "A reusable way to achieve an outcome, with a version and ordered steps people can follow independently.",
      metadata: methodMetadataSchema,
      config: { projectionSourceRole: "primary" },
      reader: {
        fields: [
          { key: "purpose", label: "Purpose" },
          { key: "version", label: "Version" },
          { key: "maturity", label: "Maturity" },
          { key: "steward", label: "Steward" },
          { key: "audience", label: "For" },
          { key: "timeRequired", label: "Time required" },
          { key: "outputs", label: "Outputs" },
        ],
      },
      instructions: [
        "For a method, read its full entry, including preparation and limits. Cite its title, version and maturity.",
        "A method document needs title, purpose, a quoted major.minor version and maturity (draft, pilot, ready or retired). Draft does not mean private.",
        "Number step headings consecutively (## 1. Title, ## 2. Title) with instructions under each. Use ### for subsections.",
        "A method is a reusable definition, not a playbook run. Keep completed worksheets, responses and results out of it.",
      ].join(" "),
      validatePersist: ({ content }) => {
        parseMethodSteps(content);
      },
    }),
    "## Before you start\n\n## 1. First step\n\n## How to check the outcome\n",
  );

const config: z.ZodObject<Record<string, never>> = z.object({});
export const methodPackage: EntityPackageDefinition<
  readonly [typeof method],
  readonly [],
  typeof config
> = defineEntityPackage({ id: "method", config, entities: [method] });

export default methodPackage;
export type Method = EntityOf<typeof method>;
export { methodMetadataSchema, type MethodMetadata } from "./schema";
export { methodStepsSchema, parseMethodSteps, type MethodStep } from "./steps";
