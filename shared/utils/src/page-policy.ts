import { ANALYTICS_CONNECT_SRC, ANALYTICS_SCRIPT_SRC } from "./analytics-csp";

/**
 * The Content-Security-Policy of a public page the brain renders itself (the
 * dashboard, the standalone Ask page): its own scripts, those carrying the
 * response's nonce, and the site's analytics. Never for a generated site page,
 * which holds whatever its owner put there.
 *
 * Styles may be inline: the pages inline their sheets and React sets style
 * attributes, which no nonce covers. Styles and fonts may come from any https
 * host, as an owner's theme imports them.
 */
export function publicPagePolicy(nonce: string): string {
  return [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}' ${ANALYTICS_SCRIPT_SRC}`,
    `connect-src 'self' ${ANALYTICS_CONNECT_SRC}`,
    "style-src 'self' 'unsafe-inline' https:",
    "font-src 'self' https: data:",
    "img-src 'self' https: data:",
    "object-src 'none'",
    "frame-src 'none'",
    "form-action 'self'",
    "base-uri 'none'",
    "frame-ancestors 'none'",
  ].join("; ");
}
