import { siteEdgePurgeContract } from "@brains/contracts";
import {
  defineServicePlugin,
  z,
  type ServicePackageDefinition,
} from "@brains/sdk/services";
import { serviceRuntime } from "@brains/sdk/internal/service-runtime";

const cloudflareCacheConfigSchema: z.ZodObject<
  { zoneId: z.ZodString; apiToken: z.ZodString },
  z.core.$strict
> = z.strictObject({
  zoneId: z.string().trim().min(1).describe("The site's Cloudflare zone id"),
  apiToken: z
    .string()
    .trim()
    .min(1)
    .describe("A token allowed to purge that zone's cache, and nothing else"),
});

export type CloudflareCacheConfigInput = z.input<
  typeof cloudflareCacheConfigSchema
>;

export interface CloudflareCacheDeps {
  fetch?: (url: string, init?: RequestInit) => Promise<Response>;
}

/**
 * Empties the site's Cloudflare cache after each production build, so
 * pages the edge keeps (`http.edgeCacheSeconds`) never outlive a publish.
 * A refused purge is logged, not thrown: the build has published, and the
 * edge's copies expire on their own.
 */
export function createCloudflareCachePackage(
  deps: CloudflareCacheDeps = {},
): ServicePackageDefinition<typeof cloudflareCacheConfigSchema> {
  const send =
    deps.fetch ?? ((url, init): Promise<Response> => fetch(url, init));
  return defineServicePlugin(
    { id: "cloudflare-cache", config: cloudflareCacheConfigSchema },
    {
      subscriptions: (context) => {
        const { config } = context;
        const runtime = serviceRuntime(context);
        // Answered in every process: builds run in the worker.
        runtime.answer(
          siteEdgePurgeContract,
          async (): Promise<void> => {
            const response = await send(
              `https://api.cloudflare.com/client/v4/zones/${encodeURIComponent(config.zoneId)}/purge_cache`,
              {
                method: "POST",
                headers: {
                  Authorization: `Bearer ${config.apiToken}`,
                  "Content-Type": "application/json",
                },
                body: JSON.stringify({ purge_everything: true }),
              },
            ).catch((error: unknown) => error);
            if (!(response instanceof Response) || !response.ok)
              runtime.logger.warn(
                "Cloudflare cache purge failed; cached pages expire on their own",
                {
                  status:
                    response instanceof Response ? response.status : "network",
                },
              );
          },
          { everyProcess: true },
        );
        return [];
      },
    },
  );
}

const cloudflareCachePackage: ServicePackageDefinition<
  typeof cloudflareCacheConfigSchema
> = createCloudflareCachePackage();

export default cloudflareCachePackage;
