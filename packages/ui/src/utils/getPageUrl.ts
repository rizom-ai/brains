/** Page one keeps the original URL, including any trailing slash. */
export function getPageUrl(baseUrl: string, page: number): string {
  if (page === 1) return baseUrl;
  const base = baseUrl.endsWith("/") ? baseUrl.slice(0, -1) : baseUrl;
  return `${base}/page/${page}`;
}
