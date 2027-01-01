import { withFrontmatterSchema } from "@brains/sdk/internal/entity-runtime";
import {
  defineEntity,
  z,
  type EntityDashboardBindingContext,
  type EntityDashboardWidget,
  type EntityDefinition,
} from "@brains/sdk/entities";
import { OPPORTUNITY_INSTRUCTIONS } from "./instructions";
import {
  ACT_NOW_DAYS,
  dueSoon,
  OPEN_STATUSES,
  opportunityMetadataSchema,
  PURSUED_STATUSES,
  statusDate,
  today,
  waitingOn,
  type DatedRow,
} from "@brains/opportunity-pipeline";
import {
  opportunitiesDueWidget,
  opportunitiesWaitingWidget,
} from "./widgets/pipeline";

function widgetItems(
  rows: readonly DatedRow[],
  day: string,
): {
  items: (DatedRow & { soon: boolean })[];
} {
  return {
    items: rows.map((row) => ({
      id: row.id,
      title: row.title,
      kind: row.kind,
      status: row.status,
      applicant: row.applicant,
      date: row.date,
      overdue: row.overdue,
      soon: statusDate(row, day, ACT_NOW_DAYS)?.soon ?? false,
    })),
  };
}

async function rows(
  read: Parameters<
    Parameters<typeof opportunitiesDueWidget.bind>[1]
  >[0]["entities"],
): Promise<
  Array<{
    id: string;
    title: string;
    kind: DatedRow["kind"];
    status: DatedRow["status"];
    applicant: string;
    deadline?: string | undefined;
    decisionBy?: string | undefined;
  }>
> {
  const records = await read.list(opportunity, { limit: 1000 });
  return records.map((record) => ({ id: record.id, ...record.metadata }));
}

function pipelineWidgets(
  context: EntityDashboardBindingContext,
): EntityDashboardWidget[] {
  return [
    opportunitiesDueWidget.bind(context, async ({ entities, signal }) => {
      signal.throwIfAborted();
      const day = today();
      return widgetItems(dueSoon(await rows(entities), day), day);
    }),
    opportunitiesWaitingWidget.bind(context, async ({ entities, signal }) => {
      signal.throwIfAborted();
      const day = today();
      return widgetItems(waitingOn(await rows(entities), day), day);
    }),
  ];
}

/**
 * An opportunity: one grant, fellowship, programme, call, client or
 * partnership, and where it stands. Its frontmatter is its metadata; the
 * body holds why it fits and what happened. It is restricted, always, and a
 * passed or submitted record holds its reason or date. It records the
 * pipeline, not knowledge, so it is no projection source.
 */
export const opportunity: EntityDefinition<
  "opportunity",
  typeof opportunityMetadataSchema
> = withFrontmatterSchema(
  defineEntity({
    type: "opportunity",
    purpose:
      "One grant, fellowship, programme, call, client or partnership being considered or pursued, with its status, dates and applicant; the pipeline is the list of these.",
    metadata: opportunityMetadataSchema,
    config: {
      projectionSource: false,
      projectionSourceRole: "excluded",
      defaultVisibility: "restricted",
      // The one that matters now: see `statusDate`.
      dates: [
        { field: "deadline", label: "Deadline", statuses: [...OPEN_STATUSES] },
        {
          field: "decisionBy",
          label: "Decision",
          statuses: ["submitted"],
        },
      ],
      // Until then it is a lead to judge; after, it waits on them.
      nextStep: { field: "nextStep", statuses: [...PURSUED_STATUSES] },
      freezesReferences: {
        field: "applications",
        statuses: ["submitted", "won", "lost"],
        types: ["note", "refined-note"],
      },
    },
    instructions: OPPORTUNITY_INSTRUCTIONS,
    // Restricted, always. The runtime hands this check the body only; the
    // status rules live on the metadata schema, which it validates.
    validatePersist: ({ visibility }) => {
      if (visibility !== "restricted") {
        throw new z.ZodError([
          {
            code: "custom",
            path: ["visibility"],
            message: "Opportunities must have restricted visibility",
          },
        ]);
      }
    },
    dashboardWidgets: pipelineWidgets,
    // A reader sees what the opportunity is and where it stands: never the
    // brain's suggested call, its applications or its sources.
    reader: {
      fields: [
        {
          key: "kind",
          label: "Kind",
          values: {
            grant: "Grant",
            fellowship: "Fellowship",
            programme: "Programme",
            call: "Call",
            competition: "Competition",
            client: "Client",
            partnership: "Partnership",
            investment: "Investment",
            employment: "Employment",
            other: "Other",
          },
        },
        {
          key: "status",
          label: "Status",
          values: {
            watch: "Watch",
            in: "In",
            drafting: "Drafting",
            submitted: "Submitted",
            won: "Won",
            lost: "Lost",
            passed: "Passed",
          },
        },
        { key: "organization", label: "Organization" },
        { key: "amount", label: "Amount" },
        { key: "deadline", label: "Deadline" },
        { key: "decisionBy", label: "Decision by" },
        { key: "nextStep", label: "Next step" },
        { key: "url", label: "Link" },
      ],
    },
  }),
  opportunityMetadataSchema,
);
