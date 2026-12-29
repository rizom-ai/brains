import { z } from "./zod";

/**
 * A web page's address: absolute, and `http:` or `https:` only. What another
 * brain names as a page is opened in a person's browser and linked from the
 * site, so a `javascript:`, `data:` or `file:` address is refused, however
 * it is cased or spaced.
 */
export const httpUrlSchema: z.ZodURL = z.url({ protocol: /^https?$/ });
