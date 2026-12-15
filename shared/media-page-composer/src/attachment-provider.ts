import type {
  AttachmentProvider,
  MediaAttachmentContext,
} from "@brains/sdk/entities";
import type {
  BaseEntity,
  EntitySchema,
} from "@brains/sdk/internal/entity-runtime";
import type {
  AttachmentProviderMetadata,
  AttachmentResolveRequest,
  MediaFormat,
  ViewTemplate,
} from "@brains/sdk/internal/presentation";
import type { PublishMediaData } from "@brains/contracts";
import { entityRuntime } from "@brains/sdk/internal/entity-runtime";
import { defineEntity } from "@brains/sdk/entities";
import { z } from "@brains/utils/zod";
import { slugify } from "@brains/utils/string-utils";
import { renderOgImagePng, type ScreenshotPng } from "./og-image";
import { renderPrintablePdf, type RenderPdf } from "./printable";

/**
 * The media members attachment providers are built with — the same contract a
 * declared entity's `attachments` hands its providers, so one factory serves
 * declared and class-based types alike.
 */
export type { MediaAttachmentContext };

/** Context-derived values every template content builder ends up needing. */
export interface MediaContentHelpers {
  /**
   * Publisher label for the rendered artwork: the configured domain, else the
   * identity profile name, else undefined when both are blank.
   */
  brandLabel: string | undefined;
  /**
   * Data URL for a referenced image entity. Resolves to undefined when the id
   * is unset, the entity is missing, or its content is not inline image data.
   */
  resolveImageDataUrl(imageId: string | undefined): Promise<string | undefined>;
}

export interface MediaAttachmentProviderConfig<
  TEntity extends BaseEntity,
  TContent,
> {
  /** Entity type this provider derives its artifact from, e.g. `post`. */
  sourceEntityType: string;
  /** Schema for entities of `sourceEntityType`; lookups are parsed with it. */
  entitySchema: EntitySchema<TEntity>;
  /** Semantic attachment type this provider answers to. */
  attachmentType: string;
  /** Registered view template the artifact is rendered from, e.g. `blog:printable`. */
  templateName: string;
  /** Rendering theme; defaults to light. */
  themeMode?: "light" | "dark" | undefined;
  /** Build the template's content model from the resolved entity. */
  buildContent: (
    entity: TEntity,
    helpers: MediaContentHelpers,
  ) => Promise<TContent> | TContent;
  /** Title for the rendered page. */
  pageTitle: (content: TContent) => string;
  /** Slug the output filename is built from. */
  slug: (entity: TEntity) => string;
}

export interface OgImageProviderDeps {
  screenshotPng?: ScreenshotPng;
}

export interface PrintableProviderDeps {
  renderPdf?: RenderPdf;
}

export type OgImageProviderFactory = (
  context: MediaAttachmentContext,
  deps?: OgImageProviderDeps,
) => AttachmentProvider;

export type PrintableProviderFactory = (
  context: MediaAttachmentContext,
  deps?: PrintableProviderDeps,
) => AttachmentProvider;

/** Prefer an explicit slug, falling back to a slugified title. */
export function preferredSlug(slug: string, title: string): string {
  return slug.length > 0 ? slug : slugify(title);
}

/** Build the shared content helpers for a media attachment context. */
export function createMediaContentHelpers(
  context: MediaAttachmentContext,
): MediaContentHelpers {
  return {
    brandLabel: resolveBrandLabel(context),
    resolveImageDataUrl: async (
      imageId: string | undefined,
    ): Promise<string | undefined> => {
      if (!imageId) return undefined;
      // Composition inlines the image; its bytes are read through the record
      // visible at the public scope and encoded here explicitly.
      const assets = entityRuntime(context).assets;
      const image = await assets.getStored(imageShape, imageId);
      if (!image) return undefined;
      // Inline content stored before assets is already a data URL.
      if (image.content.startsWith("data:image/")) return image.content;
      if (!image.content.startsWith("asset://")) return undefined;
      const bytes = await assets.read(imageShape, imageId);
      const mediaType = storedImageMediaType(image.metadata);
      return bytes && mediaType
        ? `data:${mediaType};base64,${Buffer.from(bytes).toString("base64")}`
        : undefined;
    },
  };
}

function resolveBrandLabel(
  context: MediaAttachmentContext,
): string | undefined {
  const domain = context.domain?.trim();
  if (domain && domain.length > 0) return domain;

  const name = context.identity.getProfile().name.trim();
  return name.length > 0 ? name : undefined;
}

/**
 * Every media attachment provider follows the same shape: match the request,
 * load the source entity, build the template content from it, render the page,
 * and wrap the bytes as publish media. Only the render step and the output
 * envelope differ, so those are the two parameters here.
 */
function createMediaAttachmentProvider<
  TEntity extends BaseEntity,
  TContent,
  TDeps,
>(
  config: MediaAttachmentProviderConfig<TEntity, TContent>,
  output: {
    metadata: AttachmentProviderMetadata;
    /** The template format the artifact is rendered in. */
    format: MediaFormat;
    /** Media route segment, e.g. `og` in `/_media/og/post/<id>`. */
    routeSegment: string;
    /** Filename suffix, e.g. `-og.png`. */
    filenameSuffix: string;
    /** Wrap the rendered bytes; keeps `type`/`mimeType` correlated. */
    envelope: (data: Buffer, filename: string) => PublishMediaData;
    render: (
      renderOptions: {
        mediaPath: string;
        template: ViewTemplate;
        content: unknown;
        title: string;
        themeMode: "light" | "dark" | undefined;
        themeCSS: string;
        tmpPrefix: string;
      },
      deps: TDeps | undefined,
    ) => Promise<Buffer>;
  },
): (context: MediaAttachmentContext, deps?: TDeps) => AttachmentProvider {
  return (context, deps): AttachmentProvider => ({
    metadata: output.metadata,
    resolve: async (
      request: AttachmentResolveRequest,
    ): Promise<PublishMediaData | undefined> => {
      if (
        request.sourceEntityType !== config.sourceEntityType ||
        request.attachmentType !== config.attachmentType
      ) {
        return undefined;
      }

      const entity = await context.entityService.getEntity(
        {
          entityType: config.sourceEntityType,
          id: request.sourceEntityId,
        },
        config.entitySchema,
      );
      if (!entity) return undefined;

      const template = context.views.get(config.templateName);
      if (!template?.renderers[output.format]) {
        throw new Error(
          `${config.templateName} has no ${output.format} renderer`,
        );
      }

      const content = await config.buildContent(
        entity,
        createMediaContentHelpers(context),
      );

      const data = await output.render(
        {
          mediaPath: `/_media/${output.routeSegment}/${config.sourceEntityType}/${entity.id}`,
          template,
          content,
          title: config.pageTitle(content),
          themeMode: config.themeMode,
          themeCSS: context.themeCSS,
          tmpPrefix: `brain-${config.sourceEntityType}-${output.routeSegment}-`,
        },
        deps,
      );

      return output.envelope(
        data,
        `${config.slug(entity)}${output.filenameSuffix}`,
      );
    },
  });
}

/**
 * Build an attachment provider that renders a source entity to a 1200×630 PNG
 * Open Graph image.
 */
export function createOgImageProvider<TEntity extends BaseEntity, TContent>(
  config: MediaAttachmentProviderConfig<TEntity, TContent>,
): OgImageProviderFactory {
  return createMediaAttachmentProvider<TEntity, TContent, OgImageProviderDeps>(
    config,
    {
      metadata: { outputEntityType: "image", targetField: "ogImageId" },
      format: "image",
      routeSegment: "og",
      filenameSuffix: "-og.png",
      envelope: (data, filename) => ({
        type: "image",
        data,
        mimeType: "image/png",
        filename,
      }),
      render: (renderOptions, deps) =>
        renderOgImagePng({
          ...renderOptions,
          ...(deps?.screenshotPng ? { screenshotPng: deps.screenshotPng } : {}),
        }),
    },
  );
}

/**
 * Build an attachment provider that renders a source entity to a printable PDF.
 */
export function createPrintableProvider<TEntity extends BaseEntity, TContent>(
  config: MediaAttachmentProviderConfig<TEntity, TContent>,
): PrintableProviderFactory {
  return createMediaAttachmentProvider<
    TEntity,
    TContent,
    PrintableProviderDeps
  >(config, {
    metadata: { outputEntityType: "document" },
    format: "pdf",
    // Named by attachment type, so a post's printable and pamphlet differ.
    routeSegment: config.attachmentType,
    filenameSuffix: `-${config.attachmentType}.pdf`,
    envelope: (data, filename) => ({
      type: "document",
      data,
      mimeType: "application/pdf",
      filename,
    }),
    render: (renderOptions, deps) =>
      renderPrintablePdf({
        ...renderOptions,
        ...(deps?.renderPdf ? { renderPdf: deps.renderPdf } : {}),
      }),
  });
}

/** An image an artifact inlines, read by this shape, never installed. */
const imageShape = defineEntity({
  type: "image",
  purpose: "An image an artifact inlines.",
  metadata: z.looseObject({
    mediaType: z.string().optional(),
    format: z.string().optional(),
  }),
});

/** The media type an inlined image is encoded as. */
function storedImageMediaType(metadata: {
  readonly mediaType?: string | undefined;
  readonly format?: string | undefined;
}): string | undefined {
  if (metadata.mediaType?.startsWith("image/")) return metadata.mediaType;
  if (!metadata.format) return undefined;
  return `image/${metadata.format === "jpg" ? "jpeg" : metadata.format}`;
}
