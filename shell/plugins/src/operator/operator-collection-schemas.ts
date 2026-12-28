import { z } from "@brains/utils/zod";
import { linkTargetSchema } from "./operator-link-schemas";
import { tableQuerySchema } from "./operator-query-schemas";
import {
  addDuplicateIssues,
  type OperatorIssueContext,
} from "./operator-schema-refinements";
import { sourceActionControlSchema } from "./operator-studio-action-schemas";
import type { StudioBlockSource } from "./operator-studio-source-types";
import {
  operatorIdentifierSchema as identifierSchema,
  operatorRowIdentifierSchema as rowIdentifierSchema,
  operatorLabelSchema as labelSchema,
  operatorShortTextSchema as shortTextSchema,
  operatorTextSchema as textSchema,
  operatorToneSchema as toneSchema,
  operatorScalarSchema as scalarSchema,
} from "./operator-view-bounds";
import type {
  RuntimeOperatorListBlock,
  RuntimeOperatorMatrixBlock,
  RuntimeOperatorTableBlock,
} from "./operator-view-runtime-types";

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

export const listBlockSchema: z.ZodType<RuntimeOperatorListBlock, unknown> =
  listBlockObjectSchema.superRefine(refineListBlock);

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

export const tableBlockSchema: z.ZodType<RuntimeOperatorTableBlock, unknown> =
  tableBlockObjectSchema.superRefine(refineTableBlock);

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

export const matrixBlockSchema: z.ZodType<RuntimeOperatorMatrixBlock, unknown> =
  matrixBlockObjectSchema.superRefine(refineMatrixBlock);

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
export const studioListBlockSchema: z.ZodType<
  Extract<StudioBlockSource, { readonly type: "list" }>,
  unknown
> = listBlockObjectSchema
  .extend({ items: z.array(studioListItemSchema).max(MAX_LIST_ITEMS) })
  .superRefine(refineListBlock);

const studioTableRowSchema = tableRowSchema.extend({
  compact: tableCompactRowSchema.optional(),
  actions: z.array(sourceActionControlSchema).max(20).optional(),
});
export const studioTableBlockSchema: z.ZodType<
  Extract<StudioBlockSource, { readonly type: "table" }>,
  unknown
> = z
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

export const studioMatrixBlockSchema: z.ZodType<
  Extract<StudioBlockSource, { readonly type: "matrix" }>,
  unknown
> = matrixBlockObjectSchema
  .extend({ cells: z.array(studioMatrixCellSchema).min(1).max(12) })
  .superRefine(refineMatrixBlock)
  .superRefine(refineMatrixDrops);
