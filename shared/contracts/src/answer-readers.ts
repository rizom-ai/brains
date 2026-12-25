import { z } from "@brains/utils/zod";

/**
 * Who could read the answer of the turn that started something, kept with
 * what it started: a job that ends later may only be reported to them.
 */
export const answerReadersSchema: z.ZodDiscriminatedUnion<
  [
    z.ZodObject<{ kind: z.ZodLiteral<"asker"> }>,
    z.ZodObject<{
      kind: z.ZodLiteral<"place">;
      permissionLevel: z.ZodEnum<{ public: "public"; trusted: "trusted" }>;
      groupId: z.ZodOptional<z.ZodString>;
    }>,
  ]
> = z.discriminatedUnion("kind", [
  /** Nobody but whoever asked. */
  z.object({ kind: z.literal("asker") }),
  /** Everyone in a shared place, by what the lowest of them may see. */
  z.object({
    kind: z.literal("place"),
    permissionLevel: z.enum(["public", "trusted"]),
    /** The people group they all are in, when the turn read along with it. */
    groupId: z.string().min(1).optional(),
  }),
]);

export type AnswerReaders = z.output<typeof answerReadersSchema>;
