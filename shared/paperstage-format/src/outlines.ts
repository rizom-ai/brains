import { defineJobContract, type JobContract } from "@brains/contracts";
import { z } from "@brains/utils/zod";
import { STAGE_NAME } from "paperstage";

type WriteOutlineInputSchema = z.ZodObject<{
  prompt: z.ZodString;
  stage: z.ZodString;
}>;

/** What a visitor asks for: their talk in a sentence or two, and its stage. */
export const writeOutlineInputSchema: WriteOutlineInputSchema = z.object({
  prompt: z.string().trim().min(10).max(600),
  stage: z.string().regex(STAGE_NAME),
});

export type WriteOutlineInput = z.output<typeof writeOutlineInputSchema>;

/** What the job writes: a title, a line on what it argues, and the outline's body. */
export const writtenOutlineSchema: z.ZodObject<{
  title: z.ZodString;
  description: z.ZodString;
  outline: z.ZodString;
}> = z.object({
  title: z.string().trim().min(1).max(80),
  description: z.string().trim().max(300),
  outline: z.string().min(1),
});

export type WrittenOutline = z.output<typeof writtenOutlineSchema>;

/**
 * Write a paperstage's outline from what a visitor said their talk is,
 * staged with the pieces the brain offers for the stage.
 */
export const writeOutlineJobContract: JobContract<WriteOutlineInputSchema> =
  defineJobContract({
    type: "paperstage:write-outline",
    input: writeOutlineInputSchema,
  });

/** A frontmatter value on one line, quoted. */
const quoted = (value: string): string =>
  JSON.stringify(value.replace(/\s+/g, " ").trim());

/** The outline as the editor holds it: its frontmatter, then its body. */
export function writtenOutlineFile(
  written: WrittenOutline,
  stage: string,
): string {
  return [
    "---",
    `title: ${quoted(written.title)}`,
    ...(written.description
      ? [`description: ${quoted(written.description)}`]
      : []),
    `stage: ${stage}`,
    "---",
    "",
    written.outline.trim(),
    "",
  ].join("\n");
}
