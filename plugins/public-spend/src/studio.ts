import { spendStatusSchema, type SpendStatus } from "@brains/contracts";
import {
  defineDashboardWidget,
  defineAction,
  defineRead,
  defineStudioWorkspace,
  workspaceActionOf,
  type ActionDefinition,
  type DashboardWidgetDefinition,
  type ReadDefinition,
  type WorkspaceActionDefinition,
} from "@brains/sdk/services";
import { z } from "@brains/utils/zod";
import { MAX_MONTHLY_USD } from "./ledger";

const MICRO = 1_000_000;

const dollars = (micro: number): string =>
  `$${(micro / MICRO).toFixed(micro > 0 && micro < 10_000 ? 3 : 2)}`;

const BUDGET_STATUS: Record<NonNullable<SpendStatus["refusing"]>, string> = {
  "no-budget": "No budget set",
  "month-used": "Monthly budget reached",
  "day-used": "Daily ceiling reached",
};

const REFUSING: Record<NonNullable<SpendStatus["refusing"]>, string> = {
  "no-budget":
    "No budget is set, so drawing, public Ask and public chat are refused. Set a budget to turn them on.",
  "month-used":
    "This month's budget is used: paid calls are refused until the 1st (UTC) or until you raise it.",
  "day-used":
    "Today's ceiling is used: paid calls are refused until midnight UTC or until you raise it.",
};

type BudgetInputSchema = z.ZodObject<{
  monthlyUsd: z.ZodNumber;
  dailyUsd: z.ZodNumber;
}>;

/** Set the monthly budget and the daily ceiling; a ceiling of 0 means none. */
export const setBudget: ActionDefinition<
  "set-budget",
  BudgetInputSchema,
  z.ZodObject<{ set: z.ZodBoolean }>
> = defineAction({
  name: "set-budget",
  description:
    "Set the brain's budget for model calls it makes for other people, such as drawing, public Ask and public chat: a monthly budget in USD and a daily ceiling, 0 for none. The owner is asked to confirm. Takes one item.",
  permission: "admin",
  confirmation: { kind: "prepared" },
  input: z.object({
    monthlyUsd: z
      .number()
      .min(0.01)
      .max(MAX_MONTHLY_USD)
      .describe("Monthly budget in USD"),
    dailyUsd: z
      .number()
      .min(0)
      .max(MAX_MONTHLY_USD)
      .describe("Daily ceiling in USD; 0 for none"),
  }),
  output: z.object({ set: z.boolean() }),
});

/** The budget, what it has spent this month and today, and why it refuses. */
export const spendingStatus: ReadDefinition<
  "status",
  z.ZodObject<Record<never, never>>,
  typeof spendStatusSchema
> = defineRead({
  name: "status",
  description:
    "Read the brain's budget for model calls made for other people: the monthly budget and daily ceiling, what was spent this month and today per feature, and whether paid calls are refused and why. Change it with public-spend_act.",
  permission: "admin",
  input: z.object({}),
  output: spendStatusSchema,
});

export const setBudgetAction: WorkspaceActionDefinition<
  "set-budget",
  BudgetInputSchema,
  z.ZodObject<{ set: z.ZodBoolean }>
> = workspaceActionOf(setBudget, { label: "Set budget" });

function budgetForm(status: SpendStatus): {
  input: { monthlyUsd: number; dailyUsd: number };
  form: {
    presentation: "disclosure";
    submitLabel: string;
    fields: {
      monthlyUsd: { label: string; control: "number" };
      dailyUsd: { label: string; control: "number" };
    };
  };
} {
  return {
    input: {
      monthlyUsd: (status.budget?.monthlyMicroUsd ?? 10 * MICRO) / MICRO,
      dailyUsd: (status.budget?.dailyMicroUsd ?? 0) / MICRO,
    },
    form: {
      presentation: "disclosure",
      submitLabel: status.budget ? "Change budget" : "Set budget",
      fields: {
        monthlyUsd: { label: "Monthly budget (USD)", control: "number" },
        dailyUsd: {
          label: "Daily ceiling (USD, 0 for none)",
          control: "number",
        },
      },
    },
  };
}

/** Spending, behind Visitor questions in Chat: the budget, what it spent, and why it refuses. */
export const spendingWorkspace: ReturnType<
  typeof defineStudioWorkspace<
    "spending",
    typeof spendStatusSchema,
    [typeof setBudgetAction]
  >
> = defineStudioWorkspace({
  id: "spending",
  label: "Spending",
  keywords: ["Guest AI budget settings", "Spending limits"],
  priority: 60,
  permission: "admin",
  section: "chat",
  data: spendStatusSchema,
  actions: [setBudgetAction],
  // The agent reads spending in system_capacity. Budget changes stay on public-spend_act.
  agent: false,
  view: ({ data }) => {
    const budget = data.budget;
    const features = data.month.features.map((feature) => ({
      ...feature,
      today:
        data.day.features.find((day) => day.id === feature.id)
          ?.chargedMicroUsd ?? 0,
    }));
    return {
      kicker: "Model calls for other people",
      title: "Spending",
      description:
        "One budget for every model call the brain makes for others: guests in public Ask, visitors drawing and writing in the Paperstage editor. Your own use is not counted.",
      status: data.refusing
        ? {
            label: BUDGET_STATUS[data.refusing],
            tone: "warn",
          }
        : { label: "Within budget", tone: "good" },
      blocks: [
        ...(data.refusing
          ? [
              {
                type: "notice" as const,
                id: "spend-refusing",
                tone: "warn" as const,
                text: REFUSING[data.refusing],
              },
            ]
          : []),
        {
          type: "stats" as const,
          id: "spend-numbers",
          items: [
            {
              label: "This month",
              value: dollars(data.month.chargedMicroUsd),
              caption: budget
                ? `of ${dollars(budget.monthlyMicroUsd)}`
                : "No budget set",
            },
            {
              label: "Today",
              value: dollars(data.day.chargedMicroUsd),
              caption:
                budget?.dailyMicroUsd !== undefined
                  ? `of a ${dollars(budget.dailyMicroUsd)} ceiling`
                  : "No daily ceiling",
            },
            {
              label: "Held",
              value: dollars(data.heldMicroUsd),
              caption: "Reserved by calls still running",
            },
          ],
        },
        ...(budget
          ? [
              {
                type: "meters" as const,
                id: "spend-meters",
                items: [
                  {
                    id: "month",
                    label: "This month",
                    value:
                      Math.min(
                        data.month.chargedMicroUsd,
                        budget.monthlyMicroUsd,
                      ) / MICRO,
                    max: budget.monthlyMicroUsd / MICRO,
                    unit: "USD",
                  },
                  ...(budget.dailyMicroUsd !== undefined
                    ? [
                        {
                          id: "day",
                          label: "Today",
                          value:
                            Math.min(
                              data.day.chargedMicroUsd,
                              budget.dailyMicroUsd,
                            ) / MICRO,
                          max: budget.dailyMicroUsd / MICRO,
                          unit: "USD",
                        },
                      ]
                    : []),
                ],
              },
            ]
          : []),
        {
          type: "list" as const,
          id: "spend-features",
          empty: "Nothing spent this month.",
          items: features.map((feature) => ({
            id: feature.id,
            title: feature.label,
            metadata: [
              `${dollars(feature.chargedMicroUsd)} this month`,
              `${dollars(feature.today)} today`,
            ],
          })),
        },
        {
          type: "notice" as const,
          id: "spend-note",
          text: "Each call holds its worst-case cost while it runs and is then charged what it measurably cost, or the whole worst case when that cannot be measured. The month starts over on the 1st, the day at midnight (UTC).",
        },
        {
          type: "actions" as const,
          id: "spend-set",
          items: [{ action: setBudgetAction, ...budgetForm(data) }],
        },
      ],
    };
  },
});

/** On the dashboard only when the brain refuses paid calls, and why. */
export const spendingWidget: DashboardWidgetDefinition<
  "spending",
  typeof spendStatusSchema
> = defineDashboardWidget({
  id: "spending",
  title: "Spending",
  description: "The budget for model calls the brain makes for other people",
  group: "operations",
  placement: "primary",
  priority: 5,
  permission: "admin",
  data: spendStatusSchema,
  digest: ({ data }) => ({
    items: [
      data.refusing === "no-budget"
        ? { label: "Guest AI off", value: BUDGET_STATUS[data.refusing] }
        : data.refusing
          ? {
              label: "Guest AI paused",
              value: BUDGET_STATUS[data.refusing],
              tone: "warn",
            }
          : { label: "This month", value: dollars(data.month.chargedMicroUsd) },
    ],
    // Opting into guest spending isn't a task. Reaching a set limit is.
    attention: data.refusing && data.refusing !== "no-budget" ? 1 : 0,
  }),
  view: ({ data }) => ({
    blocks: data.refusing
      ? [
          {
            type: "notice",
            tone: "warn",
            text:
              data.refusing === "no-budget"
                ? "Set a budget to turn on drawing, public Ask and public chat."
                : REFUSING[data.refusing],
          },
        ]
      : [
          {
            type: "stats",
            items: [
              {
                label: "This month",
                value: dollars(data.month.chargedMicroUsd),
              },
              { label: "Today", value: dollars(data.day.chargedMicroUsd) },
            ],
          },
        ],
  }),
});

/** What setting this budget will do, for the owner to confirm. */
export function budgetSummary(
  status: SpendStatus,
  input: { monthlyUsd: number; dailyUsd: number },
): string {
  const ceiling =
    input.dailyUsd > 0
      ? ` with a daily ceiling of ${dollars(Math.round(input.dailyUsd * MICRO))}`
      : " with no daily ceiling";
  return `Set the brain's budget for model calls made for other people to ${dollars(Math.round(input.monthlyUsd * MICRO))} a month${ceiling}? ${dollars(status.month.chargedMicroUsd)} is already spent this month and ${dollars(status.day.chargedMicroUsd)} today.`;
}
