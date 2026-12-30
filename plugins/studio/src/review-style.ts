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
/** The same choices, as the writer of the answer has to follow them. */
const writing: Readonly<Record<Style, string>> = {
  concise:
    "Write at most 80 words in total: the conclusion, then each point in a few words. Leave out quotes, amounts and explanations, and offer the details.",
  plain: "Use everyday words and short sentences, without jargon.",
  examples: "Give a concrete example from the records.",
  "gaps-first":
    "Begin with what is missing or unresolved. Mention what is in order only after that.",
  numbers: "Show the calculation behind each figure.",
};
/**
 * How the answer itself is to be written. The review behind it follows the
 * choices too, but the person reads the answer.
 */
export function presentationOf(
  chosen: readonly Style[],
  drafting: boolean,
): { presentation?: string } {
  if (!chosen.length) return {};
  return {
    presentation: [
      "This person asked for project reviews to be written this way, and it goes before other advice on length and order.",
      ...chosen.map((choice) => writing[choice]),
      ...(drafting
        ? ["This is about your answer: give the proposed text itself whole."]
        : []),
    ].join(" "),
  };
}
export interface ReviewStyle {
  revision: number;
  choices: Style[];
}
export interface StyleResult extends ReviewStyle {
  /** What one message asked for, empty when it asked for nothing lasting. */
  suggestions?: Style[] | undefined;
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
const suggestions = z.array(style).max(5);
export const styleSuggestion: z.ZodType<{ suggestions: Style[] }> =
  z.strictObject({ suggestions });
export const styleResult: z.ZodType<StyleResult> = z.strictObject({
  ...fields,
  suggestions: suggestions.optional(),
});
export const styleRequest: z.ZodType<StyleRequest> = z
  .strictObject({
    kind: z.literal("review-style"),
    session: z.string().min(1).max(500),
    correction: z.string().trim().min(1).max(4000).optional(),
    save: reviewStyle.optional(),
  })
  .refine((r) => !(r.save && r.correction));
