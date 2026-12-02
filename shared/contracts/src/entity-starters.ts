import { z } from "@brains/utils/zod";
import { defineBusContract, type BusContract } from "./bus-contract";
import { jsonObjectSchema } from "./json";

/*
 * A new entry of a type can start from a starter instead of an empty
 * editor. Any installed package may offer starters for a type, its own or
 * another package's: the forms a package can hold submissions for are its
 * starters for the `form` type. Studio asks every package for the type it
 * creates, so each answers only for the types it has starters for.
 */

type EntityStartersRequestSchema = z.ZodObject<
  { entityType: z.ZodString },
  z.core.$strict
>;

export const entityStartersRequestSchema: EntityStartersRequestSchema =
  z.strictObject({ entityType: z.string().trim().min(1).max(100) });

type EntityStarterSchema = z.ZodObject<
  {
    id: z.ZodString;
    label: z.ZodString;
    description: z.ZodString;
    fields: typeof jsonObjectSchema;
    body: z.ZodOptional<z.ZodString>;
  },
  z.core.$strict
>;

/** One way to start a new entry: what the chooser shows, and what the
 * editor opens filled with. */
export const entityStarterSchema: EntityStarterSchema = z.strictObject({
  id: z.string().regex(/^[a-z][a-z0-9-]{0,63}$/),
  label: z.string().trim().min(1).max(120),
  /** One line on what it starts. */
  description: z.string().trim().min(1).max(300),
  /** The new entry's fields, as its frontmatter holds them. */
  fields: jsonObjectSchema,
  /** Its body, for a type with one. */
  body: z.string().max(20000).optional(),
});
export type EntityStarter = z.output<typeof entityStarterSchema>;

export const entityStartersResponseSchema: z.ZodArray<EntityStarterSchema> = z
  .array(entityStarterSchema)
  .max(20);

/** The starters a package offers for one type; none for any other. */
export const entityStartersContract: BusContract<
  EntityStartersRequestSchema,
  typeof entityStartersResponseSchema,
  "collect"
> = defineBusContract({
  channel: "entities:starters",
  request: entityStartersRequestSchema,
  response: entityStartersResponseSchema,
  delivery: "collect",
});
