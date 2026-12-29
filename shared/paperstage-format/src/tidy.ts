import { defineJobContract, type JobContract } from "@brains/contracts";
import { z } from "@brains/utils/zod";
import { STAGE_NAME } from "paperstage";

/** The longest outline the editor holds, and so the longest one tidied. */
const MAX_OUTLINE = 60000;

type TidyOutlineInputSchema = z.ZodObject<{
  outline: z.ZodString;
  stage: z.ZodString;
}>;

/** What a visitor sends to be tidied: their outline's body, and its stage. */
export const tidyOutlineInputSchema: TidyOutlineInputSchema = z.object({
  outline: z.string().trim().min(1).max(MAX_OUTLINE),
  stage: z.string().regex(STAGE_NAME),
});

export type TidyOutlineInput = z.output<typeof tidyOutlineInputSchema>;

/** What the job hands back: the same words, arranged in layers. */
export const tidiedOutlineSchema: z.ZodObject<{ outline: z.ZodString }> =
  z.object({ outline: z.string().min(1) });

export type TidiedOutline = z.output<typeof tidiedOutlineSchema>;

/**
 * Tidy an outline into layers: what stays on screen, what turns over, what
 * waits behind as detail. It rearranges; it does not rewrite.
 */
export const tidyOutlineJobContract: JobContract<TidyOutlineInputSchema> =
  defineJobContract({
    type: "paperstage:tidy-outline",
    input: tidyOutlineInputSchema,
  });

/** A line's words alone: its markdown marks and spacing read past. */
function plainWords(line: string): string {
  return line
    .replace(/^\s*(?:>\s*note:|>|#{1,6}|[-*+]|\d+[.)])\s+/i, "")
    .replace(/[*_`]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * The lines of words an outline says, outside its directives and its
 * headings: what tidying may move but never change, add or drop.
 */
export function outlineWords(outline: string): string[] {
  return outline
    .replace(/<!--[\s\S]*?-->/g, "")
    .split("\n")
    .filter((line) => !/^\s*#{1,6}\s/.test(line))
    .map(plainWords)
    .filter((line) => line !== "" && !/^-{3,}$/.test(line));
}

/** An outline's `##` headings, in order: the screens tidying keeps. */
export function outlineHeadings(outline: string): string[] {
  return outline.split("\n").flatMap((line) => {
    const heading = /^##\s+(.+)$/.exec(line);
    return heading?.[1] ? [plainWords(heading[1])] : [];
  });
}
