import {
  siteBuildStagingContract,
  siteEdgePurgeContract,
  keptHereReason,
} from "@brains/contracts";
import { EntityUrlGenerator } from "@brains/site-composition";
import type { PreparedSiteBuild } from "@brains/site-engine";
import type { Logger } from "@brains/utils/logger";
import type { ProgressCallback } from "@brains/utils/progress";
import { CallbackProgressReporter } from "@brains/utils/progress";
import { getErrorMessage } from "@brains/utils/error";
import { randomUUID } from "crypto";
import { join } from "path";
import type {
  BuildResult,
  SiteBuildDiagnostic,
  SiteBuildDiagnosticCode,
  SiteBuilderOptions,
} from "../types/site-builder-types";
import { SiteBuilderOptionsSchema } from "../types/site-builder-types";
import type { SiteBuildStagingPayload } from "../types/job-types";
import { collectBuildRoutes, withGatheredPages } from "./collect-build-routes";
import { createBuildContext } from "./create-build-context";
import { createStaticSiteBuilder } from "./create-static-site-builder";
import { generateSiteRoutes } from "./generate-site-routes";
import { prepareSiteBuild } from "./prepare-site-build";
import { prepareSiteImages } from "./prepare-site-images";
import { runStaticSiteBuild } from "./run-static-site-build";
import { createFeedMarkdownRenderer } from "./feed-markdown";
import {
  computeSiteInputFingerprint,
  RENDERER_PROCESS_IDENTITY,
} from "./site-input-fingerprint";
import type { BuildPipelineContext } from "./build-pipeline-context";
import {
  createCancelledBuildResult,
  createFailedBuildResult,
  createSuccessfulBuildResult,
} from "./site-build-result";
import {
  formatSiteBuildDiagnostic,
  preflightSiteBuild,
} from "./preflight-site-build";
import type { StaticSiteBuilderFactory } from "./static-site-builder";
import { writeSiteBuildSeoFiles } from "./seo-file-handler";
import {
  TransactionalSiteBuildOutput,
  type SiteBuildOutputLifecycle,
  type SiteBuildOutputTarget,
} from "./site-build-output-lifecycle";

export interface RunSiteBuildOptions {
  buildOptions: SiteBuilderOptions;
  progress: ProgressCallback | undefined;
  pipelineContext: BuildPipelineContext;
  staticSiteBuilderFactory: StaticSiteBuilderFactory;
  outputLifecycle?: SiteBuildOutputLifecycle | undefined;
  signal: AbortSignal;
  /** The running renderer code; each process has its own by default. */
  rendererIdentity?: string | undefined;
}

export async function runSiteBuild(
  options: RunSiteBuildOptions,
): Promise<BuildResult> {
  const parsedOptions = SiteBuilderOptionsSchema.parse(options.buildOptions);

  const reporter = CallbackProgressReporter.from(options.progress);
  const warnings: string[] = [];
  const diagnostics: SiteBuildDiagnostic[] = [];
  const outputLifecycle =
    options.outputLifecycle ??
    new TransactionalSiteBuildOutput(options.pipelineContext.logger);
  let outputTarget: SiteBuildOutputTarget | undefined;
  let failureCode: SiteBuildDiagnosticCode = "build-failed";
  let commitStarted = false;

  try {
    options.signal.throwIfAborted();
    await reporter?.report({
      message: "Starting site build",
      progress: 0,
      total: 100,
    });

    await reporter?.report({
      message: "Generating dynamic routes",
      progress: 10,
      total: 100,
    });
    options.signal.throwIfAborted();

    const publishedOnly = parsedOptions.environment === "production";
    await generateSiteRoutes({
      pipelineContext: options.pipelineContext,
      publishedOnly,
    });
    options.signal.throwIfAborted();

    const buildRoutes = await collectBuildRoutes(
      withGatheredPages(
        options.pipelineContext.routeRegistry,
        options.buildOptions.pages,
      ),
      {
        languages: parsedOptions.languages,
        siteTranslations: parsedOptions.siteConfig.translations,
        hasSavedCopy: (id) =>
          options.pipelineContext.services.hasSavedContent(id, publishedOnly),
      },
    );
    warnings.push(...buildRoutes.warnings);
    const { routes } = buildRoutes;
    warnings.push(
      ...(await options.pipelineContext.services.listKeptHereContent()).map(
        ({ id, fromBrains }) =>
          `The site leaves out the text of ${id}. ${keptHereReason(fromBrains)}`,
      ),
    );

    // One resolution for every consumer of the public URL. Staged SEO files
    // used to fall back to `siteConfig.url` while the staging payload passed
    // `siteUrl` straight through, so a site configured only through
    // `siteConfig` published a correct sitemap next to a placeholder feed.
    const baseUrl =
      options.buildOptions.siteUrl ?? parsedOptions.siteConfig.url;

    const preflight = preflightSiteBuild({
      routes,
      layouts: parsedOptions.layouts,
      getViewTemplate: options.pipelineContext.services.getViewTemplate,
      environment: parsedOptions.environment,
      siteUrl: baseUrl,
      staticAssets: options.buildOptions.staticAssets,
    });
    diagnostics.push(...preflight.diagnostics);
    warnings.push(...preflight.warnings.map(formatSiteBuildDiagnostic));

    if (preflight.errors.length > 0) {
      return createFailedBuildResult({
        outputDir: parsedOptions.outputDir,
        errorMessages: preflight.errors.map(formatSiteBuildDiagnostic),
        diagnostics,
      });
    }

    await reporter?.report({
      message: `Preparing ${routes.length} routes`,
      progress: 20,
      total: 100,
    });

    await reporter?.report({
      message: "Resolving images",
      progress: 25,
      total: 100,
    });

    // Clean staging before resolving any images. The generation switch
    // publishes the production images with the pages that reference them.
    const buildId = randomUUID();
    outputTarget = await outputLifecycle.begin({
      outputDir: parsedOptions.outputDir,
      environment: parsedOptions.environment,
      buildId,
      configuredWorkingDir: parsedOptions.workingDir,
    });
    options.signal.throwIfAborted();
    const staticSiteBuilder = await createStaticSiteBuilder({
      logger: options.pipelineContext.logger,
      outputDir: outputTarget.generationDir,
      workingDir: outputTarget.workingDir,
      cleanBeforeBuild: parsedOptions.cleanBeforeBuild,
      staticSiteBuilderFactory: options.staticSiteBuilderFactory,
      signal: options.signal,
    });
    const imageBuildService = await prepareSiteImages({
      pipelineContext: options.pipelineContext,
      routes,
      publishedOnly,
      ...(publishedOnly
        ? {
            imagesDir: join(outputTarget.generationDir, "images"),
            previousImagesDir: join(parsedOptions.outputDir, "images"),
          }
        : { imagesDir: parsedOptions.sharedImagesDir }),
      signal: options.signal,
    });
    const preparation = await prepareSiteBuild({
      buildId,
      preparedAt: new Date().toISOString(),
      routes,
      parsedOptions,
      buildOptions: options.buildOptions,
      pipelineContext: options.pipelineContext,
      imageBuildService,
      siteMetadata: parsedOptions.siteConfig,
      siteUrl: baseUrl,
      publicDir: join(process.cwd(), "public"),
      signal: options.signal,
    });
    const { envelope } = preparation;
    const preparationFailed = collectPreparationDiagnostics(
      preparation.diagnostics,
      diagnostics,
      warnings,
    );
    if (preparationFailed.length > 0) {
      await abortQuietly(
        outputLifecycle,
        outputTarget,
        options.pipelineContext.logger,
      );
      outputTarget = undefined;
      return createFailedBuildResult({
        outputDir: parsedOptions.outputDir,
        errorMessages: preparationFailed,
        diagnostics,
      });
    }

    options.signal.throwIfAborted();
    // The pages are prepared as the renderer asks for them, a few at a time,
    // so the build never holds all of them.
    const buildContext = createBuildContext({
      envelope,
      routes: preparation.routes,
      definitions: routes,
      layouts: parsedOptions.layouts,
      slots: options.buildOptions.slots,
      pipelineContext: options.pipelineContext,
    });
    await reporter?.report({
      message: "Preparing site extension artifacts",
      progress: 82,
      total: 100,
    });
    const stagingFailures: string[] = [];
    const stagingPayload: SiteBuildStagingPayload = {
      outputDir: outputTarget.generationDir,
      environment: envelope.environment,
      routesBuilt: routes.length,
      siteConfig: {
        ...envelope.site,
        url: baseUrl,
      },
      generateEntityUrl: (entityType, slug) =>
        new EntityUrlGenerator(
          options.pipelineContext.entityDisplay,
        ).generateUrl(entityType, slug),
      renderMarkdown: createFeedMarkdownRenderer({
        links: envelope.links ?? {},
        images: envelope.images,
        siteUrl: baseUrl ?? "",
      }),
      reportFailure: (detail) => {
        stagingFailures.push(detail);
      },
    };
    // Every extension hears the command, and it settles once all have run.
    await options.pipelineContext.services.command(
      siteBuildStagingContract,
      stagingPayload,
    );
    options.signal.throwIfAborted();
    if (stagingFailures.length > 0) {
      failureCode = "staged-artifact-failed";
      throw new Error(stagingFailures.join("; "));
    }

    await runStaticSiteBuild({
      staticSiteBuilder,
      buildContext,
      reporter,
      signal: options.signal,
    });

    const pages = preparation.pages();
    const pagesFailed = collectPreparationDiagnostics(
      pages.diagnostics,
      diagnostics,
      warnings,
    );
    if (pagesFailed.length > 0) {
      await abortQuietly(
        outputLifecycle,
        outputTarget,
        options.pipelineContext.logger,
      );
      outputTarget = undefined;
      return createFailedBuildResult({
        outputDir: parsedOptions.outputDir,
        errorMessages: pagesFailed,
        diagnostics,
      });
    }

    options.signal.throwIfAborted();
    const inputFingerprint = computeSiteInputFingerprint({
      envelope,
      routeDigests: pages.digests,
      imageHashes: imageBuildService.getSourceHashes(),
      templates: pages.templates,
      layouts: parsedOptions.layouts,
      getViewTemplate: options.pipelineContext.services.getViewTemplate,
      staticSiteBuilderFactory: options.staticSiteBuilderFactory,
      command: options.pipelineContext.services.command,
      rendererIdentity: options.rendererIdentity ?? RENDERER_PROCESS_IDENTITY,
    });
    const currentManifest = await outputLifecycle.getCurrentManifest?.(
      parsedOptions.outputDir,
    );
    options.signal.throwIfAborted();
    if (
      !options.buildOptions.publishUnchanged &&
      currentManifest?.inputFingerprint === inputFingerprint
    ) {
      // The pages were rendered as they were prepared; their output is the
      // published one, so the staged generation is dropped unpublished.
      await abortQuietly(
        outputLifecycle,
        outputTarget,
        options.pipelineContext.logger,
      );
      outputTarget = undefined;
      options.pipelineContext.logger.info(
        "Skipping site publication because inputs are unchanged",
        {
          environment: parsedOptions.environment,
          inputFingerprint,
        },
      );
      await reporter?.report({
        message: "Site inputs unchanged",
        progress: 100,
        total: 100,
      });
      return createSuccessfulBuildResult({
        outputDir: parsedOptions.outputDir,
        filesGenerated: currentManifest.files.length + 1,
        routesBuilt: routes.length,
        warnings,
        diagnostics,
        skipped: true,
      });
    }
    const preparedBuild: PreparedSiteBuild = {
      ...envelope,
      routes: pages.routes,
    };

    await reporter?.report({
      message: "Generating SEO artifacts",
      progress: 96,
      total: 100,
    });
    await writeSiteBuildSeoFiles({
      outputDir: outputTarget.generationDir,
      preparedBuild,
      logger: options.pipelineContext.logger,
      siteUrl: baseUrl,
      signal: options.signal,
    });

    await reporter?.report({
      message: "Validating and publishing site generation",
      progress: 97,
      total: 100,
    });
    options.signal.throwIfAborted();
    // Everything above writes into staging; only from here can a failure have
    // touched the active output pointer.
    failureCode = "output-commit-failed";
    commitStarted = true;
    const commitResult = await outputLifecycle.commit({
      target: outputTarget,
      preparedBuild,
      inputFingerprint,
      warnings,
    });
    outputTarget = undefined;

    if (parsedOptions.environment === "production") {
      // Published already: an edge that keeps the old pages only delays them.
      await options.pipelineContext.services
        .command(siteEdgePurgeContract, {
          ...(baseUrl ? { siteUrl: baseUrl } : {}),
        })
        .catch((error: unknown) => {
          options.pipelineContext.logger.warn(
            "Edge purge failed; cached pages expire on their own",
            { error: getErrorMessage(error) },
          );
        });
    }

    await reporter
      ?.report({
        message: "Site build complete",
        progress: 100,
        total: 100,
      })
      .catch(() => {
        // Publication has committed; progress delivery must not change success.
      });

    return createSuccessfulBuildResult({
      outputDir: parsedOptions.outputDir,
      filesGenerated: commitResult.filesGenerated,
      routesBuilt: routes.length,
      warnings,
      diagnostics,
    });
  } catch (error) {
    if (outputTarget) {
      await abortQuietly(
        outputLifecycle,
        outputTarget,
        options.pipelineContext.logger,
      );
    }
    if (options.signal.aborted && !commitStarted) {
      const reason = getErrorMessage(options.signal.reason ?? error);
      const diagnostic: SiteBuildDiagnostic = {
        severity: "error",
        code: "build-cancelled",
        message: `Site build cancelled: ${reason}`,
      };
      options.pipelineContext.logger.info(diagnostic.message);
      return createCancelledBuildResult({
        outputDir: parsedOptions.outputDir,
        message: formatSiteBuildDiagnostic(diagnostic),
        diagnostics: [...diagnostics, diagnostic],
      });
    }
    const messagePrefix =
      failureCode === "output-commit-failed"
        ? "Site output commit failed"
        : failureCode === "staged-artifact-failed"
          ? "Staged site artifact failed"
          : "Site build process failed";
    const diagnostic: SiteBuildDiagnostic = {
      severity: "error",
      code: failureCode,
      message: `${messagePrefix}: ${getErrorMessage(error)}`,
    };
    const buildError = new Error(diagnostic.message);
    options.pipelineContext.logger.error("Site build failed", {
      error: buildError,
      originalError: error,
    });

    return createFailedBuildResult({
      outputDir: parsedOptions.outputDir,
      errorMessages: [formatSiteBuildDiagnostic(diagnostic)],
      diagnostics: [...diagnostics, diagnostic],
    });
  }
}

/**
 * Add what preparation reported to the build's diagnostics and warnings, and
 * return its errors as messages: any error fails the build.
 */
function collectPreparationDiagnostics(
  reported: readonly SiteBuildDiagnostic[],
  diagnostics: SiteBuildDiagnostic[],
  warnings: string[],
): string[] {
  diagnostics.push(...reported);
  warnings.push(
    ...reported
      .filter((diagnostic) => diagnostic.severity === "warning")
      .map(formatSiteBuildDiagnostic),
  );
  return reported
    .filter((diagnostic) => diagnostic.severity === "error")
    .map(formatSiteBuildDiagnostic);
}

/** Drop a staged generation; failing to clean it up must not change the build's result. */
async function abortQuietly(
  outputLifecycle: SiteBuildOutputLifecycle,
  target: SiteBuildOutputTarget,
  logger: Logger,
): Promise<void> {
  try {
    await outputLifecycle.abort(target);
  } catch (abortError) {
    logger.warn("Failed to clean aborted site build output", {
      error: abortError,
    });
  }
}
