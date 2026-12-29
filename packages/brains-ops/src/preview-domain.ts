import { derivePreviewDomain as deriveSitePreviewDomain } from "@brains/site-composition";

export interface PreviewDomainOptions {
  sharedDomain?: string | undefined;
}

/**
 * Public operator-facing wrapper around the runtime's preview-domain rule.
 * Keeping deploy resolution on this function prevents DNS, proxy, and runtime
 * metadata from drifting onto different host shapes.
 */
export function derivePreviewDomain(
  domain: string,
  options: PreviewDomainOptions = {},
): string {
  return deriveSitePreviewDomain(domain, options);
}

/** The issuer and the deployed proxy must agree on every alias. */
export function derivePilotAliases(
  domain: string,
  options: { sharedDomain: string; sharedZone: boolean },
): { previewDomain: string; wwwDomain: string } {
  const suffix = options.sharedDomain.replace(/^\./, "").toLowerCase();
  return {
    previewDomain: derivePreviewDomain(domain, options),
    wwwDomain:
      options.sharedZone && domain.toLowerCase().endsWith(`.${suffix}`)
        ? ""
        : `www.${domain}`,
  };
}
