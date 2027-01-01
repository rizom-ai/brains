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

/** One publish, as its provider can tell it from every other. */
export interface PublishAttemptInfo {
  /**
   * The same each time this publish is tried again while nobody knows
   * whether it went out, and never used for another: what a provider that
   * takes one sends as its idempotency key.
   */
  key: string;
  /** ISO times: when it was first tried, and when it was last. */
  firstTriedAt: string;
  lastTriedAt: string;
}

/** What a provider knows of a publish whose answer got lost. */
export type PublishLookup =
  | { outcome: "sent"; result: PublishResult }
  | { outcome: "not-sent" }
  | { outcome: "unknown" };

export interface PublishProvider {
  name: string;
  /**
   * Send it, once. An error leaves it unknown whether it went out, unless it
   * is a `PublishNotSentError`: throw that for whatever goes wrong before the
   * call that cannot be taken back, and when that call was refused.
   */
  publish(
    content: string,
    metadata: Record<string, unknown>,
    imageData?: PublishImageData,
    documentData?: PublishMediaData[],
    /** A video the post goes out with instead of its other media. */
    videoData?: PublishVideoData,
    attempt?: PublishAttemptInfo,
  ): Promise<PublishResult>;
  /**
   * Whether an earlier publish went out after all, for a provider that can
   * tell: asked before it is sent again. Nothing is sent when it went out,
   * nor when this throws.
   */
  findPublished?(
    attempt: PublishAttemptInfo,
    metadata: Record<string, unknown>,
  ): Promise<PublishLookup>;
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
