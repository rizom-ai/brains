import { z } from "@brains/utils/zod";

type LinkedinConfigSchema = z.ZodObject<{
  accessToken: z.ZodOptional<z.ZodString>;
  refreshToken: z.ZodOptional<z.ZodString>;
  organizationId: z.ZodOptional<z.ZodString>;
  apiVersion: z.ZodOptional<z.ZodString>;
}>;

/**
 * LinkedIn publishing: without an access token, the Anchor's publishing
 * connection is read at each publish.
 */
export const linkedinConfigSchema: LinkedinConfigSchema = z.object({
  accessToken: z.string().optional(),
  refreshToken: z.string().optional(),
  /** LinkedIn organization ID for posting as an organization (requires w_organization_social scope) */
  organizationId: z.string().optional(),
  /** LinkedIn REST API marketing version (YYYYMM) for versioned /rest endpoints */
  apiVersion: z
    .string()
    .regex(/^\d{6}$/)
    .optional(),
});

export type LinkedinConfig = z.output<typeof linkedinConfigSchema>;
export type LinkedinConfigInput = z.input<typeof linkedinConfigSchema>;
