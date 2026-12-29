import {
  defineDashboardWidget,
  z,
  type DashboardWidgetDefinition,
} from "@brains/sdk/entities";
import {
  ACT_NOW_DAYS,
  opportunityKindSchema,
  opportunityStatusSchema,
} from "@brains/opportunity-pipeline";

type PipelineWidgetDataSchema = z.ZodObject<{
  items: z.ZodArray<
    z.ZodObject<{
      id: z.ZodString;
      title: z.ZodString;
      kind: typeof opportunityKindSchema;
      status: typeof opportunityStatusSchema;
      applicant: z.ZodString;
      date: z.ZodString;
      overdue: z.ZodBoolean;
      soon: z.ZodBoolean;
    }>
  >;
}>;

/** The rows a pipeline widget shows: dated, flagged when the date passed. */
export const pipelineWidgetDataSchema: PipelineWidgetDataSchema = z.object({
  items: z.array(
    z.object({
      id: z.string(),
      title: z.string(),
      kind: opportunityKindSchema,
      status: opportunityStatusSchema,
      applicant: z.string(),
      date: z.string(),
      overdue: z.boolean(),
      /** Not missed, and within the days the agenda acts on now. */
      soon: z.boolean(),
    }),
  ),
});

type PipelineWidgetData = z.output<typeof pipelineWidgetDataSchema>;

/**
 * What waits on the person: the rows whose date has passed, and those due
 * soon, as digest lines and the count Home's Needs you takes. It counts what
 * the agenda puts under Act now, each record once.
 */
function needsYou(
  data: PipelineWidgetData,
  late: string,
  soon?: string,
): {
  lines: { label: string; value: string; tone: "warn" }[];
  attention: number;
} {
  const counts = [
    { label: late, count: data.items.filter((item) => item.overdue).length },
    ...(soon
      ? [
          {
            label: soon,
            count: data.items.filter((item) => item.soon).length,
          },
        ]
      : []),
  ];
  return {
    lines: counts.flatMap(({ label, count }) =>
      count > 0 ? [{ label, value: String(count), tone: "warn" as const }] : [],
    ),
    attention: counts.reduce((total, { count }) => total + count, 0),
  };
}

function listView(
  data: PipelineWidgetData,
  empty: string,
  late: string,
): ReturnType<
  DashboardWidgetDefinition<string, typeof pipelineWidgetDataSchema>["view"]
> {
  return {
    blocks: [
      {
        type: "list",
        id: "opportunities",
        empty,
        items: data.items.map((item) => ({
          id: item.id,
          title: item.title,
          badges: [
            {
              label: item.overdue ? late : item.date || "no date",
              tone: item.overdue ? "warn" : "neutral",
            },
            { label: item.status, tone: "neutral" },
            { label: item.applicant, tone: "neutral" },
          ],
        })),
      },
    ],
  };
}

/** Open opportunities whose deadline is within 30 days, on the Dashboard. */
export const opportunitiesDueWidget: DashboardWidgetDefinition<
  "opportunities-due",
  typeof pipelineWidgetDataSchema
> = defineDashboardWidget({
  id: "opportunities-due",
  title: "Opportunities due",
  group: "work",
  placement: "secondary",
  priority: 20,
  permission: "admin",
  data: pipelineWidgetDataSchema,
  digest: ({ data }) => {
    const first = data.items[0];
    const missed = needsYou(
      data,
      "Deadlines missed",
      `Due within ${ACT_NOW_DAYS} days`,
    );
    return {
      items: [
        ...missed.lines,
        first
          ? { label: "Next deadline", value: `${first.title} · ${first.date}` }
          : { label: "Deadlines", value: "none in 30 days" },
      ],
      attention: missed.attention,
    };
  },
  view: ({ data }) =>
    listView(data, "No deadlines in the next 30 days.", "deadline missed"),
});

/** Submitted opportunities, the earliest expected decision first. */
export const opportunitiesWaitingWidget: DashboardWidgetDefinition<
  "opportunities-waiting",
  typeof pipelineWidgetDataSchema
> = defineDashboardWidget({
  id: "opportunities-waiting",
  title: "Waiting to hear",
  group: "work",
  placement: "secondary",
  priority: 21,
  permission: "admin",
  data: pipelineWidgetDataSchema,
  digest: ({ data }) => {
    const late = needsYou(data, "Decisions overdue");
    return {
      items: [
        ...late.lines,
        { label: "Submitted", value: String(data.items.length) },
      ],
      attention: late.attention,
    };
  },
  view: ({ data }) => listView(data, "Nothing submitted.", "decision overdue"),
});
