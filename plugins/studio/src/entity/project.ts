import { defineEntity, z, type EntityDefinition } from "@brains/sdk/entities";
import {
  entityGroupingSchema,
  withPersistValidator,
} from "@brains/sdk/internal/entity-runtime";
import {
  defineStateMachine,
  type StateMachine,
} from "@brains/utils/state-machine";
import { parseMarkdown } from "@brains/utils/markdown-frontmatter";
import { sha256Hex } from "@brains/utils/hash";

const projectPhases = ["planned", "active", "completed", "archived"] as const;
type ProjectPhase = (typeof projectPhases)[number];
/**
 * A project may be planned, taken up again or put away at any time, so each
 * phase may follow any other. A step is named after the phase it leads to.
 */
export const projectPhase: StateMachine<ProjectPhase, ProjectPhase> =
  defineStateMachine({
    name: "project",
    initial: projectPhases,
    states: projectPhases,
    steps: {
      planned: { from: projectPhases, to: "planned" },
      active: { from: projectPhases, to: "active" },
      completed: { from: projectPhases, to: "completed" },
      archived: { from: projectPhases, to: "archived" },
    },
  });

/** The Markdown body contains working instructions. Membership lives only on contributors. */
export const projectFields: z.ZodObject<{
  title: z.ZodString;
  goal: z.ZodString;
  carrier: z.ZodOptional<z.ZodArray<z.ZodString>>;
  carrierRequest: z.ZodOptional<z.ZodArray<z.ZodString>>;
  nextStep: z.ZodOptional<z.ZodString>;
  grouping: z.ZodString;
  value: z.ZodString;
  phase: z.ZodEnum<{ [K in ProjectPhase]: K }>;
}> = z.object({
  title: z.string().trim().min(1).max(160),
  goal: z.string().trim().min(1).max(2000),
  // Who carries the project, and who asked to. Neither is a save's to set,
  // whoever writes (`guardedFields` below): a member asks and an admin
  // decides, through Studio's carrier actions.
  carrier: z
    .array(z.string().regex(/^user:.+$/))
    .max(1)
    .optional()
    .meta({ studioWidget: "hidden" }),
  carrierRequest: z
    .array(z.string().regex(/^user:.+$/))
    .max(1)
    .optional()
    .meta({ studioWidget: "hidden" }),
  nextStep: z.string().trim().max(500).optional(),
  grouping: entityGroupingSchema.shape.key,
  // Never trim or slugify a grouping value: the Board compares exact strings.
  value: z
    .string()
    .min(1)
    .max(160)
    .refine((value) => value.trim().length > 0),
  phase: z.enum(projectPhase.states),
});

/** What only the carrier actions, and an admin's new brief, may write. */
export const PROJECT_CARRIER_FIELDS: readonly ["carrier", "carrierRequest"] = [
  "carrier",
  "carrierRequest",
];

/** The entity primary key enforces uniqueness without a visibility-blind lookup. */
export function projectId(binding: {
  grouping: string;
  value: string;
}): string {
  return `work-${sha256Hex(JSON.stringify([binding.grouping, binding.value]))}`;
}

export const projectEntity: EntityDefinition<"project", typeof projectFields> =
  withPersistValidator(
    defineEntity({
      type: "project",
      purpose:
        "A work project brief with a goal and working instructions. Its resources and cards share one exact grouping value. Not a portfolio project, which is a case study.",
      // The brief defines a binding; it is not itself a resource in every grouping.
      classification: "system",
      metadata: projectFields,
      config: {
        guardedFields: [...PROJECT_CARRIER_FIELDS],
        projectionSource: false,
        embeddable: false,
        actionPolicy: {
          create: "trusted",
          update: "trusted",
          delete: "admin",
          publish: "never",
          extract: "never",
        },
      },
    }),
    ({ id, content, visibility }) => {
      const fields = projectFields.parse(
        parseMarkdown(content, { cache: false }).frontmatter,
      );
      if (visibility === "public")
        throw new z.ZodError([
          {
            code: "custom",
            path: ["visibility"],
            message: "A work project must be shared or restricted.",
          },
        ]);
      if (id !== projectId(fields))
        throw new z.ZodError([
          {
            code: "custom",
            path: ["value"],
            message: "A project must keep its original grouping and value.",
          },
        ]);
    },
  );
