import { z } from "@brains/utils/zod";
import { defineBusContract, type BusContract } from "./bus-contract";
import { defineChannel, type Channel } from "./channel";

/**
 * The brain's one budget for model calls it makes for other people (guests
 * in public Ask, visitors in the Paperstage editor), owned by the
 * public-spend plugin. A caller reserves its worst-case quote before the
 * call and settles the measured cost after. No answer means no budget: a
 * caller treats an unavailable contract as refused.
 */

/** Public Ask and platform Chat reserve $0.05 per turn by default. */
export const DEFAULT_PUBLIC_TURN_MICRO_USD = 50_000;

type SpendFeatureSchema = z.ZodObject<{
  id: z.ZodString;
  label: z.ZodString;
}>;
/** A paid feature, as it names itself: a stable id and the words Studio shows. */
export const spendFeatureSchema: SpendFeatureSchema = z.object({
  id: z
    .string()
    .min(1)
    .max(64)
    .regex(/^[a-z0-9][a-z0-9-]*$/),
  label: z.string().min(1).max(80),
});
export type SpendFeature = z.output<typeof spendFeatureSchema>;

type SpendRefusalSchema = z.ZodEnum<{
  "no-budget": "no-budget";
  "month-used": "month-used";
  "day-used": "day-used";
  busy: "busy";
}>;
/** Why a call was refused: no budget set, the month or the day used, or a contended ledger. */
export const spendRefusalSchema: SpendRefusalSchema = z.enum([
  "no-budget",
  "month-used",
  "day-used",
  "busy",
]);
export type SpendRefusal = z.output<typeof spendRefusalSchema>;

/** One hour: the longest a reservation may hold its quote. */
const MAX_LEASE_MS = 3_600_000;

type SpendReserveRequestSchema = z.ZodObject<{
  feature: SpendFeatureSchema;
  quoteMicroUsd: z.ZodNumber;
  leaseMs: z.ZodOptional<z.ZodNumber>;
}>;
export const spendReserveRequestSchema: SpendReserveRequestSchema = z.object({
  feature: spendFeatureSchema,
  quoteMicroUsd: z.number().int().nonnegative(),
  leaseMs: z.number().int().positive().max(MAX_LEASE_MS).optional(),
});

type SpendReservationSchema = z.ZodDiscriminatedUnion<
  [
    z.ZodObject<{ kind: z.ZodLiteral<"reserved">; leaseId: z.ZodString }>,
    z.ZodObject<{ kind: z.ZodLiteral<"refused">; reason: SpendRefusalSchema }>,
  ],
  "kind"
>;
export const spendReservationSchema: SpendReservationSchema =
  z.discriminatedUnion("kind", [
    z.object({ kind: z.literal("reserved"), leaseId: z.string() }),
    z.object({ kind: z.literal("refused"), reason: spendRefusalSchema }),
  ]);
export type SpendReservation = z.output<typeof spendReservationSchema>;

type SpendSettleRequestSchema = z.ZodObject<{
  leaseId: z.ZodString;
  cost: z.ZodUnion<[z.ZodNumber, z.ZodLiteral<"unknown">]>;
}>;
export const spendSettleRequestSchema: SpendSettleRequestSchema = z.object({
  leaseId: z.string().min(1).max(128),
  /** The measured cost in micro-USD; `unknown` charges the whole quote. */
  cost: z.union([z.number().int().nonnegative(), z.literal("unknown")]),
});

type SpendSettledSchema = z.ZodObject<{ settled: z.ZodBoolean }>;
export const spendSettledSchema: SpendSettledSchema = z.object({
  settled: z.boolean(),
});

type SpendPeriodSchema = z.ZodObject<{
  key: z.ZodString;
  chargedMicroUsd: z.ZodNumber;
  features: z.ZodArray<
    z.ZodObject<{
      id: z.ZodString;
      label: z.ZodString;
      chargedMicroUsd: z.ZodNumber;
    }>
  >;
}>;
const spendPeriodSchema: SpendPeriodSchema = z.object({
  key: z.string(),
  chargedMicroUsd: z.number().int(),
  features: z.array(
    z.object({
      id: z.string(),
      label: z.string(),
      chargedMicroUsd: z.number().int(),
    }),
  ),
});

type SpendStatusSchema = z.ZodObject<{
  budget: z.ZodOptional<
    z.ZodObject<{
      monthlyMicroUsd: z.ZodNumber;
      dailyMicroUsd: z.ZodOptional<z.ZodNumber>;
    }>
  >;
  month: SpendPeriodSchema;
  day: SpendPeriodSchema;
  heldMicroUsd: z.ZodNumber;
  refusing: z.ZodOptional<
    z.ZodEnum<{
      "no-budget": "no-budget";
      "month-used": "month-used";
      "day-used": "day-used";
    }>
  >;
}>;
/** The owner's view: the budget, this month and today, and what refuses now. */
export const spendStatusSchema: SpendStatusSchema = z.object({
  budget: z
    .object({
      monthlyMicroUsd: z.number().int(),
      dailyMicroUsd: z.number().int().optional(),
    })
    .optional(),
  month: spendPeriodSchema,
  day: spendPeriodSchema,
  heldMicroUsd: z.number().int(),
  refusing: z.enum(["no-budget", "month-used", "day-used"]).optional(),
});
export type SpendStatus = z.output<typeof spendStatusSchema>;

type EmptySchema = z.ZodObject<Record<string, never>>;
const emptySchema: EmptySchema = z.object({});

/** Hold room in the brain's budget for one paid call. */
export const spendReserveContract: BusContract<
  SpendReserveRequestSchema,
  SpendReservationSchema,
  "request"
> = defineBusContract({
  channel: "spend:reserve",
  request: spendReserveRequestSchema,
  response: spendReservationSchema,
  delivery: "request",
});

/** Settle a reservation to its measured cost, or its whole quote when unknown. */
export const spendSettleContract: BusContract<
  SpendSettleRequestSchema,
  SpendSettledSchema,
  "request"
> = defineBusContract({
  channel: "spend:settle",
  request: spendSettleRequestSchema,
  response: spendSettledSchema,
  delivery: "request",
});

/**
 * A settlement announced rather than asked, for a caller that can only
 * publish, such as an entity job: a draw settles from the job that drew it.
 * The public-spend plugin hears it in every process, each its own.
 */
export const spendSettledChannel: Channel<z.output<SpendSettleRequestSchema>> =
  defineChannel("spend:settled", spendSettleRequestSchema);

/** The brain's budget and what it spent, for a feature that shows it. */
export const spendStatusContract: BusContract<
  EmptySchema,
  SpendStatusSchema,
  "request"
> = defineBusContract({
  channel: "spend:status",
  request: emptySchema,
  response: spendStatusSchema,
  delivery: "request",
});

type SpendAdoptRequestSchema = z.ZodObject<{
  feature: SpendFeatureSchema;
  monthlyMicroUsd: z.ZodNumber;
  chargedMicroUsd: z.ZodNumber;
}>;
export const spendAdoptRequestSchema: SpendAdoptRequestSchema = z.object({
  feature: spendFeatureSchema,
  monthlyMicroUsd: z.number().int().positive(),
  chargedMicroUsd: z.number().int().nonnegative(),
});

type SpendAdoptedSchema = z.ZodObject<{ adopted: z.ZodBoolean }>;
export const spendAdoptedSchema: SpendAdoptedSchema = z.object({
  adopted: z.boolean(),
});

/**
 * Hand over a monthly budget a feature kept before the brain had one: it
 * becomes the brain's only when none is set; the month's charge is carried
 * over under the feature either way. For a one-time migration.
 */
export const spendAdoptBudgetContract: BusContract<
  SpendAdoptRequestSchema,
  SpendAdoptedSchema,
  "request"
> = defineBusContract({
  channel: "spend:adopt-budget",
  request: spendAdoptRequestSchema,
  response: spendAdoptedSchema,
  delivery: "request",
});
