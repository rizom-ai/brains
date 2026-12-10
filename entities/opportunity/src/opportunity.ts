import { withFrontmatterSchema } from "@brains/sdk/internal/entity-runtime";
import {
  defineEntity,
  type EntityDashboardBindingContext,
  type EntityDashboardWidget,
  type EntityDefinition,
} from "@brains/sdk/entities";
import { readMarkdownFrontmatter } from "@brains/utils/markdown-frontmatter";
import { isRecord } from "@brains/utils/is-record";
import { OPPORTUNITY_INSTRUCTIONS } from "./instructions";
import { dueSoon, waitingOn, type DatedRow } from "./lib/views";
import {
  opportunityMetadataSchema,
  opportunityRuleViolations,
} from "./schemas/opportunity";
import {
  opportunitiesDueWidget,
  opportunitiesWaitingWidget,
} from "./widgets/pipeline";

/** Today, as the calendar date the views compare against. */
function today(): string {
  return new Date().toISOString().slice(0, 10);
}

/** A header value as the runtime reads it: a YAML date as its timestamp. */
function asRead(value: unknown): unknown {
  if (value instanceof Date) return value.toISOString();
  if (Array.isArray(value)) return value.map(asRead);
  return value;
}

function widgetItems(rows: readonly DatedRow[]): {
  items: DatedRow[];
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
      return widgetItems(dueSoon(await rows(entities), today()));
    }),
    opportunitiesWaitingWidget.bind(context, async ({ entities, signal }) => {
      signal.throwIfAborted();
      return widgetItems(waitingOn(await rows(entities), today()));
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
    config: { projectionSource: false, projectionSourceRole: "excluded" },
    instructions: OPPORTUNITY_INSTRUCTIONS,
    validatePersist: ({ content, visibility }) => {
      if (visibility !== "restricted") {
        throw new Error("Opportunities must have restricted visibility");
      }
      const { data } = readMarkdownFrontmatter(content);
      const header = isRecord(data)
        ? Object.fromEntries(
            Object.entries(data).map(([key, value]) => [key, asRead(value)]),
          )
        : {};
      const violations = opportunityRuleViolations(
        opportunityMetadataSchema.parse(header),
      );
      if (violations.length > 0) throw new Error(violations.join("; "));
    },
    dashboardWidgets: pipelineWidgets,
  }),
  opportunityMetadataSchema,
);
