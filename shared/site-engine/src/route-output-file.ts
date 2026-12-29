/**
 * A site's not-found page: a route at this path is written as `404.html`,
 * which the brain's web server answers every unknown path with (status 404).
 * It stays out of the sitemap.
 */
export const NOT_FOUND_ROUTE_PATH = "/404";

/** The file a route's page is written to, relative to the site's output. */
export function routeOutputFile(routePath: string): string {
  if (routePath === "/") return "index.html";
  if (routePath === NOT_FOUND_ROUTE_PATH) return "404.html";
  return `${routePath.slice(1).replace(/\/$/, "")}/index.html`;
}
