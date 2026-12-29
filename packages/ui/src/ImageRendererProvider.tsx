import { createElement as h, type JSX } from "react";
import { useContext } from "react";
import type { ReactNode } from "react";
import {
  markdownToHtml,
  type ImageRenderer,
  type WikiLinkResolver,
} from "./markdown-html";
import { sharedContext } from "./shared-context";

/**
 * Context for sharing the ImageRenderer during SSR.
 * Same pattern as HeadProvider — the site builder provides the renderer
 * during build-time rendering, and templates access it via hooks, from
 * whichever copy of this library they import.
 */
const ImageRendererContext = sharedContext<ImageRenderer | null>(
  "image-renderer@1",
  null,
);

export interface ImageRendererProviderProps {
  imageRenderer: ImageRenderer | null | undefined;
  children: ReactNode;
}

/**
 * Provider that makes an ImageRenderer available to child components during SSR.
 */
export function ImageRendererProvider({
  imageRenderer,
  children,
}: ImageRendererProviderProps): JSX.Element {
  return h(
    ImageRendererContext.Provider,
    { value: imageRenderer ?? null },
    children,
  );
}

/**
 * Hook to access the ImageRenderer from context.
 * Returns null if no renderer is available (e.g. outside a build context).
 */
export function useImageRenderer(): ImageRenderer | null {
  return useContext(ImageRendererContext);
}

/**
 * Context for links to entries during SSR: the site builder provides a
 * resolver that knows every entry's page; templates read it through
 * useMarkdownToHtml.
 */
const WikiLinkResolverContext = sharedContext<WikiLinkResolver | null>(
  "wiki-link-resolver@1",
  null,
);

/** Makes a resolver of links to entries available to templates during SSR. */
export function WikiLinkResolverProvider({
  wikiLinkResolver,
  children,
}: {
  wikiLinkResolver: WikiLinkResolver | null | undefined;
  children: ReactNode;
}): JSX.Element {
  return h(
    WikiLinkResolverContext.Provider,
    { value: wikiLinkResolver ?? null },
    children,
  );
}

/**
 * Hook that returns a markdownToHtml function with image optimization.
 *
 * When an ImageRenderer is available (during site builds), inline
 * entity://image references are resolved to optimized <img srcset="...">.
 * When no renderer is available, falls back to standard markdownToHtml.
 *
 * @example
 * ```tsx
 * const toHtml = useMarkdownToHtml();
 * const htmlContent = toHtml(post.body);
 * ```
 */
export function useMarkdownToHtml(): (markdown: string) => string {
  const imageRenderer = useImageRenderer();
  const wikiLinkResolver = useContext(WikiLinkResolverContext);
  return (markdown: string): string =>
    markdownToHtml(markdown, {
      ...(imageRenderer ? { imageRenderer } : {}),
      // Links to entries become links to their pages.
      ...(wikiLinkResolver ? { wikiLinkResolver } : {}),
    });
}
