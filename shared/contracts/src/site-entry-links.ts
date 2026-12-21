import { z } from "@brains/utils/zod";
import { defineBusContract, type BusContract } from "./bus-contract";
import { httpUrlSchema } from "@brains/utils/http-url";

type SiteEntryLinksRequestSchema = z.ZodObject<
  Record<string, never>,
  z.core.$strict
>;

type SiteEntryLinksResponseSchema = z.ZodRecord<z.ZodString, z.ZodURL>;

/**
 * The pages of other brains' entries this brain links to, by their address
 * as a link writes it (`@yeehaa.io/post/x`), each to its page's URL.
 */
export const siteEntryLinksResponseSchema: SiteEntryLinksResponseSchema =
  z.record(z.string(), httpUrlSchema);

/**
 * Collected when a site builds, so a link to another brain's entry becomes
 * a link to its page. Answer in every process (`everyProcess`); builds run
 * in the worker. A brain with nothing to answer leaves such links as their
 * words.
 */
export const siteEntryLinksContract: BusContract<
  SiteEntryLinksRequestSchema,
  SiteEntryLinksResponseSchema,
  "collect"
> = defineBusContract({
  channel: "site:entry-links",
  request: z.strictObject({}),
  response: siteEntryLinksResponseSchema,
  delivery: "collect",
});
