/**
 * What a page's Content-Security-Policy allows so the site's analytics count
 * it: Cloudflare Web Analytics loads its beacon from one host and reports to
 * another (or to the page's own `/cdn-cgi/rum` when Cloudflare injects it).
 * A page with its own policy adds these, the way a site page, which has
 * none, already lets them through.
 */
export const ANALYTICS_SCRIPT_SRC = "https://static.cloudflareinsights.com";
export const ANALYTICS_CONNECT_SRC = "https://cloudflareinsights.com";
