import { z } from "@brains/utils/zod";
export interface ReviewInput {
  kind:
    "meeting" | "decision" | "commitments" | "planning" | "expertise" | "retro";
  agenda: string;
  personal: boolean;
  since?: number | undefined;
}
export const reviewInput: z.ZodType<ReviewInput> = z.strictObject({
  kind: z.enum([
    "meeting",
    "decision",
    "commitments",
    "planning",
    "expertise",
    "retro",
  ]),
  agenda: z.string().trim().max(800),
  personal: z.boolean(),
  since: z.number().int().nonnegative().optional(),
});
export type PointKind = "decision" | "proposal" | "question" | "action";
export const pointKind: z.ZodType<PointKind> = z.enum([
  "decision",
  "proposal",
  "question",
  "action",
]);
export interface ReviewPoint {
  kind: PointKind;
  text: string;
  id: string;
  from: string;
  excerpt: string;
}
export interface ReviewView {
  points: ReviewPoint[];
  count: number;
  partial: boolean;
}
export const reviewView: z.ZodType<ReviewView> = z.object({
  points: z.array(
    z.object({
      kind: pointKind,
      text: z.string(),
      id: z.string(),
      from: z.string(),
      excerpt: z.string(),
    }),
  ),
  count: z.number().int(),
  partial: z.boolean(),
});
