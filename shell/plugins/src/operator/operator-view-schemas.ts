import { z } from "@brains/utils/zod";
import type { AnyWorkspaceActionDefinition } from "./workspace-action-definition-contract";
import { operatorFieldControlSchema } from "./operator-field-contract";
import { linkTargetSchema } from "./operator-link-schemas";
import {
  addDuplicateIssues,
  type OperatorIssueContext,
} from "./operator-schema-refinements";
import { spatialBlockSchema } from "./operator-spatial-schemas";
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

const queryKeySchema = z
  .string()
  .trim()
  .min(1)
  .max(120)
  .regex(/^[a-z][a-zA-Z0-9_.-]*$/);
const queryOptionSchema = z
  .object({
    value: labelSchema,
    label: labelSchema,
    count: z.number().int().nonnegative().optional(),
  })
  .strict();
const queryControlSchema = z
  .object({
    key: queryKeySchema,
    label: labelSchema,
    value: labelSchema.optional(),
    allLabel: labelSchema.optional(),
    allFirst: z.boolean().optional(),
    options: z.array(queryOptionSchema).max(100),
  })
  .strict();
const querySearchSchema = z
  .object({
    key: queryKeySchema,
    label: labelSchema,
    value: z.string().max(200).optional(),
    placeholder: labelSchema.optional(),
  })
  .strict();
const queryDefinitionSchema = z
  .object({
    search: querySearchSchema.optional(),
    controls: z.array(queryControlSchema).max(20),
    pagination: z
      .object({
        offset: z.number().int().nonnegative(),
        limit: z.number().int().min(1).max(100),
        total: z.number().int().nonnegative(),
        label: labelSchema.optional(),
      })
      .strict()
      .optional(),
  })
  .strict();

function refineQueryControls(
  query: z.output<typeof queryDefinitionSchema>,
  context: OperatorIssueContext,
): void {
  const keys = addDuplicateIssues(
    context,
    query.controls,
    (control) => control.key,
    { label: "Query key", path: ["controls", "key"] },
  );
  // The search writes one key of the same query as the choices.
  if (query.search && keys.has(query.search.key)) {
    context.addIssue({
      code: "custom",
      message: `Query key "${query.search.key}" is duplicated`,
      path: ["search", "key"],
    });
  }
}

const queryBlockSchema = queryDefinitionSchema
  .extend({
    type: z.literal("query"),
    id: identifierSchema,
  })
  .strict()
  .superRefine(refineQueryControls);

const tableQuerySchema = queryDefinitionSchema.superRefine(refineQueryControls);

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

const badgeSchema = z
  .object({ label: labelSchema, tone: toneSchema.optional() })
  .strict();
const listFilterOptionSchema = z
  .object({
    value: identifierSchema,
    label: labelSchema,
    count: z.number().int().nonnegative().optional(),
    emphasis: z.literal("gap").optional(),
  })
  .strict();
const MAX_LIST_ITEMS = 200;
const MAX_LIST_ITEM_FILTER_VALUES = 50;
// A complete facet set can contain one option for every distinct membership
// across the bounded list, plus its all-value. Keep the payload fail-closed
// without forcing providers to silently truncate canonical facets.
const MAX_LIST_FILTER_OPTIONS =
  MAX_LIST_ITEMS * MAX_LIST_ITEM_FILTER_VALUES + 1;

const listFilterSchema = z
  .object({
    label: labelSchema,
    defaultValue: identifierSchema,
    allValue: identifierSchema.optional(),
    options: z
      .array(listFilterOptionSchema)
      .min(1)
      .max(MAX_LIST_FILTER_OPTIONS),
  })
  .strict()
  .superRefine((filter, context) => {
    const values = addDuplicateIssues(
      context,
      filter.options,
      (option) => option.value,
      { label: "List filter value", path: ["options", "value"] },
    );
    if (!values.has(filter.defaultValue)) {
      context.addIssue({
        code: "custom",
        message: `List filter default "${filter.defaultValue}" has no matching option`,
        path: ["defaultValue"],
      });
    }
  });

const listItemSchema = z
  .object({
    id: rowIdentifierSchema,
    title: shortTextSchema,
    description: textSchema.optional(),
    metadata: z.array(shortTextSchema).max(20).optional(),
    tags: z.array(labelSchema).max(30).optional(),
    // When the item happened; a log presentation reads rows by it.
    at: z.iso.datetime({ offset: true }).optional(),
    count: z.number().finite().optional(),
    badges: z.array(badgeSchema).max(10).optional(),
    filterValues: z
      .array(identifierSchema)
      .max(MAX_LIST_ITEM_FILTER_VALUES)
      .optional(),
    links: z
      .array(
        z.object({ label: labelSchema, target: linkTargetSchema }).strict(),
      )
      .max(10)
      .optional(),
    tone: toneSchema.optional(),
    link: linkTargetSchema.optional(),
  })
  .strict();

const listPresentationSchema = z.enum([
  "standard",
  "editorial",
  "attention",
  "activity",
  "log",
  // Counts as bars against the largest, rows still opening what they name.
  "ranked",
  // Short labels with their counts, side by side.
  "chips",
  // Cards in a grid, each led by its picture.
  "gallery",
]);
const listBlockObjectSchema = z
  .object({
    type: z.literal("list"),
    id: identifierSchema,
    empty: shortTextSchema,
    presentation: listPresentationSchema.optional(),
    /** What each count counts, written after it, such as "%". */
    unit: labelSchema.optional(),
    filter: listFilterSchema.optional(),
    items: z.array(listItemSchema).max(MAX_LIST_ITEMS),
  })
  .strict();

/** Shared by the dashboard list and the Studio list, whose items extend it. */
function refineListBlock(
  block: z.output<typeof listBlockObjectSchema>,
  context: OperatorIssueContext,
): void {
  addDuplicateIssues(context, block.items, (item) => item.id, {
    label: "List item id",
    path: ["items", "id"],
  });
  if (!block.filter) return;
  const optionValues = new Set(
    block.filter.options.map((option) => option.value),
  );
  const allValue = block.filter.allValue ?? "all";
  for (const [index, item] of block.items.entries()) {
    for (const value of item.filterValues ?? []) {
      if (value !== allValue && !optionValues.has(value)) {
        context.addIssue({
          code: "custom",
          message: `List item filter value "${value}" has no matching option`,
          path: ["items", index, "filterValues"],
        });
      }
    }
  }
}

const listBlockSchema = listBlockObjectSchema.superRefine(refineListBlock);

const tableColumnSchema = z
  .object({
    key: identifierSchema,
    label: labelSchema,
    align: z.enum(["start", "center", "end"]).optional(),
  })
  .strict();
const tableFilterSchema = z
  .object({
    key: identifierSchema,
    label: labelSchema,
    values: z.array(scalarSchema).max(50),
  })
  .strict();
const tableCellSchema = z.union([
  scalarSchema,
  z.array(z.string().max(500)).max(50),
]);
const tableCompactRowSchema = z
  .object({
    title: shortTextSchema.trim().min(1),
    description: textSchema.optional(),
    metadata: z.array(shortTextSchema).max(20).optional(),
    badges: z.array(badgeSchema).max(10).optional(),
    count: z.number().finite().optional(),
    tone: toneSchema.optional(),
  })
  .strict();
const tableRowSchema = z
  .object({
    id: rowIdentifierSchema,
    cells: z.record(z.string(), tableCellSchema),
    link: linkTargetSchema.optional(),
  })
  .strict();

const tableBlockObjectSchema = z
  .object({
    type: z.literal("table"),
    id: identifierSchema,
    empty: shortTextSchema,
    filters: z.array(tableFilterSchema).max(20).optional(),
    columns: z.array(tableColumnSchema).min(1).max(30),
    rows: z.array(tableRowSchema).max(500),
  })
  .strict();

/** Shared by the dashboard table and the Studio table, whose rows extend it. */
function refineTableBlock(
  block: z.output<typeof tableBlockObjectSchema>,
  context: OperatorIssueContext,
): void {
  const columnKeys = addDuplicateIssues(
    context,
    block.columns,
    (column) => column.key,
    { label: "Table column key", path: ["columns", "key"] },
  );
  for (const [index, filter] of (block.filters ?? []).entries()) {
    if (!columnKeys.has(filter.key)) {
      context.addIssue({
        code: "custom",
        message: `Table filter key "${filter.key}" has no matching column`,
        path: ["filters", index, "key"],
      });
    }
  }
  addDuplicateIssues(context, block.rows, (row) => row.id, {
    label: "Table row id",
    path: ["rows", "id"],
    each: (row, rowIndex) => {
      for (const key of Object.keys(row.cells)) {
        if (!columnKeys.has(key)) {
          context.addIssue({
            code: "custom",
            message: `Table cell key "${key}" has no matching column`,
            path: ["rows", rowIndex, "cells", key],
          });
        }
      }
    },
  });
}

const tableBlockSchema = tableBlockObjectSchema.superRefine(refineTableBlock);

const matrixCellObjectSchema = z
  .object({
    id: identifierSchema,
    label: labelSchema,
    tone: toneSchema.optional(),
    /** How many it holds, when it shows fewer or to say so beside its name. */
    count: z.number().int().nonnegative().optional(),
    empty: shortTextSchema,
    items: z.array(listItemSchema).max(100),
  })
  .strict();

function refineMatrixCell(
  cell: z.output<typeof matrixCellObjectSchema>,
  context: OperatorIssueContext,
): void {
  addDuplicateIssues(context, cell.items, (item) => item.id, {
    label: "Matrix item id",
    path: ["items", "id"],
  });
}

const matrixCellSchema = matrixCellObjectSchema.superRefine(refineMatrixCell);
const matrixBlockObjectSchema = z
  .object({
    type: z.literal("matrix"),
    id: identifierSchema,
    columns: z
      .union([z.literal(1), z.literal(2), z.literal(3), z.literal(4)])
      .optional(),
    cells: z.array(matrixCellSchema).min(1).max(12),
  })
  .strict();

function refineMatrixBlock(
  block: z.output<typeof matrixBlockObjectSchema>,
  context: OperatorIssueContext,
): void {
  addDuplicateIssues(context, block.cells, (cell) => cell.id, {
    label: "Matrix cell id",
    path: ["cells", "id"],
  });
}

const matrixBlockSchema =
  matrixBlockObjectSchema.superRefine(refineMatrixBlock);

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

function isWorkspaceActionDefinition(
  value: unknown,
): value is AnyWorkspaceActionDefinition {
  return (
    value !== null &&
    typeof value === "object" &&
    "kind" in value &&
    value.kind === "rizom-workspace-action" &&
    "name" in value &&
    typeof value.name === "string" &&
    "input" in value &&
    typeof value.input === "object" &&
    value.input !== null &&
    "safeParse" in value.input &&
    typeof value.input.safeParse === "function"
  );
}

const workspaceActionDefinitionSchema = z.custom<AnyWorkspaceActionDefinition>(
  isWorkspaceActionDefinition,
  { message: "Expected a workspace action definition" },
);

const capabilityDefinitionSchema = z
  .object({
    id: identifierSchema,
    label: labelSchema,
    description: textSchema.optional(),
    confirmation: z.literal("prepared").optional(),
  })
  .strict();
const actionFormOptionSchema = z
  .object({ value: z.string().trim().min(1).max(500), label: labelSchema })
  .strict();
const actionFormFieldSchema = z
  .object({
    label: labelSchema,
    control: operatorFieldControlSchema,
    hint: textSchema.optional(),
    // A form may require what its schema leaves optional, never the reverse.
    required: z.literal(true).optional(),
    secret: z.boolean().optional(),
    options: z.array(actionFormOptionSchema).min(1).max(100).optional(),
    labelBy: z
      .object({
        field: identifierSchema,
        values: z.array(actionFormOptionSchema).min(1).max(100),
      })
      .strict()
      .optional(),
  })
  .strict();
const actionFormSchema = z
  .object({
    presentation: z.enum(["inline", "disclosure", "in-place"]).optional(),
    submitLabel: labelSchema.optional(),
    fields: z.record(identifierSchema, actionFormFieldSchema),
  })
  .strict();
const actionResultFieldSchema = z
  .object({
    label: labelSchema,
    copyable: z.boolean().optional(),
    sensitive: z.boolean().optional(),
  })
  .strict();
const actionResultSchema = z
  .object({
    title: labelSchema,
    fields: z.record(identifierSchema, actionResultFieldSchema),
  })
  .strict();
const sourceActionControlSchema = z
  .object({
    action: workspaceActionDefinitionSchema,
    input: z.unknown().optional(),
    form: actionFormSchema.optional(),
    result: actionResultSchema.optional(),
    capability: capabilityDefinitionSchema.optional(),
    label: labelSchema.optional(),
    disabled: z.boolean().optional(),
    destructive: z.boolean().optional(),
  })
  .strict();

/**
 * A picture the brain serves itself, by its path: a list item never loads
 * one from another address.
 */
const pictureSchema = z
  .object({
    src: z
      .string()
      .max(2_048)
      .regex(/^\/(?!\/)[^\s"'<>\\]*$/, "Expected a path on this brain"),
    alt: shortTextSchema,
  })
  .strict();

const studioListItemSchema = listItemSchema.extend({
  picture: pictureSchema.optional(),
  actionsLabel: labelSchema.optional(),
  // How many actions show as buttons before the menu holds the rest.
  leadActions: z.number().int().min(1).max(3).optional(),
  // Badges under the copy, as the row’s facts, instead of beside its moves.
  badgePlacement: z.enum(["trailing", "copy"]).optional(),
  actions: z.array(sourceActionControlSchema).max(20).optional(),
});
const studioListBlockSchema = listBlockObjectSchema
  .extend({ items: z.array(studioListItemSchema).max(MAX_LIST_ITEMS) })
  .superRefine(refineListBlock);

const studioTableRowSchema = tableRowSchema.extend({
  compact: tableCompactRowSchema.optional(),
  actions: z.array(sourceActionControlSchema).max(20).optional(),
});
const studioTableBlockSchema = z
  .object({
    type: z.literal("table"),
    id: identifierSchema,
    empty: shortTextSchema,
    filters: z.array(tableFilterSchema).max(20).optional(),
    query: tableQuerySchema.optional(),
    columns: z.array(tableColumnSchema).min(1).max(30),
    rows: z.array(studioTableRowSchema).max(500),
  })
  .strict()
  .superRefine(refineTableBlock);

/** A card's action can also run when the card is dropped on another cell. */
const studioMatrixActionControlSchema = sourceActionControlSchema.extend({
  dropTarget: identifierSchema.optional(),
});
const studioMatrixItemSchema = listItemSchema.extend({
  actionsLabel: labelSchema.optional(),
  actions: z.array(studioMatrixActionControlSchema).max(20).optional(),
});
const studioMatrixCellSchema = matrixCellObjectSchema
  .extend({
    items: z.array(studioMatrixItemSchema).max(100),
    /** Where the rest are, under the items shown. */
    more: z
      .object({ label: labelSchema, target: linkTargetSchema })
      .strict()
      .optional(),
  })
  .superRefine(refineMatrixCell);

/**
 * A drop names another cell of the same matrix, one action per card answers
 * it, and that action runs at once: a drop cannot confirm or fill a form.
 */
function refineMatrixDrops(
  block: {
    readonly cells: readonly {
      readonly id: string;
      readonly items: readonly {
        readonly actions?:
          | readonly {
              readonly action: { readonly confirmation?: unknown };
              readonly form?: unknown;
              readonly dropTarget?: string | undefined;
            }[]
          | undefined;
      }[];
    }[];
  },
  context: OperatorIssueContext,
): void {
  const cellIds = new Set(block.cells.map((cell) => cell.id));
  block.cells.forEach((cell, cellIndex) =>
    cell.items.forEach((item, itemIndex) => {
      const targets = new Set<string>();
      (item.actions ?? []).forEach((action, actionIndex) => {
        const target = action.dropTarget;
        if (target === undefined) return;
        const message = !cellIds.has(target)
          ? `Drop target "${target}" is not a cell of this matrix`
          : target === cell.id
            ? `Drop target "${target}" is the card's own cell`
            : targets.has(target)
              ? `Drop target "${target}" has more than one action on this card`
              : action.action.confirmation !== undefined ||
                  action.form !== undefined
                ? `Drop target "${target}" needs an action that runs without confirmation or a form`
                : undefined;
        targets.add(target);
        if (message)
          context.addIssue({
            code: "custom",
            message,
            path: [
              "cells",
              cellIndex,
              "items",
              itemIndex,
              "actions",
              actionIndex,
              "dropTarget",
            ],
          });
      });
    }),
  );
}

const studioMatrixBlockSchema = matrixBlockObjectSchema
  .extend({ cells: z.array(studioMatrixCellSchema).min(1).max(12) })
  .superRefine(refineMatrixBlock)
  .superRefine(refineMatrixDrops);

const studioActionBlockSchema = sourceActionControlSchema.extend({
  type: z.literal("action"),
  id: identifierSchema.optional(),
});
const studioActionsBlockSchema = z
  .object({
    type: z.literal("actions"),
    id: identifierSchema.optional(),
    items: z.array(sourceActionControlSchema).max(30),
  })
  .strict();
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
