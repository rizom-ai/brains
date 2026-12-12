import { escapeXml } from "@brains/utils/string-utils";
import { NOT_FOUND_ROUTE_PATH } from "./route-output-file";

export interface SitemapRoute {
  path: string;
}

interface SitemapEntry {
  url: string;
  lastmod: string;
  changefreq?:
    "always" | "hourly" | "daily" | "weekly" | "monthly" | "yearly" | "never";
  priority?: number;
}

/**
 * Generate sitemap.xml content from routes
 */
export function generateSitemap(
  routes: SitemapRoute[],
  baseUrl: string,
  lastmod: string = new Date().toISOString(),
): string {
  const entries: SitemapEntry[] = routes
    .filter((route) => route.path !== NOT_FOUND_ROUTE_PATH)
    .map((route) => ({
      url: `${baseUrl}${route.path}`,
      lastmod,
      // Homepage changes more frequently
      changefreq: route.path === "/" ? "daily" : "weekly",
      // Homepage has highest priority
      priority: route.path === "/" ? 1.0 : 0.8,
    }));

  const urlEntries = entries
    .map(
      (entry) => `  <url>
    <loc>${escapeXml(entry.url)}</loc>
    <lastmod>${entry.lastmod}</lastmod>${entry.changefreq ? `\n    <changefreq>${entry.changefreq}</changefreq>` : ""}${entry.priority !== undefined ? `\n    <priority>${entry.priority}</priority>` : ""}
  </url>`,
    )
    .join("\n");

  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urlEntries}
</urlset>
`;
}
