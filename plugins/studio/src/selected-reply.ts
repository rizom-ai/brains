import { z } from "@brains/utils/zod";
export interface ReplyReview {
  statements: Statement[];
  requirements?: string[] | undefined;
}
export interface Statement {
  kind: "answer" | "acknowledgement" | "promise" | "decline" | "question";
  quote: string;
}
const statementsArray = z
  .array(
    z.strictObject({
      kind: z.enum([
        "answer",
        "acknowledgement",
        "promise",
        "decline",
        "question",
      ]),
      quote: z.string().trim().min(1).max(500),
    }),
  )
  .max(8);
export const statements: z.ZodType<{ statements: Statement[] }> =
  z.strictObject({ statements: statementsArray });
export const replyReview: z.ZodType<ReplyReview> = z.strictObject({
  statements: statementsArray,
  requirements: z.array(z.string().max(800)).max(30).optional(),
});
export function reportedStatements(
  text: string,
  answer: { statements: Statement[] },
): Statement[] {
  return answer.statements.filter(
    ({ quote }, i, all) =>
      text.includes(quote) && all.findIndex((s) => s.quote === quote) === i,
  );
}
