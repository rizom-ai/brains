export interface PublishResult {
  id: string;
  url?: string;
  metadata?: Record<string, unknown>;
}

export interface PublishImageData {
  data: Uint8Array;
  mimeType: string;
}

export type PublishMediaData =
  | {
      type: "document";
      data: Uint8Array;
      /** The provider names what it made: a PDF, or an EPUB. */
      mimeType: "application/pdf" | "application/epub+zip";
      filename: string;
      /** What the platform shows as the document's title, if anything. */
      title?: string;
    }
  | {
      type: "image";
      data: Uint8Array;
      mimeType: "image/png";
      filename: string;
    };

/** The formats a video can be published in; each platform takes its own. */
export const publishVideoMediaTypes = [
  "video/mp4",
  "video/quicktime",
  "video/webm",
] as const;

export type PublishVideoMediaType = (typeof publishVideoMediaTypes)[number];

/**
 * A video to publish with a post. Its bytes are streamed from where the
 * brain keeps them, never held whole: `open` starts a fresh read each time.
 */
export interface PublishVideoData {
  type: "video";
  mimeType: PublishVideoMediaType;
  filename: string;
  sizeBytes: number;
  /** What the platform shows as the video's title, if anything. */
  title?: string;
  /** Its length and frame size, when its record has them. */
  durationSeconds?: number;
  width?: number;
  height?: number;
  open(): Promise<AsyncIterable<Uint8Array>>;
}

export interface PublishProvider {
  name: string;
  publish(
    content: string,
    metadata: Record<string, unknown>,
    imageData?: PublishImageData,
    documentData?: PublishMediaData[],
    /** A video the post goes out with instead of its other media. */
    videoData?: PublishVideoData,
  ): Promise<PublishResult>;
  validateCredentials?(): Promise<boolean>;
}

/**
 * The provider of a type that publishes to the brain's own site: it calls
 * nothing outside the brain and records the outcome.
 */
export const internalPublishProvider: PublishProvider = {
  name: "internal",
  publish: async (): Promise<PublishResult> => ({ id: "internal" }),
};
