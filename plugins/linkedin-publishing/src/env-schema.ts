import type { EnvVarDecl } from "@brains/utils/env-schema";

/** Env vars consumed via brain.yaml interpolation for LinkedIn publishing. */
export const linkedInPublishingEnvSchema: EnvVarDecl[] = [
  {
    name: "LINKEDIN_PUBLISHING_CLIENT_ID",
    description: "LinkedIn publishing",
  },
  {
    name: "LINKEDIN_PUBLISHING_CLIENT_SECRET",
    sensitive: true,
    description: "LinkedIn publishing",
  },
];
