import type { EnvVarDecl } from "@brains/utils/env-schema";

/** Deployment secret for per-account plugin settings and the Matrix keys the brain holds. */
export const authServiceEnvSchema: EnvVarDecl[] = [
  {
    name: "ACCOUNT_SETTINGS_ENCRYPTION_KEY",
    sensitive: true,
    description:
      "Encrypts per-account plugin settings and the Matrix keys the brain holds",
  },
];
