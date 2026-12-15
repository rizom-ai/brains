import { z } from "@brains/utils/zod";

type BlueskyConfigSchema = z.ZodObject<{
  identifier: z.ZodString;
  appPassword: z.ZodString;
  pdsEndpoint: z.ZodDefault<z.ZodURL>;
}>;

/** The Bluesky account posts go out as. */
export const blueskyConfigSchema: BlueskyConfigSchema = z.object({
  /** The account's handle or DID. */
  identifier: z.string().min(1),
  /** An app password for the account; supply via ${ENV_VAR}, never a literal. */
  appPassword: z.string().min(1),
  /** The account's PDS; bsky.social reaches accounts hosted by Bluesky. */
  pdsEndpoint: z.url().default("https://bsky.social"),
});

export type BlueskyConfig = z.output<typeof blueskyConfigSchema>;
export type BlueskyConfigInput = z.input<typeof blueskyConfigSchema>;
