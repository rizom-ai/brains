import { z } from "@brains/utils/zod";
import {
  listBlockSchema,
  matrixBlockSchema,
  studioListBlockSchema,
  studioMatrixBlockSchema,
  studioTableBlockSchema,
  tableBlockSchema,
} from "./operator-collection-schemas";
import { linkTargetSchema } from "./operator-link-schemas";
import { queryBlockSchema, queryControlSchema } from "./operator-query-schemas";
import {
  addDuplicateIssues,
  type OperatorIssueContext,
} from "./operator-schema-refinements";
import { spatialBlockSchema } from "./operator-spatial-schemas";
import {
  sourceActionControlSchema,
  studioActionBlockSchema,
  studioActionsBlockSchema,
} from "./operator-studio-action-schemas";
import type { StudioViewSource } from "./operator-studio-source-types";
import { validationIssues } from "./operator-view-diagnostics";
import {
  operatorIdentifierSchema as identifierSchema,
  operatorRowIdentifierSchema as rowIdentifierSchema,
  operatorLabelSchema as labelSchema,
  operatorShortTextSchema as shortTextSchema,
  operatorTextSchema as textSchema,
  operatorToneSchema as toneSchema,
  operatorScalarSchema as scalarSchema,
} from "./operator-view-bounds";
import {
  operatorStatItemSchema as statItemSchema,
  operatorStatsBlockSchema as statsBlockSchema,
  operatorKeyValuesBlockSchema as keyValuesBlockSchema,
  operatorNoticeBlockSchema as noticeBlockSchema,
  operatorWebpageBlockSchema as webpageBlockSchema,
  operatorTextBlockSchema as textBlockSchema,
  operatorMeterBlockSchema as meterBlockSchema,
  operatorSeriesBlockSchema as seriesBlockSchema,
  operatorTimelineBlockSchema as timelineBlockSchema,
  operatorProgressBlockSchema as progressBlockSchema,
} from "./operator-display-blocks";
import type {
  RuntimeDashboardOperatorView,
  RuntimeDashboardDigest,
  RuntimeDashboardWidgetData,
  RuntimeOperatorParseResult,
} from "./operator-view-runtime-types";

const groupItemSchema = z
  .object({
    id: identifierSchema,
    label: labelSchema,
    value: scalarSchema.optional(),
    description: textSchema.optional(),
    tone: toneSchema.optional(),
  })
  .strict();
const groupBlockSchema = z
  .object({
    type: z.literal("group"),
    id: identifierSchema,
    label: labelSchema,
    items: z.array(groupItemSchema).max(50),
  })
  .strict();
const flowStepSchema = z
  .object({
    id: identifierSchema,
    label: labelSchema,
    status: z.enum(["idle", "active", "complete", "failed"]),
    detail: shortTextSchema.optional(),
  })
  .strict();
const flowBlockSchema = z
  .object({
    type: z.literal("flow"),
    id: identifierSchema,
    label: labelSchema,
    direction: z.enum(["forward", "bidirectional"]).optional(),
    steps: z.array(flowStepSchema).min(2).max(20),
  })
  .strict();

/**
 * A month as a calendar: whole weeks from Monday, each event on its day. The
 * view places events by day, so it decides the time zone; events on days the
 * grid does not show are not drawn.
 */
const monthBlockSchema = z
  .object({
    type: z.literal("month"),
    id: identifierSchema,
    label: labelSchema,
    /** The month shown: `2027-03`. */
    month: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/),
    /** The day to mark as today, where the view's reader is. */
    today: z.iso.date().optional(),
    /** The day a narrow month lists the events of, until its reader picks one. */
    chosen: z.iso.date().optional(),
    items: z
      .array(
        z
          .object({
            id: rowIdentifierSchema,
            day: z.iso.date(),
            title: labelSchema,
            /** When on that day, as the view words it, such as `09:30`. */
            time: shortTextSchema.optional(),
            /** What the day is to it, when it is a date and no event: `Due`. */
            label: shortTextSchema.optional(),
            tone: toneSchema.optional(),
            /** What choosing the event opens. */
            link: linkTargetSchema.optional(),
            /** A row elsewhere in the view to mark, for an event with no link. */
            target: rowIdentifierSchema.optional(),
          })
          .strict(),
      )
      .max(500),
  })
  .strict();

const linksBlockSchema = z
  .object({
    type: z.literal("links"),
    id: identifierSchema.optional(),
    items: z
      .array(
        z.object({ label: labelSchema, target: linkTargetSchema }).strict(),
      )
      .max(30),
  })
  .strict();

/** Dashboard and Studio tabs hold different block unions; both need only ids. */
function refineTabsBlock(
  block: {
    readonly defaultTab: string;
    readonly tabs: readonly { readonly id: string }[];
  },
  context: OperatorIssueContext,
): void {
  const ids = addDuplicateIssues(context, block.tabs, (tab) => tab.id, {
    label: "Tab id",
    path: ["tabs", "id"],
  });
  if (!ids.has(block.defaultTab)) {
    context.addIssue({
      code: "custom",
      message: `Default tab "${block.defaultTab}" has no matching tab`,
      path: ["defaultTab"],
    });
  }
}

/** Dashboard and Studio views hold different block unions; both need only ids. */
function refineViewBlockIds(
  view: { readonly blocks: readonly { readonly id?: string | undefined }[] },
  context: OperatorIssueContext,
): void {
  addDuplicateIssues(context, view.blocks, (block) => block.id, {
    label: "Operator view block id",
    path: ["blocks", "id"],
  });
}

const dashboardPanelBlockSchema = z.union([
  statsBlockSchema,
  keyValuesBlockSchema,
  noticeBlockSchema,
  groupBlockSchema,
  flowBlockSchema,
  meterBlockSchema,
  progressBlockSchema,
  seriesBlockSchema,
  linksBlockSchema,
  listBlockSchema,
  tableBlockSchema,
  matrixBlockSchema,
  spatialBlockSchema,
]);
const dashboardTabsBlockSchema = z
  .object({
    type: z.literal("tabs"),
    id: identifierSchema,
    label: labelSchema,
    defaultTab: identifierSchema,
    tabs: z
      .array(
        z
          .object({
            id: identifierSchema,
            label: labelSchema,
            count: z.number().int().nonnegative().optional(),
            blocks: z.array(dashboardPanelBlockSchema).max(30),
          })
          .strict(),
      )
      .min(1)
      .max(12),
  })
  .strict()
  .superRefine(refineTabsBlock);

const studioPanelBlockSchema = z.union([
  statsBlockSchema,
  keyValuesBlockSchema,
  noticeBlockSchema,
  webpageBlockSchema,
  textBlockSchema,
  groupBlockSchema,
  flowBlockSchema,
  meterBlockSchema,
  progressBlockSchema,
  seriesBlockSchema,
  timelineBlockSchema,
  monthBlockSchema,
  queryBlockSchema,
  linksBlockSchema,
  studioListBlockSchema,
  studioTableBlockSchema,
  studioMatrixBlockSchema,
  spatialBlockSchema,
  studioActionBlockSchema,
  studioActionsBlockSchema,
]);
const studioTabsBlockSchema = z
  .object({
    type: z.literal("tabs"),
    id: identifierSchema,
    label: labelSchema,
    defaultTab: identifierSchema,
    queryKey: identifierSchema.optional(),
    tabs: z
      .array(
        z
          .object({
            id: identifierSchema,
            label: labelSchema,
            count: z.number().int().nonnegative().optional(),
            blocks: z
              .array(
                z.lazy(() =>
                  z.union([
                    studioPanelBlockSchema,
                    studioCardBlockSchema,
                    studioDetailBlockSchema,
                    studioColumnsBlockSchema,
                  ]),
                ),
              )
              .max(30),
          })
          .strict(),
      )
      .min(1)
      .max(12),
  })
  .strict()
  .superRefine(refineTabsBlock);

/**
 * Master/detail is a container in the same closed union as tabs: one collection
 * plus the panels of whichever row is open. Nesting stays one level deep, and
 * the open row is identified rather than flagged per item, so selection cannot
 * disagree with the content it describes.
 */
/* A card groups panels under one caption so a group of related facts reads
   as one thing rather than as loose blocks. */
const studioCardBlockSchema = z
  .object({
    disclosureLabel: labelSchema.optional(),
    type: z.literal("card"),
    id: identifierSchema,
    label: labelSchema,
    presentation: z.enum(["section", "disclosure", "feature"]).optional(),
    metadata: z.array(shortTextSchema).max(20).optional(),
    // Figures a closed disclosure shows beside its label.
    summary: z.array(statItemSchema).max(4).optional(),
    tone: toneSchema.optional(),
    blocks: z.array(studioPanelBlockSchema).max(12),
  })
  .strict()
  .refine(
    (block) =>
      block.disclosureLabel === undefined ||
      block.presentation === "disclosure",
    {
      message: "disclosureLabel requires disclosure presentation",
      path: ["disclosureLabel"],
    },
  );

/* The composition every operator surface wants: a column of work beside a rail
   of standing facts. Regions hold panels and cards, one level deep. */
const studioColumnsBlockSchema = z
  .object({
    type: z.literal("columns"),
    id: identifierSchema,
    primary: z
      .array(z.union([studioPanelBlockSchema, studioCardBlockSchema]))
      // As many as a month's six weeks have days, each a section of its own.
      .max(50),
    aside: z
      .array(z.union([studioPanelBlockSchema, studioCardBlockSchema]))
      .max(12),
  })
  .strict();

const studioDetailBlockSchema = z
  .object({
    type: z.literal("detail"),
    id: identifierSchema,
    /** Canonical query field the host writes with the open row's id. */
    queryKey: identifierSchema,
    empty: shortTextSchema,
    master: z.union([
      studioListBlockSchema,
      studioTableBlockSchema,
      studioMatrixBlockSchema,
      studioColumnsBlockSchema,
    ]),
    open: z
      .object({
        forId: rowIdentifierSchema,
        title: labelSchema,
        record: z
          .object({ entityType: identifierSchema, id: rowIdentifierSchema })
          .strict()
          .optional(),
        blocks: z
          .array(z.union([studioPanelBlockSchema, studioCardBlockSchema]))
          .max(30),
      })
      .strict()
      .optional(),
  })
  .strict();

/* A card groups panels under one caption so an aside reads as a stack of
   related facts rather than loose blocks. */
/* `forId` marks the open row where the master contains it. It is deliberately
   not required to match: a paged or filtered collection can hold a selection
   whose row is not in the current window, and losing the reading pane because
   the operator turned a page would be worse than an unmarked list. */

const studioViewSourceSchema = z
  .object({
    kicker: labelSchema.optional(),
    title: shortTextSchema.optional(),
    description: textSchema.optional(),
    status: z
      .object({
        label: labelSchema,
        detail: shortTextSchema.optional(),
        tone: toneSchema.optional(),
      })
      .strict()
      .optional(),
    // Short standing facts the head lists under the title, such as health.
    facts: z
      .array(
        z.object({ label: labelSchema, tone: toneSchema.optional() }).strict(),
      )
      .max(6)
      .optional(),
    primaryAction: sourceActionControlSchema.optional(),
    // One choice shown as a switch in the head, such as a period.
    headQuery: queryControlSchema.optional(),
    // How the page shows what it holds, such as Board or List: the first
    // switch in the head.
    viewQuery: queryControlSchema.optional(),
    blocks: z
      .array(
        z.union([
          studioPanelBlockSchema,
          studioTabsBlockSchema,
          studioDetailBlockSchema,
          studioColumnsBlockSchema,
          studioCardBlockSchema,
        ]),
      )
      .max(50),
  })
  .strict()
  .superRefine(refineViewBlockIds);

const viewSchema: z.ZodObject<
  {
    title: z.ZodOptional<typeof shortTextSchema>;
    blocks: z.ZodArray<
      z.ZodUnion<
        readonly [
          typeof dashboardPanelBlockSchema,
          typeof dashboardTabsBlockSchema,
        ]
      >
    >;
  },
  z.core.$strict
> = z
  .object({
    title: shortTextSchema.optional(),
    blocks: z
      .array(z.union([dashboardPanelBlockSchema, dashboardTabsBlockSchema]))
      .max(50),
  })
  .strict()
  .superRefine(refineViewBlockIds);

const digestSchema: z.ZodObject<
  {
    items: z.ZodArray<
      z.ZodObject<
        {
          label: typeof labelSchema;
          value: z.ZodString;
          tone: z.ZodOptional<z.ZodEnum<{ good: "good"; warn: "warn" }>>;
        },
        z.core.$strict
      >
    >;
    attention: z.ZodOptional<z.ZodNumber>;
    attentionInInbox: z.ZodOptional<z.ZodString>;
  },
  z.core.$strict
> = z
  .object({
    items: z
      .array(
        z
          .object({
            label: labelSchema,
            value: z.string().max(500),
            tone: z.enum(["good", "warn"]).optional(),
          })
          .strict(),
      )
      .max(4),
    attention: z.number().int().nonnegative().optional(),
    attentionInInbox: z.string().min(1).max(120).optional(),
  })
  .strict();

const widgetDataSchema: z.ZodObject<
  { view: typeof viewSchema; digest: z.ZodOptional<typeof digestSchema> },
  z.core.$strict
> = z.object({ view: viewSchema, digest: digestSchema.optional() }).strict();

// Closed parser return types check schema output against the renderer contracts.
export function parseDashboardView(
  input: unknown,
): RuntimeOperatorParseResult<RuntimeDashboardOperatorView> {
  const result = viewSchema.safeParse(input);
  return result.success
    ? { success: true, data: result.data }
    : { success: false, issues: validationIssues(result.error) };
}
export function parseDashboardDigest(
  input: unknown,
): RuntimeOperatorParseResult<RuntimeDashboardDigest> {
  const result = digestSchema.safeParse(input);
  return result.success
    ? { success: true, data: result.data }
    : { success: false, issues: validationIssues(result.error) };
}
export function parseDashboardWidgetData(
  input: unknown,
): RuntimeOperatorParseResult<RuntimeDashboardWidgetData> {
  const result = widgetDataSchema.safeParse(input);
  return result.success
    ? { success: true, data: result.data }
    : { success: false, issues: validationIssues(result.error) };
}
export function parseStudioViewSource(
  input: unknown,
): RuntimeOperatorParseResult<StudioViewSource> {
  const result = studioViewSourceSchema.safeParse(input);
  return result.success
    ? { success: true, data: result.data }
    : { success: false, issues: validationIssues(result.error) };
}
