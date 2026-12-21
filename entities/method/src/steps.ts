import { z } from "@brains/sdk/entities";
import { toString } from "mdast-util-to-string";
import { remark } from "remark";

const markdown = remark();
const step: z.ZodObject<{
  number: z.ZodNumber;
  title: z.ZodString;
  instructions: z.ZodString;
}> = z.object({
  number: z.number().int().positive(),
  title: z.string().trim(),
  instructions: z.string(),
});

export const methodStepsSchema: z.ZodArray<typeof step> = z
  .array(step)
  .min(1, "Start the first step with a heading like ‘## 1. Gather evidence’.")
  .superRefine((steps, context) => {
    for (const [index, current] of steps.entries()) {
      const label = `## ${current.number}. ${current.title}`.trimEnd();
      if (current.number !== index + 1) {
        context.addIssue({
          code: "custom",
          path: [index, "number"],
          message: `Expected step ${index + 1}, found ‘${label}’.`,
        });
        break;
      }
      if (!current.title || !current.instructions.trim()) {
        context.addIssue({
          code: "custom",
          path: [index, current.title ? "instructions" : "title"],
          message: current.title
            ? `Add instructions under ‘${label}’.`
            : `Give ‘${label}’ a title after its number.`,
        });
      }
    }
  });

export type MethodStep = z.output<typeof step>;

/**
 * A reading view, never a second stored copy. Only top-level headings can
 * open or close steps. Slice the source so tables, templates, indentation
 * and lower headings remain exactly as the author wrote them.
 */
export function parseMethodSteps(body: string): MethodStep[] {
  const headings = markdown
    .parse(body)
    .children.flatMap((node) =>
      node.type === "heading" && node.depth <= 2 ? [node] : [],
    );
  const steps: MethodStep[] = [];
  let ended = false;
  for (const [index, heading] of headings.entries()) {
    const label = toString(heading, { includeHtml: false }).trim();
    const match =
      heading.depth === 2 ? /^(\d+)\.(?:\s+(.+))?$/u.exec(label) : null;
    if (!match) {
      if (steps.length) ended = true;
      continue;
    }
    if (ended) {
      throw new z.ZodError([
        {
          code: "custom",
          path: ["body"],
          message: `Keep ‘${label}’ with the other steps. Use ### for a subsection within a step.`,
        },
      ]);
    }
    const instructions = body
      .slice(
        heading.position?.end.offset,
        headings[index + 1]?.position?.start.offset,
      )
      .replace(/^(?:[ \t]*\r?\n)+|(?:\r?\n)+$/gu, "");
    steps.push({
      number: Number(match[1]),
      title: match[2] ?? "",
      instructions,
    });
  }
  return methodStepsSchema.parse(steps);
}
