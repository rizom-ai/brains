import type {
  RouteDefinition,
  SectionDefinition,
} from "@brains/site-composition";
import { normalizeJsonValue, type SiteImageLookup } from "@brains/site-engine";
import type { ContentVisibility } from "@brains/sdk/internal/service-runtime";
import { enrichWithUrls } from "./content-enrichment";
import type { SiteContentResolutionOptions } from "./site-content-contracts";
import type { BuildPipelineContext } from "./build-pipeline-context";

export interface SiteContentResolverOptions {
  pipelineContext: Pick<BuildPipelineContext, "services" | "entityDisplay">;
  imageBuildService?: SiteImageLookup | null | undefined;
  siteUrl?: string | undefined;
  /** Ends preparing images the section names when the build is cancelled. */
  signal?: AbortSignal | undefined;
}

export async function resolveSiteSectionContent(
  section: SectionDefinition,
  route: Pick<RouteDefinition, "id">,
  publishedOnly: boolean,
  visibilityScope: ContentVisibility,
  options: SiteContentResolverOptions,
): Promise<unknown> {
  if (!section.template) {
    return section.content ?? null;
  }

  const templateName = section.template;
  // Every section offers its own saved content at `${route}:${section}`.
  // A datasource-backed section carries it too, so a template that opts into
  // an overlay (contentOverlaySchema/overlayFormatter) can merge authored
  // copy over live data. Templates without an overlay ignore it — the
  // datasource still wins and the entity is never read.
  const savedContent = {
    entityType: "site-content",
    entityId: `${route.id}:${section.id}`,
  } as const;
  const { services } = options.pipelineContext;
  // Once a section's copy is started in the brain, the site package's
  // default is never shown: a text the owner deleted leaves its section out.
  const fallback = (await services.isCopyStarted(savedContent.entityId))
    ? undefined
    : section.content;
  const resolutionOptions: SiteContentResolutionOptions = section.dataQuery
    ? {
        dataParams: section.dataQuery,
        savedContent,
        fallback,
        publishedOnly,
        visibilityScope,
      }
    : {
        savedContent,
        fallback,
        visibilityScope,
      };

  const content = await services.resolveTemplateContent(
    templateName,
    resolutionOptions,
  );
  if (!content) {
    // With no default to show instead, a text that is there but cannot be
    // read must stop the build, not drop its section from the page.
    if (
      fallback === undefined &&
      section.dataQuery === undefined &&
      (await services.hasSavedContent(savedContent.entityId))
    )
      throw new Error(
        `The saved text ${savedContent.entityId} does not fit its section`,
      );
    return null;
  }

  const normalizedContent = normalizeJsonValue(content);
  return enrichWithUrls(normalizedContent, {
    pipelineContext: options.pipelineContext,
    imageBuildService: options.imageBuildService,
    siteUrl: options.siteUrl,
    signal: options.signal,
  });
}
