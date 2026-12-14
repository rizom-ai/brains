import { spendCapacity } from "./capacity";
import {
  SdkError,
  spendAdoptBudgetContract,
  spendReserveContract,
  spendSettleContract,
  spendSettledChannel,
  spendStatusContract,
  capacityReportContract,
} from "@brains/contracts";
import {
  defineServicePlugin,
  z,
  type ServicePackageDefinition,
} from "@brains/sdk/services";
import {
  serviceRuntime,
  type ServiceRuntime,
} from "@brains/sdk/internal/service-runtime";
import { SpendLedger } from "./ledger";
import {
  budgetSummary,
  setBudgetAction,
  spendingWidget,
  spendingWorkspace,
} from "./studio";

export { SpendLedger, MAX_MONTHLY_USD } from "./ledger";

const publicSpendConfigSchema: z.ZodObject<
  Record<never, never>,
  z.core.$strict
> = z.strictObject({});

/**
 * The brain's one budget for model calls it makes for other people, set in
 * Studio under Brain → Spending. Features reserve and settle through the
 * `spend:*` contracts, answered in every process: a draw settles in the job
 * worker, an answer in the web process.
 */
const publicSpendPackage: ServicePackageDefinition<
  typeof publicSpendConfigSchema
> = defineServicePlugin(
  {
    id: "public-spend",
    config: publicSpendConfigSchema,
    setup: () => {
      let ledger: SpendLedger | undefined;
      return {
        ledger: (runtime: ServiceRuntime): SpendLedger => {
          ledger ??= new SpendLedger(runtime.classRuntimeState);
          return ledger;
        },
      };
    },
  },
  {
    subscriptions: (context) => {
      const runtime = serviceRuntime(context);
      const ledger = context.state.ledger(runtime);
      runtime.answer(
        spendReserveContract,
        ({ request }) =>
          ledger.reserve(
            request.feature,
            request.quoteMicroUsd,
            request.leaseMs,
          ),
        { everyProcess: true },
      );
      runtime.answer(
        spendSettleContract,
        async ({ request }) => ({
          settled: await ledger.settle(request.leaseId, request.cost),
        }),
        { everyProcess: true },
      );
      runtime.answer(spendStatusContract, () => ledger.status(), {
        everyProcess: true,
      });
      // The budget and this month's charge, for the operator's capacity
      // report, which the web process gathers.
      runtime.answer(capacityReportContract, async () =>
        spendCapacity(await ledger.status()),
      );
      // A settlement announced by a caller that can only publish, such as
      // the job that drew a Paperstage piece in a worker.
      runtime.listen(
        spendSettledChannel,
        async ({ payload }) => {
          await ledger.settle(payload.leaseId, payload.cost);
        },
        { mode: "execution" },
      );
      runtime.answer(
        spendAdoptBudgetContract,
        async ({ request }) => ({
          adopted: await ledger.adoptBudget(
            request.feature,
            request.monthlyMicroUsd,
            request.chargedMicroUsd,
          ),
        }),
        { everyProcess: true },
      );
      return [];
    },
    dashboardWidgets: (context) => {
      const ledger = context.state.ledger(serviceRuntime(context));
      return [spendingWidget.bind(context, () => ledger.status())];
    },
    studioWorkspaces: (context) => {
      const ledger = context.state.ledger(serviceRuntime(context));
      return [
        spendingWorkspace.bind(context, {
          load: () => ledger.status(),
          actions: [
            setBudgetAction.bind(
              context,
              async ({ input }) => {
                const set = await ledger.setBudget({
                  monthlyUsd: input.monthlyUsd,
                  ...(input.dailyUsd > 0 ? { dailyUsd: input.dailyUsd } : {}),
                });
                if (!set)
                  throw new SdkError("invalid_input", {
                    publicMessage:
                      "The daily ceiling may not exceed the monthly budget",
                  });
                return { set };
              },
              async ({ input }) => {
                const status = await ledger.status();
                return {
                  summary: budgetSummary(status, input),
                  revision: JSON.stringify(status.budget ?? null),
                };
              },
            ),
          ],
        }),
      ];
    },
  },
);

export default publicSpendPackage;
