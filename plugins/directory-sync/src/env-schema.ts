import type { EnvVarDecl } from "@brains/utils/env-schema";

/**
 * Env vars consumed via brain.yaml interpolation for git sync auth.
 *
 * Not required: a brain without a content repo needs no credential, and this
 * static list cannot see whether a remote is configured. A remote that needs
 * one says so at its first network operation.
 */
export const directorySyncEnvSchema: EnvVarDecl[] = [
  {
    name: "GIT_SYNC_TOKEN",
    required: false,
    sensitive: true,
    description: "Git sync",
  },
];
