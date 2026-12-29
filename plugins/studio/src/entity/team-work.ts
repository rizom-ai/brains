import {
  defineEntity,
  z,
  type EntityDefinition,
  type EntityDefinitionConfig,
} from "@brains/sdk/entities";
import {
  defineStateMachine,
  type StateMachine,
} from "@brains/utils/state-machine";
import { withPersistValidator } from "@brains/sdk/internal/entity-runtime";

// These records describe work. A change in a record is never permission to run it.
const title = z.string().trim().min(1).max(160);
const owner = z
  .array(z.string().regex(/^user:.+$/))
  .max(1)
  .optional()
  .meta({ studioWidget: "members" });
/*
 * What a record says of its work is its writer's to correct at any time, so
 * each status may follow any other, itself included. A step is named after
 * the status it leads to.
 */
const reviewStatuses = ["draft", "reviewed", "archived"] as const;
type ReviewStatus = (typeof reviewStatuses)[number];
export const reviewStatus: StateMachine<ReviewStatus, ReviewStatus> =
  defineStateMachine({
    name: "review",
    initial: reviewStatuses,
    states: reviewStatuses,
    steps: {
      draft: { from: reviewStatuses, to: "draft" },
      reviewed: { from: reviewStatuses, to: "reviewed" },
      archived: { from: reviewStatuses, to: "archived" },
    },
  });
const assignmentStatuses = [
  "proposed",
  "working",
  "in-review",
  "completed",
  "cancelled",
] as const;
type AssignmentStatus = (typeof assignmentStatuses)[number];
export const assignmentStatus: StateMachine<
  AssignmentStatus,
  AssignmentStatus
> = defineStateMachine({
  name: "assignment",
  initial: assignmentStatuses,
  states: assignmentStatuses,
  steps: {
    proposed: { from: assignmentStatuses, to: "proposed" },
    working: { from: assignmentStatuses, to: "working" },
    "in-review": { from: assignmentStatuses, to: "in-review" },
    completed: { from: assignmentStatuses, to: "completed" },
    cancelled: { from: assignmentStatuses, to: "cancelled" },
  },
});
const milestoneStatuses = [
  "planned",
  "active",
  "reached",
  "cancelled",
] as const;
type MilestoneStatus = (typeof milestoneStatuses)[number];
export const milestoneStatus: StateMachine<MilestoneStatus, MilestoneStatus> =
  defineStateMachine({
    name: "milestone",
    initial: milestoneStatuses,
    states: milestoneStatuses,
    steps: {
      planned: { from: milestoneStatuses, to: "planned" },
      active: { from: milestoneStatuses, to: "active" },
      reached: { from: milestoneStatuses, to: "reached" },
      cancelled: { from: milestoneStatuses, to: "cancelled" },
    },
  });
type EnumOf<T extends string> = z.ZodEnum<{ [K in T]: K }>;
type Owner = z.ZodOptional<z.ZodArray<z.ZodString>>;
const review: z.ZodObject<{
  title: z.ZodString;
  kind: EnumOf<
    "meeting" | "retrospective" | "pulse" | "planning" | "decision" | "progress"
  >;
  status: EnumOf<ReviewStatus>;
  periodEnd: z.ZodOptional<z.ZodISODate>;
}> = z.object({
  title,
  kind: z.enum([
    "meeting",
    "retrospective",
    "pulse",
    "planning",
    "decision",
    "progress",
  ]),
  status: z.enum(reviewStatus.states),
  periodEnd: z.iso.date().optional(),
});
const assignment: z.ZodObject<{
  title: z.ZodString;
  owner: Owner;
  status: EnumOf<AssignmentStatus>;
  dueDate: z.ZodOptional<z.ZodISODate>;
}> = z.object({
  title,
  owner,
  status: z.enum(assignmentStatus.states),
  dueDate: z.iso.date().optional(),
});
const milestone: z.ZodObject<{
  title: z.ZodString;
  owner: Owner;
  target: z.ZodISODate;
  status: EnumOf<MilestoneStatus>;
}> = z.object({
  title,
  owner,
  target: z.iso.date(),
  status: z.enum(milestoneStatus.states),
});
function record<T extends string, S extends z.ZodObject>(
  type: T,
  metadata: S,
  purpose: string,
  dates?: EntityDefinitionConfig["dates"],
): EntityDefinition<T, S> {
  return withPersistValidator(
    defineEntity({
      type,
      metadata,
      purpose,
      config: {
        projectionSource: false,
        projectionSourceRole: "excluded",
        embeddable: false,
        actionPolicy: {
          create: "trusted",
          update: "trusted",
          delete: "admin",
          publish: "never",
          extract: "never",
        },
        ...(dates && { dates }),
      },
    }),
    ({ visibility }) => {
      if (visibility === "public")
        throw new z.ZodError([
          {
            code: "custom",
            path: ["visibility"],
            message: "Work records must be shared or restricted.",
          },
        ]);
    },
  );
}
export const reviewEntity: EntityDefinition<"review", typeof review> = record(
  "review",
  review,
  "A reviewed account of a meeting, plan, retrospective or team pulse. The body records evidence, conclusions and follow-up.",
);
export const assignmentEntity: EntityDefinition<
  "assignment",
  typeof assignment
> = record(
  "assignment",
  assignment,
  "A record of delegated brain work, its human coordinator and reviewed progress. Editing it does not run the brain.",
  [
    {
      field: "dueDate",
      label: "Due",
      statuses: ["proposed", "working", "in-review"],
    },
  ],
);
export const milestoneEntity: EntityDefinition<"milestone", typeof milestone> =
  record(
    "milestone",
    milestone,
    "A dated project outcome, its coordinator and acceptance criteria.",
    [{ field: "target", label: "Milestone", statuses: ["planned", "active"] }],
  );
