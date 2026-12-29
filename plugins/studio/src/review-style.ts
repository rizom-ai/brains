import { z } from "@brains/utils/zod";

// Only these presentation choices can reach a future review. Never keep correction text or model prose.
const choices = [
  "concise",
  "plain",
  "examples",
  "gaps-first",
  "numbers",
] as const;
const style = z.enum(choices);
export type Style = (typeof choices)[number];
export const styles: Readonly<Record<Style, string>> = {
  concise: "Keep answers short",
  plain: "Use plain language",
  examples: "Include a concrete example from the records",
  "gaps-first": "Lead with missing evidence",
  numbers: "Show calculations behind figures",
};
export interface ReviewStyle {
  revision: number;
  choices: Style[];
}
export interface StyleResult extends ReviewStyle {
  suggestion?: Style | "none" | undefined;
}
export interface StyleRequest {
  kind: "review-style";
  session: string;
  correction?: string | undefined;
  save?: ReviewStyle | undefined;
}
const fields = {
  revision: z.number().int().nonnegative(),
  choices: z
    .array(style)
    .max(5)
    .refine((list) => new Set(list).size === list.length),
};
export const reviewStyle: z.ZodType<ReviewStyle> = z.strictObject(fields);
const suggestion = style.or(z.literal("none"));
export const styleSuggestion: z.ZodType<{ suggestion: Style | "none" }> =
  z.strictObject({ suggestion });
export const styleResult: z.ZodType<StyleResult> = z.strictObject({
  ...fields,
  suggestion: suggestion.optional(),
});
export const styleRequest: z.ZodType<StyleRequest> = z
  .strictObject({
    kind: z.literal("review-style"),
    session: z.string().min(1).max(500),
    correction: z.string().trim().min(1).max(4000).optional(),
    save: reviewStyle.optional(),
  })
  .refine((r) => !(r.save && r.correction));
