import { z } from "@brains/utils/zod";
import { defineBusContract, type BusContract } from "./bus-contract";

type NewsletterSubscriberChangeSchema = z.ZodObject<
  {
    action: z.ZodEnum<{ subscribe: "subscribe"; unsubscribe: "unsubscribe" }>;
    email: z.ZodEmail;
    confirmed: z.ZodOptional<z.ZodBoolean>;
  },
  z.core.$strict
>;

/**
 * Add a reader to the brain's newsletter, or take one off. A reader whose
 * address the asker did not verify confirms by mail before anything changes.
 */
export const newsletterSubscriberChangeSchema: NewsletterSubscriberChangeSchema =
  z.strictObject({
    action: z.enum(["subscribe", "unsubscribe"]),
    email: z.email(),
    /** The asker proved the address is the reader's own, with a mailed link. */
    confirmed: z.boolean().optional(),
  });

type NewsletterSubscriberChangeResultSchema = z.ZodObject<
  {
    status: z.ZodEnum<{
      done: "done";
      confirming: "confirming";
      failed: "failed";
    }>;
  },
  z.core.$strict
>;

/** Done, waiting for the reader to confirm by mail, or refused: a refusal
 * carries no address. */
export const newsletterSubscriberChangeResultSchema: NewsletterSubscriberChangeResultSchema =
  z.strictObject({ status: z.enum(["done", "confirming", "failed"]) });

export type NewsletterSubscriberChange = z.output<
  typeof newsletterSubscriberChangeSchema
>;
export type NewsletterSubscriberChangeResult = z.output<
  typeof newsletterSubscriberChangeResultSchema
>;

/**
 * Change the newsletter's list from another plugin; the configured
 * newsletter provider answers it. A brain with no provider leaves it
 * unanswered, and the asker keeps the change until one is set up.
 */
export const newsletterSubscribersContract: BusContract<
  NewsletterSubscriberChangeSchema,
  NewsletterSubscriberChangeResultSchema,
  "request"
> = defineBusContract({
  channel: "newsletter:subscribers",
  request: newsletterSubscriberChangeSchema,
  response: newsletterSubscriberChangeResultSchema,
  delivery: "request",
});
