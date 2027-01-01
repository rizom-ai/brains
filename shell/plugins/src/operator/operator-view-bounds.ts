import { z } from "@brains/utils/zod";

/**
 * The bounds every operator view is measured against.
 *
 * These are the contract, not an implementation detail of validating it. An
 * author reading `readonly title?: string` cannot see that the string is
 * trimmed and has room for 160 characters; past that the runtime shortens what
 * it shows, as `operator-view-fit` describes.
 */

/**
 * An identifier: trimmed, and never empty. It has no upper bound, because one
 * cut short would name something else: what people named decides how long it is.
 */
export const operatorIdentifierSchema: z.ZodString = z.string().trim().min(1);

/** A visible name: trimmed, 1–160 characters. */
export const operatorLabelSchema: z.ZodString = z
  .string()
  .trim()
  .min(1)
  .max(160);

/**
 * Body text, in three sizes. Unlike identifiers and labels these are content
 * rather than names, so they are neither trimmed nor required to be non-empty.
 */
export const operatorShortTextSchema: z.ZodString = z.string().max(500);
export const operatorTextSchema: z.ZodString = z.string().max(4_000);
export const operatorLongTextSchema: z.ZodString = z.string().max(100_000);

/** A position within a view, as a fraction of its extent. */
export const operatorCoordinateSchema: z.ZodNumber = z
  .number()
  .finite()
  .min(0)
  .max(1);

/**
 * Tone and scalar, and the leaf blocks built from them.
 *
 * Each type below is the output of the schema beside it rather than a second
 * declaration of the same shape. The annotation `--isolatedDeclarations`
 * requires names the Zod kinds, not the bounds, so a limit still lives in
 * exactly one place — and an author can import the schema to check against it
 * rather than learning the limit from a rejected view.
 */

export const operatorToneSchema: z.ZodEnum<{
  good: "good";
  warn: "warn";
  neutral: "neutral";
  error: "error";
}> = z.enum(["good", "warn", "neutral", "error"]);
export type OperatorTone = z.output<typeof operatorToneSchema>;

export const operatorScalarSchema: z.ZodUnion<
  readonly [z.ZodString, z.ZodNumber, z.ZodBoolean, z.ZodNull]
> = z.union([
  z.string().max(2_000),
  z.number().finite(),
  z.boolean(),
  z.null(),
]);
export type OperatorScalar = z.output<typeof operatorScalarSchema>;
