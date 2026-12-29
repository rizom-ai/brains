import { SdkError } from "@brains/contracts";
import {
  firstPartyTool,
  serviceRuntime,
} from "@brains/sdk/internal/service-runtime";
import {
  defineServicePlugin,
  type ServicePackageDefinition,
} from "@brains/sdk/services";
import { z } from "@brains/utils/zod";
import { PAID_CALL_COST_MICRO_USD } from "./paid-calls";
import { PieceRedrawing, redrawRuntime } from "./redraw";

/** Micro-USD as dollars, to the cent. */
const dollars = (microUsd: number): number =>
  Math.round(microUsd / 10_000) / 100;

const checkOutput: z.ZodObject<{
  pieces: z.ZodNumber;
  existing: z.ZodNumber;
  missing: z.ZodNumber;
  estimatedUsd: z.ZodNumber;
}> = z.object({
  pieces: z.number().int(),
  existing: z.number().int(),
  missing: z.number().int(),
  estimatedUsd: z.number(),
});

const drawInput: z.ZodObject<{ count: z.ZodNumber }> = z.object({
  count: z
    .number()
    .int()
    .nonnegative()
    .describe(
      "How many drawings paperstage_shelf_drawings said are missing; refused when the shelves changed since",
    ),
});

/**
 * The owner's two tools for drawing every shelf piece in the families it
 * lacks: one checks how many are missing and what they would cost, the
 * other queues them once the owner confirms that count.
 */
export function shelfDrawingTools(
  redrawing: Pick<PieceRedrawing, "shelfPlan" | "queueShelf">,
): readonly [
  ReturnType<
    typeof firstPartyTool<
      "paperstage_shelf_drawings",
      z.ZodObject<Record<string, never>>,
      typeof checkOutput
    >
  >,
  ReturnType<
    typeof firstPartyTool<
      "paperstage_draw_shelves",
      typeof drawInput,
      z.ZodObject<{ queued: z.ZodNumber }>
    >
  >,
] {
  return [
    firstPartyTool(
      {
        name: "paperstage_shelf_drawings",
        description:
          "Check the Paperstage shelves (the published sets): how many pieces they hold, how many of their drawings in the other families (cut paper, print, flat) exist, how many are missing, and what drawing the missing ones would cost. Draws nothing.",
        input: z.object({}),
        output: checkOutput,
        permission: "admin",
        sideEffects: "none",
        execute: async () => {
          const plan = await redrawing.shelfPlan();
          return {
            pieces: plan.pieces,
            existing: plan.existing,
            missing: plan.missing.length,
            estimatedUsd: dollars(plan.estimatedMicroUsd),
          };
        },
      },
      { bareName: true },
    ),
    firstPartyTool(
      {
        name: "paperstage_draw_shelves",
        description:
          "Queue the missing drawings of the Paperstage shelf pieces in the families they lack, skipping any that exist. Check the count with paperstage_shelf_drawings first and pass it; each drawing is an image-model call paid on the brain's image key.",
        input: drawInput,
        output: z.object({ queued: z.number().int() }),
        permission: "admin",
        sideEffects: "external",
        confirmation: ({ count }) =>
          `Draw ${count} shelf pictures in the families they lack, about $${dollars(count * PAID_CALL_COST_MICRO_USD.redraw).toFixed(2)} on the brain's image key.`,
        execute: async ({ input }) => {
          const plan = await redrawing.shelfPlan();
          if (plan.missing.length !== input.count)
            throw new SdkError("invalid_input", {
              publicMessage: `The shelves changed: ${plan.missing.length} drawings are missing now. Check again before drawing.`,
            });
          return { queued: await redrawing.queueShelf(plan) };
        },
      },
      { bareName: true },
    ),
  ];
}

const drawingsConfigSchema: z.ZodObject<
  Record<string, never>,
  z.core.$strict
> = z.strictObject({});

/**
 * The shelves' drawings in every family, for the owner: a service of its
 * own with the two tools, installed with the try-it page.
 */
export function createPaperstageDrawingsPackage(): ServicePackageDefinition<
  typeof drawingsConfigSchema
> {
  return defineServicePlugin(
    {
      id: "paperstage-drawings",
      config: drawingsConfigSchema,
      setup: (context): { redrawing: PieceRedrawing } => ({
        redrawing: new PieceRedrawing(redrawRuntime(serviceRuntime(context))),
      }),
    },
    { tools: ({ state }) => shelfDrawingTools(state.redrawing) },
  );
}
