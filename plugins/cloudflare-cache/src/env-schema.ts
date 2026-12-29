import type { EnvVarDecl } from "@brains/utils/env-schema";

/** Env vars consumed via brain.yaml interpolation for Cloudflare cache purges. */
export const cloudflareCacheEnvSchema: EnvVarDecl[] = [
  {
    name: "CLOUDFLARE_ZONE_ID",
    description: "Cloudflare cache purge",
  },
  {
    name: "CLOUDFLARE_CACHE_PURGE_TOKEN",
    sensitive: true,
    description: "A token scoped to Zone → Cache Purge on that zone only",
  },
];
