import { z } from "@brains/utils/zod";
import {
  operatorIdentifierSchema,
  operatorRowIdentifierSchema,
  operatorLabelSchema,
  operatorShortTextSchema,
  operatorTextSchema,
  operatorLongTextSchema,
  operatorCoordinateSchema,
  operatorToneSchema,
  type OperatorTone,
  operatorScalarSchema,
  type OperatorScalar,
} from "./operator-view-bounds";

export const operatorStatItemSchema: z.ZodObject<
  {
    label: z.ZodString;
    value: z.ZodUnion<readonly [z.ZodString, z.ZodNumber]>;
    caption: z.ZodOptional<z.ZodString>;
    tone: z.ZodOptional<typeof operatorToneSchema>;
  },
  z.core.$strict
> = z
  .object({
    label: operatorLabelSchema,
    value: z.union([z.string().max(500), z.number().finite()]),
    /** What the number counts, under the value. */
    caption: operatorShortTextSchema.optional(),
    tone: operatorToneSchema.optional(),
  })
  .strict();
export type OperatorStatItem = z.output<typeof operatorStatItemSchema>;

export const operatorStatsBlockSchema: z.ZodObject<
  {
    type: z.ZodLiteral<"stats">;
    id: z.ZodOptional<z.ZodString>;
    items: z.ZodReadonly<z.ZodArray<typeof operatorStatItemSchema>>;
  },
  z.core.$strict
> = z
  .object({
    type: z.literal("stats"),
    id: operatorIdentifierSchema.optional(),
    items: z.array(operatorStatItemSchema).max(20).readonly(),
  })
  .strict();
export type OperatorStatsBlock = z.output<typeof operatorStatsBlockSchema>;

export const operatorKeyValueItemSchema: z.ZodObject<
  {
    label: z.ZodString;
    value: typeof operatorScalarSchema;
    tone: z.ZodOptional<typeof operatorToneSchema>;
  },
  z.core.$strict
> = z
  .object({
    label: operatorLabelSchema,
    value: operatorScalarSchema,
    // A value that needs the reader, such as a date already missed.
    tone: operatorToneSchema.optional(),
  })
  .strict();
export type OperatorKeyValueItem = z.output<typeof operatorKeyValueItemSchema>;

export const operatorKeyValuesBlockSchema: z.ZodObject<
  {
    type: z.ZodLiteral<"key-values">;
    id: z.ZodOptional<z.ZodString>;
    items: z.ZodReadonly<z.ZodArray<typeof operatorKeyValueItemSchema>>;
  },
  z.core.$strict
> = z
  .object({
    type: z.literal("key-values"),
    id: operatorIdentifierSchema.optional(),
    items: z.array(operatorKeyValueItemSchema).max(40).readonly(),
  })
  .strict();
export type OperatorKeyValuesBlock = z.output<
  typeof operatorKeyValuesBlockSchema
>;

export const operatorNoticeBlockSchema: z.ZodObject<
  {
    type: z.ZodLiteral<"notice">;
    id: z.ZodOptional<z.ZodString>;
    title: z.ZodOptional<z.ZodString>;
    text: z.ZodString;
    details: z.ZodOptional<z.ZodReadonly<z.ZodArray<z.ZodString>>>;
    tone: z.ZodOptional<typeof operatorToneSchema>;
  },
  z.core.$strict
> = z
  .object({
    type: z.literal("notice"),
    id: operatorIdentifierSchema.optional(),
    title: operatorLabelSchema.optional(),
    text: operatorTextSchema,
    /** Complete supporting records, disclosed without repeating the heading. */
    details: z.array(operatorLongTextSchema).max(50).readonly().optional(),
    tone: operatorToneSchema.optional(),
  })
  .strict();
export type OperatorNoticeBlock = z.output<typeof operatorNoticeBlockSchema>;

/** A web address a page may show: http or https, nothing a browser would run. */
const operatorWebAddressSchema = z
  .string()
  .max(2_048)
  .refine((value) => {
    try {
      const url = new URL(value);
      return url.protocol === "https:" || url.protocol === "http:";
    } catch {
      return false;
    }
  }, "Expected an http or https address");

/**
 * A web page shown as it renders, such as a site's preview beside its status.
 * The host draws it as a picture of the page, not a place to browse: the
 * address opens it for that.
 */
export const operatorWebpageBlockSchema: z.ZodObject<
  {
    type: z.ZodLiteral<"webpage">;
    id: z.ZodOptional<z.ZodString>;
    title: z.ZodString;
    url: z.ZodString;
    caption: z.ZodOptional<z.ZodString>;
    tag: z.ZodOptional<z.ZodString>;
  },
  z.core.$strict
> = z
  .object({
    type: z.literal("webpage"),
    id: operatorIdentifierSchema.optional(),
    /** What the page is, for people who cannot see it. */
    title: operatorLabelSchema,
    url: operatorWebAddressSchema,
    /** A line above the page, such as its address. */
    caption: operatorLabelSchema.optional(),
    /** A word beside the caption, such as "Preview". */
    tag: operatorLabelSchema.optional(),
  })
  .strict();
export type OperatorWebpageBlock = z.output<typeof operatorWebpageBlockSchema>;

export const operatorTextBlockSchema: z.ZodObject<
  {
    type: z.ZodLiteral<"text">;
    id: z.ZodOptional<z.ZodString>;
    label: z.ZodOptional<z.ZodString>;
    text: z.ZodString;
    truncated: z.ZodOptional<z.ZodBoolean>;
  },
  z.core.$strict
> = z
  .object({
    type: z.literal("text"),
    id: operatorIdentifierSchema.optional(),
    label: operatorLabelSchema.optional(),
    text: operatorLongTextSchema,
    truncated: z.boolean().optional(),
  })
  .strict();
export type OperatorTextBlock = z.output<typeof operatorTextBlockSchema>;

export interface OperatorGroupItem {
  readonly id: string;
  readonly label: string;
  readonly value?: OperatorScalar | undefined;
  readonly description?: string | undefined;
  readonly tone?: OperatorTone | undefined;
}

export interface OperatorGroupBlock {
  readonly type: "group";
  readonly id: string;
  readonly label: string;
  readonly items: readonly OperatorGroupItem[];
}

export interface OperatorFlowStep {
  readonly id: string;
  readonly label: string;
  readonly status: "idle" | "active" | "complete" | "failed";
  readonly detail?: string | undefined;
}

export interface OperatorFlowBlock {
  readonly type: "flow";
  readonly id: string;
  readonly label: string;
  readonly direction?: "forward" | "bidirectional" | undefined;
  readonly steps: readonly OperatorFlowStep[];
}

export const operatorMeterItemSchema: z.ZodObject<
  {
    id: z.ZodString;
    label: z.ZodString;
    value: z.ZodNumber;
    max: z.ZodOptional<z.ZodNumber>;
    unit: z.ZodOptional<z.ZodString>;
    tone: z.ZodOptional<typeof operatorToneSchema>;
  },
  z.core.$strict
> = z
  .object({
    id: operatorIdentifierSchema,
    label: operatorLabelSchema,
    value: z.number().finite().nonnegative(),
    max: z.number().finite().positive().optional(),
    unit: operatorLabelSchema.optional(),
    tone: operatorToneSchema.optional(),
  })
  .strict()
  .superRefine((item, context) => {
    // The one rule here that relates two fields, so no type can carry it.
    if (item.max !== undefined && item.value > item.max) {
      context.addIssue({
        code: "custom",
        message: "Meter value cannot exceed its maximum",
        path: ["value"],
      });
    }
  });
export type OperatorMeterItem = z.output<typeof operatorMeterItemSchema>;

export const operatorMeterBlockSchema: z.ZodObject<
  {
    type: z.ZodLiteral<"meters">;
    id: z.ZodString;
    items: z.ZodReadonly<z.ZodArray<typeof operatorMeterItemSchema>>;
  },
  z.core.$strict
> = z
  .object({
    type: z.literal("meters"),
    id: operatorIdentifierSchema,
    items: z.array(operatorMeterItemSchema).max(30).readonly(),
  })
  .strict();
export type OperatorMeterBlock = z.output<typeof operatorMeterBlockSchema>;

export const operatorProgressBlockSchema: z.ZodObject<
  {
    type: z.ZodLiteral<"progress">;
    id: z.ZodString;
    label: z.ZodString;
    state: z.ZodString;
    detail: z.ZodOptional<z.ZodString>;
    startedAt: z.ZodOptional<z.ZodString>;
    updatedAt: z.ZodOptional<z.ZodString>;
    progress: z.ZodOptional<z.ZodNumber>;
    tone: z.ZodOptional<typeof operatorToneSchema>;
  },
  z.core.$strict
> = z
  .object({
    type: z.literal("progress"),
    id: operatorIdentifierSchema,
    label: operatorLabelSchema,
    state: operatorLabelSchema,
    detail: operatorTextSchema.optional(),
    startedAt: z.string().datetime().optional(),
    updatedAt: z.string().datetime().optional(),
    progress: operatorCoordinateSchema.optional(),
    tone: operatorToneSchema.optional(),
  })
  .strict();
export type OperatorProgressBlock = z.output<
  typeof operatorProgressBlockSchema
>;

export const operatorSeriesPointSchema: z.ZodObject<
  {
    id: z.ZodString;
    label: z.ZodString;
    value: z.ZodNullable<z.ZodNumber>;
    marker: z.ZodOptional<z.ZodString>;
    tone: z.ZodOptional<typeof operatorToneSchema>;
  },
  z.core.$strict
> = z
  .object({
    id: operatorIdentifierSchema,
    label: operatorLabelSchema,
    /** None when there is no reading for the point, unlike a zero. */
    value: z.number().finite().nonnegative().nullable(),
    /** An event at the point, e.g. what was published that day. */
    marker: operatorLabelSchema.optional(),
    tone: operatorToneSchema.optional(),
  })
  .strict();
export type OperatorSeriesPoint = z.output<typeof operatorSeriesPointSchema>;

/** Values over ordered points, drawn as bars: a day per bar for a year. */
export const operatorSeriesBlockSchema: z.ZodObject<
  {
    type: z.ZodLiteral<"series">;
    id: z.ZodString;
    label: z.ZodString;
    unit: z.ZodOptional<z.ZodString>;
    points: z.ZodReadonly<z.ZodArray<typeof operatorSeriesPointSchema>>;
  },
  z.core.$strict
> = z
  .object({
    type: z.literal("series"),
    id: operatorIdentifierSchema,
    label: operatorLabelSchema,
    unit: operatorLabelSchema.optional(),
    points: z.array(operatorSeriesPointSchema).min(1).max(370).readonly(),
  })
  .strict();
export type OperatorSeriesBlock = z.output<typeof operatorSeriesBlockSchema>;

/** One dated event on a timeline; `target` names a row elsewhere in the view. */
export const operatorTimelineItemSchema: z.ZodObject<
  {
    id: z.ZodString;
    at: z.ZodISODateTime;
    title: z.ZodString;
    tone: z.ZodOptional<typeof operatorToneSchema>;
    target: z.ZodOptional<z.ZodString>;
  },
  z.core.$strict
> = z
  .object({
    id: operatorRowIdentifierSchema,
    at: z.iso.datetime({ offset: true }),
    title: operatorLabelSchema,
    tone: operatorToneSchema.optional(),
    target: operatorRowIdentifierSchema.optional(),
  })
  .strict();
export type OperatorTimelineItem = z.output<typeof operatorTimelineItemSchema>;

/** What each tone means on one timeline. */
export const operatorTimelineLegendItemSchema: z.ZodObject<
  { label: z.ZodString; tone: z.ZodOptional<typeof operatorToneSchema> },
  z.core.$strict
> = z
  .object({ label: operatorLabelSchema, tone: operatorToneSchema.optional() })
  .strict();

/**
 * Events placed on a time window, drawn as points along a band: a day of
 * activity at a glance. Events outside the window are not drawn.
 */
export const operatorTimelineBlockSchema: z.ZodObject<
  {
    type: z.ZodLiteral<"timeline">;
    id: z.ZodString;
    label: z.ZodString;
    start: z.ZodISODateTime;
    end: z.ZodISODateTime;
    legend: z.ZodOptional<
      z.ZodReadonly<z.ZodArray<typeof operatorTimelineLegendItemSchema>>
    >;
    items: z.ZodReadonly<z.ZodArray<typeof operatorTimelineItemSchema>>;
  },
  z.core.$strict
> = z
  .object({
    type: z.literal("timeline"),
    id: operatorIdentifierSchema,
    label: operatorLabelSchema,
    start: z.iso.datetime({ offset: true }),
    end: z.iso.datetime({ offset: true }),
    legend: z
      .array(operatorTimelineLegendItemSchema)
      .max(6)
      .readonly()
      .optional(),
    items: z.array(operatorTimelineItemSchema).max(500).readonly(),
  })
  .strict()
  .refine((block) => Date.parse(block.start) < Date.parse(block.end), {
    message: "Timeline start must come before its end",
    path: ["end"],
  });
export type OperatorTimelineBlock = z.output<
  typeof operatorTimelineBlockSchema
>;

/** One event on a day of a month; `target` names a row elsewhere in the view. */
export const operatorMonthItemSchema: z.ZodObject<
  {
    id: z.ZodString;
    day: z.ZodISODate;
    title: z.ZodString;
    time: z.ZodOptional<z.ZodString>;
    tone: z.ZodOptional<typeof operatorToneSchema>;
    target: z.ZodOptional<z.ZodString>;
  },
  z.core.$strict
> = z
  .object({
    id: operatorRowIdentifierSchema,
    day: z.iso.date(),
    title: operatorLabelSchema,
    /** When on that day, as the view words it, such as `09:30`. */
    time: operatorShortTextSchema.optional(),
    tone: operatorToneSchema.optional(),
    target: operatorRowIdentifierSchema.optional(),
  })
  .strict();
export type OperatorMonthItem = z.output<typeof operatorMonthItemSchema>;

/**
 * A month as a calendar: whole weeks from Monday, each event on its day. The
 * view places events by day, so it decides the time zone; events on days the
 * grid does not show are not drawn.
 */
export const operatorMonthBlockSchema: z.ZodObject<
  {
    type: z.ZodLiteral<"month">;
    id: z.ZodString;
    label: z.ZodString;
    month: z.ZodString;
    today: z.ZodOptional<z.ZodISODate>;
    items: z.ZodReadonly<z.ZodArray<typeof operatorMonthItemSchema>>;
  },
  z.core.$strict
> = z
  .object({
    type: z.literal("month"),
    id: operatorIdentifierSchema,
    label: operatorLabelSchema,
    /** The month shown: `2027-03`. */
    month: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/),
    /** The day to mark as today, where the view's reader is. */
    today: z.iso.date().optional(),
    items: z.array(operatorMonthItemSchema).max(500).readonly(),
  })
  .strict();
export type OperatorMonthBlock = z.output<typeof operatorMonthBlockSchema>;
