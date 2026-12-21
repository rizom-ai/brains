import { z } from "@brains/utils/zod";

/** Field shapes every chat contract builds its schemas from. */
export type Loose<Shape extends z.ZodRawShape> = z.ZodObject<
  Shape,
  z.core.$loose
>;
export type Strict<Shape extends z.ZodRawShape> = z.ZodObject<
  Shape,
  z.core.$strict
>;

export const chatIdSchema: z.ZodString = z.string().trim().min(1).max(256);
export const chatUploadIdSchema: z.ZodString = z
  .string()
  .regex(
    /^upload-[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i,
  );
export const chatTitleSchema: z.ZodString = z.string().trim().min(1).max(48);
export const chatTimestampSchema: z.ZodString = z.string().datetime();
export const chatRelativeUrlSchema: z.ZodString = z
  .string()
  .regex(/^\/(?!\/)/)
  .max(2_048);
export const chatLinkUrlSchema: z.ZodString = z
  .string()
  .regex(/^(?:\/(?!\/)|https?:\/\/)/)
  .max(2_048);
