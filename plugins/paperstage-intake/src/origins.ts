import { previewOriginFor } from "@brains/forms";
import type { ServiceRuntime } from "@brains/sdk/internal/service-runtime";

/** What says where the brain is served, as it was configured. */
export type SiteAddress = Pick<
  ServiceRuntime,
  "siteUrl" | "localSiteUrl" | "preferLocalUrls"
>;

/** The brain's own address, as configured: its domain, or its local one while
 * it runs on this machine. */
export function configuredOrigin(runtime: SiteAddress): string | undefined {
  const configured =
    (runtime.preferLocalUrls ? runtime.localSiteUrl : runtime.siteUrl) ??
    runtime.localSiteUrl ??
    runtime.siteUrl;
  return configured ? new URL(configured).origin : undefined;
}

/**
 * Every address the brain serves its pages at: its own, the `www` one a
 * deployment adds beside a domain, and the preview's. All follow from the
 * configuration, so a mail may lead to them; a request's Host may only pick
 * among them.
 */
export function ownOrigins(
  runtime: SiteAddress & Pick<ServiceRuntime, "previewUrl">,
): readonly string[] {
  const origin = configuredOrigin(runtime);
  if (!origin) return [];
  const { protocol, host } = new URL(origin);
  const preview = previewOriginFor(origin, runtime.previewUrl);
  return [
    origin,
    ...(protocol === "https:" ? [`https://www.${host}`] : []),
    ...(preview ? [new URL(preview).origin] : []),
  ];
}
