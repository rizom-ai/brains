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
 * address the asker did not verify confirms by mail before anything changes,
 * unless they are on the list already: then it is done, and the asker shows
 * nobody that it was.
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

type NewsletterConfirmedSchema = z.ZodObject<
  { email: z.ZodEmail },
  z.core.$strict
>;

/**
 * A reader followed the link the brain mailed them and is on the newsletter
 * now, for a plugin that asked for them and was told they still had to
 * confirm. It is their yes to the newsletter alone: nobody is put on another
 * list by it.
 */
export const newsletterConfirmedContract: BusContract<
  NewsletterConfirmedSchema,
  z.ZodVoid,
  "command"
> = defineBusContract({
  channel: "newsletter:confirmed",
  request: z.strictObject({ email: z.email() }),
  response: z.void(),
  delivery: "command",
});
