import { z } from "@brains/utils/zod";
import { defineBusContract, type BusContract } from "./bus-contract";

// The public reading surface needs neither capture provenance nor ask counts.
const source: z.ZodObject<{
  title: z.ZodString;
  url: z.ZodNullable<z.ZodString>;
  brain: z.ZodNullable<z.ZodObject<{ name: z.ZodString }>>;
}> = z.object({
  title: z.string(),
  url: z.string().nullable(),
  brain: z.object({ name: z.string() }).nullable(),
});
const published: z.ZodObject<{
  faqs: z.ZodArray<
    z.ZodObject<{
      id: z.ZodString;
      question: z.ZodString;
      answer: z.ZodString;
      sources: z.ZodArray<typeof source>;
    }>
  >;
}> = z.object({
  faqs: z.array(
    z.object({
      id: z.string(),
      question: z.string(),
      answer: z.string(),
      sources: z.array(source),
    }),
  ),
});
const request: z.ZodObject<
  Record<string, never>,
  z.core.$strict
> = z.strictObject({});
export type PublishedQuestion = z.output<typeof published>["faqs"][number];

/** Ranked, published, public FAQs. Reading these never starts a guest turn. */
export const publishedQuestionsContract: BusContract<
  typeof request,
  typeof published,
  "request"
> = defineBusContract({
  channel: "faq:published-questions",
  request,
  response: published,
  delivery: "request",
});
