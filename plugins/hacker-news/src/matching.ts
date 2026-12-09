import { decodeEntities } from "./html-text";

/** A domain-like token, with or without a scheme and path. */
const LINK_PATTERN =
  /(?:https?:\/\/)?(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,}(?:\/[^\s"'<>)\]]*)?/gi;

function hostOf(link: string): string | undefined {
  try {
    return new URL(link.includes("://") ? link : `https://${link}`).hostname
      .toLowerCase()
      .replace(/\.$/, "");
  } catch {
    return undefined;
  }
}

/** Whether a link points at one of the domains or a subdomain of one. */
export function hostMatches(link: string, domains: readonly string[]): boolean {
  const host = hostOf(link);
  if (!host) return false;
  return domains.some(
    (domain) => host === domain || host.endsWith(`.${domain}`),
  );
}

/**
 * The first link to one of the domains in a comment's markup, linked or
 * mentioned bare, as an address with its scheme.
 */
export function matchedLinkIn(
  html: string,
  domains: readonly string[],
): string | undefined {
  const text = decodeEntities(html);
  const match = [...text.matchAll(LINK_PATTERN)]
    .map(([link]) => link.replace(/[.,;:!?]+$/, ""))
    .find((link) => hostMatches(link, domains));
  if (!match) return undefined;
  return match.includes("://") ? match : `https://${match}`;
}
