import {
  createSiteImageRenderer,
  createSiteLinkResolver,
  type SiteImageMap,
} from "@brains/site-engine";
import { markdownToHtml } from "@rizom/brain-ui/internal";

/**
 * Root-relative addresses joined to the site's: a feed reader has no page
 * to resolve them against. Fragments, other schemes and protocol-relative
 * addresses are left as they are.
 */
export function absoluteAddresses(html: string, siteUrl: string): string {
  const root = siteUrl.replace(/\/+$/u, "");
  const absolute = (url: string): string =>
    url.startsWith("/") && !url.startsWith("//") ? `${root}${url}` : url;
  return html
    .replace(
      /\b(href|src)="([^"]*)"/gu,
      (_match, attribute: string, url: string) =>
        `${attribute}="${absolute(url)}"`,
    )
    .replace(/\bsrcset="([^"]*)"/gu, (_match, candidates: string) => {
      const each = candidates.split(",").map((candidate) => {
        const [url = "", ...descriptors] = candidate.trim().split(/\s+/u);
        return [absolute(url), ...descriptors].join(" ");
      });
      return `srcset="${each.join(", ")}"`;
    });
}

/**
 * A body as a feed carries it: HTML rendered as the site's pages render it,
 * links to entries and images resolved, every address absolute.
 */
export function createFeedMarkdownRenderer(options: {
  links: Readonly<Record<string, string>>;
  images: SiteImageMap;
  siteUrl: string;
}): (markdown: string) => string {
  const wikiLinkResolver = createSiteLinkResolver(options.links);
  const imageRenderer = createSiteImageRenderer(options.images);
  return (markdown) =>
    absoluteAddresses(
      markdownToHtml(markdown, { imageRenderer, wikiLinkResolver }),
      options.siteUrl,
    );
}
