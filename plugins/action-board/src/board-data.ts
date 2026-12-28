import { contentVisibilitySchema } from "@brains/sdk/internal/presentation";
import { z } from "@brains/utils/zod";
import { queryOffsetSchema } from "@brains/utils/query";
import {
  actionItemStatusSchema,
  type ActionItemStatus,
} from "@brains/action-items";
import {
  cardSchema,
  memberSchema,
  openCardSchema,
  readInput,
} from "./board-actions";
import { nextStepSchema } from "./next-steps";

export const COLUMNS: readonly {
  status: ActionItemStatus;
  label: string;
  empty: string;
}[] = [
  { status: "open", label: "To do", empty: "Nothing waiting to start." },
  { status: "doing", label: "Doing", empty: "Nobody is on anything yet." },
  { status: "blocked", label: "Blocked", empty: "Nothing is blocked." },
  { status: "done", label: "Done", empty: "Nothing finished yet." },
];

/** The Board reads the current item; only its identifiers travel in the URL. */
const trackSchema: z.ZodObject<{
  sourceId: z.ZodString;
  entityType: z.ZodString;
  entityId: z.ZodString;
  title: z.ZodString;
  summary: z.ZodString;
  tracked: z.ZodBoolean;
}> = z.object({
  sourceId: z.string(),
  entityType: z.string(),
  entityId: z.string(),
  title: z.string(),
  summary: z.string(),
  /** The item already has its card. */
  tracked: z.boolean(),
});

/** The project the board is filtered to. */
const selectedProjectSchema: z.ZodObject<{
  hasBrief: z.ZodBoolean;
  inside: z.ZodBoolean;
  name: z.ZodString;
}> = z.object({
  name: z.string(),
  hasBrief: z.boolean(),
  /** The Board is this project's own tab, which names it already. */
  inside: z.boolean(),
});

export const projectsSchema: z.ZodObject<{
  multiple: z.ZodOptional<z.ZodBoolean>;
  values: z.ZodOptional<z.ZodArray<z.ZodString>>;
  options: z.ZodArray<
    z.ZodObject<{ value: z.ZodString; label: z.ZodString; count: z.ZodNumber }>
  >;
  selected: z.ZodOptional<typeof selectedProjectSchema>;
}> = z.object({
  options: z.array(
    z.object({ value: z.string(), label: z.string(), count: z.number() }),
  ),
  selected: selectedProjectSchema.optional(),
  multiple: z.boolean().optional(),
  values: z.array(z.string()).optional(),
});

/** A card on the page, which may be a group's that the reader cannot change. */
export const pageCardSchema: z.ZodObject<
  (typeof cardSchema)["shape"] & { readOnly: z.ZodBoolean }
> = z.object({ ...cardSchema.shape, readOnly: z.boolean() });
export const pageOpenCardSchema: z.ZodObject<
  (typeof openCardSchema)["shape"] & { readOnly: z.ZodBoolean }
> = z.object({ ...openCardSchema.shape, readOnly: z.boolean() });

/** What stands in a column or the list: a card, or another entry's next step. */
export const rowSchema: z.ZodUnion<
  [typeof pageCardSchema, typeof nextStepSchema]
> = z.union([pageCardSchema, nextStepSchema]);

/** What the list is narrowed to and which of its pages shows. */
const listSchema: z.ZodObject<{
  q: z.ZodOptional<z.ZodString>;
  status: z.ZodOptional<typeof actionItemStatusSchema>;
  sort: z.ZodOptional<z.ZodLiteral<"due">>;
  offset: z.ZodNumber;
  limit: z.ZodNumber;
  total: z.ZodNumber;
}> = z.object({
  q: z.string().optional(),
  status: actionItemStatusSchema.optional(),
  sort: z.literal("due").optional(),
  offset: z.number(),
  limit: z.number(),
  total: z.number(),
});

export const dataSchema: z.ZodObject<{
  rows: z.ZodArray<typeof rowSchema>;
  priorities: z.ZodOptional<z.ZodArray<z.ZodString>>;
  counts: z.ZodArray<z.ZodNumber>;
  list: z.ZodOptional<typeof listSchema>;
  canTake: z.ZodBoolean;
  members: z.ZodArray<typeof memberSchema>;
  you: z.ZodOptional<z.ZodString>;
  mine: z.ZodBoolean;
  cardVisibility: typeof contentVisibilitySchema;
  open: z.ZodOptional<typeof pageOpenCardSchema>;
  gone: z.ZodOptional<z.ZodString>;
  track: z.ZodOptional<typeof trackSchema>;
  projects: z.ZodOptional<typeof projectsSchema>;
}> = z.object({
  rows: z.array(rowSchema),
  priorities: z.array(z.string()).optional(),
  /** How many each column holds, which may be more than it shows. */
  counts: z.array(z.number()),
  /** Present when the page shows its cards as a list. */
  list: listSchema.optional(),
  /** Whether the reader may take a card, as the action decides it. */
  canTake: z.boolean(),
  /** Who a card can be assigned to: the brain's members. */
  members: z.array(memberSchema),
  /** The caller's own member id, when they are a member, for a card that is theirs. */
  you: z.string().optional(),
  mine: z.boolean(),
  cardVisibility: contentVisibilitySchema,
  open: pageOpenCardSchema.optional(),
  /** The id of a card asked for that is not here, or not for this reader. */
  gone: z.string().optional(),
  track: trackSchema.optional(),
  /** Present when the brain defines a project grouping over action items. */
  projects: projectsSchema.optional(),
});

/**
 * The open card, the view and its filters live in the URL, so a reload shows
 * the same. `listAsked` reads those of the list.
 */
export const boardQuerySchema: z.ZodObject<{
  view: z.ZodOptional<z.ZodString>;
  q: z.ZodOptional<z.ZodString>;
  status: z.ZodOptional<z.ZodString>;
  sort: z.ZodOptional<z.ZodString>;
  offset: typeof queryOffsetSchema;
  assigned: z.ZodOptional<z.ZodString>;
  card: z.ZodOptional<z.ZodString>;
  projectKey: z.ZodOptional<z.ZodString>;
  project: z.ZodOptional<z.ZodString>;
  trackSource: z.ZodOptional<z.ZodString>;
  trackType: z.ZodOptional<z.ZodString>;
  trackId: z.ZodOptional<z.ZodString>;
}> = z.object({
  view: z.string().optional(),
  q: z.string().optional(),
  status: z.string().optional(),
  sort: z.string().optional(),
  offset: queryOffsetSchema,
  assigned: z.string().optional(),
  card: z.string().optional(),
  projectKey: z.string().optional(),
  project: z.string().optional(),
  trackSource: z.string().optional(),
  trackType: z.string().optional(),
  trackId: z.string().optional(),
});

/**
 * What the list is asked to show; nothing where the page is the Board. A
 * filter it does not know is none.
 */
export function listAsked({
  view,
  q,
  status,
  sort,
}: z.output<typeof boardQuerySchema>):
  { q?: string; status?: ActionItemStatus; sort?: "due" } | undefined {
  if (view !== "list") return undefined;
  const words = readInput.shape.q.catch(undefined).parse(q);
  const stands = actionItemStatusSchema.safeParse(status).data;
  return {
    ...(words ? { q: words } : {}),
    ...(stands ? { status: stands } : {}),
    ...(sort === "due" ? { sort } : {}),
  };
}
