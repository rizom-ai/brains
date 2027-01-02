import {
  AtprotoPdsClient,
  AtprotoRequestError,
  type AtprotoSession,
  type CreateRecordInput,
} from "@brains/atproto-client";
import {
  beforePublishing,
  publishCallError,
  publishRefusal,
  type PublishAttemptInfo,
  type PublishImageData,
  type PublishLookup,
  type PublishMediaData,
  type PublishProvider,
  type PublishResult,
  type PublishVideoData,
} from "@brains/contracts";
import { getErrorMessage } from "@brains/utils/error";
import type { FetchLike } from "@brains/utils/fetch-like";
import type { Logger } from "@brains/utils/logger";
import {
  createSafePublicFetch,
  type GuardedFetch,
} from "@brains/utils/safe-public-fetch";
import type { BlueskyConfig } from "../platforms/bluesky-config";
import { blueskyRecordKey } from "./bluesky-record-key";
import {
  BLUESKY_VIDEO_SERVICE,
  blueskyVideoRefusal,
  uploadBlueskyVideo,
} from "./bluesky-video-upload";

/** Bluesky's limit on a post's text, counted in graphemes. */
export const BLUESKY_MAX_LENGTH = 300;

/** Bluesky's limit on an uploaded image. */
const MAX_IMAGE_BYTES = 1_000_000;

const POST_COLLECTION = "app.bsky.feed.post";

/** A post's length as Bluesky counts it: user-perceived characters. */
export function blueskyLength(text: string): number {
  return [
    ...new Intl.Segmenter("en", { granularity: "grapheme" }).segment(text),
  ].length;
}

export interface LinkFacet {
  index: { byteStart: number; byteEnd: number };
  features: [{ $type: "app.bsky.richtext.facet#link"; uri: string }];
}

// A full address, or a bare domain (paperstage.tech/write) not part of an
// email or of a longer word.
const LINK_PATTERN =
  /(https?:\/\/[^\s<>"]+)|((?<![@\w./:-])(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,}(?:\/[^\s<>"]*)?)/gi;
const TRAILING_PUNCTUATION = /[.,;:!?)\]'"]+$/;

const encoder = new TextEncoder();
const byteLength = (text: string): number => encoder.encode(text).length;

/**
 * The links in a post's text, each marked by its UTF-8 byte range as
 * Bluesky's rich text requires; a bare domain links to its https address.
 */
export function linkFacets(text: string): LinkFacet[] {
  return [...text.matchAll(LINK_PATTERN)].map((match) => {
    const linked = match[0].replace(TRAILING_PUNCTUATION, "");
    const byteStart = byteLength(text.slice(0, match.index));
    return {
      index: { byteStart, byteEnd: byteStart + byteLength(linked) },
      features: [
        {
          $type: "app.bsky.richtext.facet#link",
          uri: match[1] ? linked : `https://${linked}`,
        },
      ],
    };
  });
}

interface LinkCard {
  uri: string;
  title: string;
  description: string;
}

const ENTITIES: Record<string, string> = {
  "&amp;": "&",
  "&quot;": '"',
  "&#39;": "'",
  "&apos;": "'",
  "&lt;": "<",
  "&gt;": ">",
};

function decodeEntities(value: string): string {
  return value.replace(/&(amp|quot|#39|apos|lt|gt);/g, (e) => ENTITIES[e] ?? e);
}

function metaContent(html: string, property: string): string | undefined {
  const tags = html.match(/<meta\b[^>]*>/gi) ?? [];
  for (const tag of tags) {
    const named = /(?:property|name)\s*=\s*["']([^"']+)["']/i.exec(tag)?.[1];
    if (named?.toLowerCase() !== property) continue;
    const content = /content\s*=\s*["']([^"']*)["']/i.exec(tag)?.[1];
    if (content !== undefined) return decodeEntities(content).trim();
  }
  return undefined;
}

export interface BlueskyClientDeps {
  /** How the client reaches the PDS. */
  pdsFetch?: FetchLike;
  /** How the client reads a linked page for its card: public addresses only. */
  webFetch?: GuardedFetch;
  /** How the client reaches the video service. */
  videoFetch?: FetchLike;
  /** The video service; Bluesky's own by default. */
  videoServiceUrl?: string;
  now?: () => number;
  sleep?: (ms: number) => Promise<void>;
}

/**
 * Publishes social posts to Bluesky as the configured account: the text
 * with its links marked, and the post's video, else its image, else a
 * card for its first link. A fresh session for each publish, so a long-running brain never
 * posts with an expired one.
 */
export class BlueskyClient implements PublishProvider {
  public readonly name = "bluesky";
  private readonly config: BlueskyConfig;
  private readonly logger: Logger;
  private readonly deps: BlueskyClientDeps;
  private readonly webFetch: GuardedFetch;

  constructor(
    config: BlueskyConfig,
    logger: Logger,
    deps: BlueskyClientDeps = {},
  ) {
    this.config = config;
    this.logger = logger;
    this.deps = deps;
    this.webFetch =
      deps.webFetch ??
      createSafePublicFetch({
        timeoutMs: 5_000,
        maxResponseBytes: 1_000_000,
        maxRedirects: 3,
      });
  }

  async publish(
    content: string,
    metadata: Record<string, unknown>,
    imageData?: PublishImageData,
    documentData?: PublishMediaData[],
    videoData?: PublishVideoData,
    attempt?: PublishAttemptInfo,
  ): Promise<PublishResult> {
    const { pds, session, post } = await beforePublishing(() =>
      this.preparePost(content, metadata, imageData, documentData, videoData),
    );
    const created = await pds
      .createRecord({
        ...post,
        ...(attempt && { rkey: blueskyRecordKey(attempt) }),
      })
      .catch((error: unknown) => {
        throw publishCallError(
          error,
          error instanceof AtprotoRequestError ? error.status : undefined,
        );
      });
    this.logger.info("Published to Bluesky", { uri: created.uri });
    return postResult(created.uri, session);
  }

  /**
   * By the key its record was made under. One that is not there may still be
   * on its way: sent again it gets that same key, and the account holds one.
   */
  async findPublished(attempt: PublishAttemptInfo): Promise<PublishLookup> {
    const pds = this.pds();
    const session = await pds.createSession();
    try {
      const { uri } = await pds.getRecord({
        repo: session.did,
        collection: POST_COLLECTION,
        rkey: blueskyRecordKey(attempt),
      });
      return { outcome: "sent", result: postResult(uri, session) };
    } catch (error) {
      if (
        error instanceof AtprotoRequestError &&
        (error.status === 400 || error.status === 404)
      )
        return { outcome: "unknown" };
      throw error;
    }
  }

  private pds(): AtprotoPdsClient {
    return new AtprotoPdsClient({
      pdsEndpoint: this.config.pdsEndpoint,
      identifier: this.config.identifier,
      appPassword: this.config.appPassword,
      ...(this.deps.pdsFetch && { fetch: this.deps.pdsFetch }),
    });
  }

  /** Everything up to the one call that puts the post out. */
  private async preparePost(
    content: string,
    metadata: Record<string, unknown>,
    imageData: PublishImageData | undefined,
    documentData: PublishMediaData[] | undefined,
    videoData: PublishVideoData | undefined,
  ): Promise<{
    pds: AtprotoPdsClient;
    session: AtprotoSession;
    post: CreateRecordInput;
  }> {
    if (documentData?.length) {
      throw publishRefusal("Bluesky posts can't carry documents");
    }
    const length = blueskyLength(content);
    if (length > BLUESKY_MAX_LENGTH) {
      throw publishRefusal(
        `Bluesky posts are at most ${BLUESKY_MAX_LENGTH} characters; this one has ${length}`,
      );
    }
    if (imageData && imageData.data.byteLength > MAX_IMAGE_BYTES) {
      throw publishRefusal("Bluesky images are at most 1 MB");
    }
    const videoRefusal = videoData && blueskyVideoRefusal(videoData);
    if (videoRefusal) throw publishRefusal(videoRefusal);

    const pds = this.pds();
    const session = await pds.createSession();
    const facets = linkFacets(content);
    const embed = videoData
      ? await this.videoEmbed(pds, session, metadata, videoData)
      : await this.embed(pds, facets, metadata, imageData);
    return {
      pds,
      session,
      post: {
        repo: session.did,
        collection: POST_COLLECTION,
        record: {
          $type: POST_COLLECTION,
          text: content,
          createdAt: new Date().toISOString(),
          ...(facets.length > 0 && { facets }),
          ...(embed && { embed }),
        },
      },
    };
  }

  /**
   * The post's video, processed by the video service: alt text from the
   * post's title, and its frame size when known.
   */
  private async videoEmbed(
    pds: AtprotoPdsClient,
    session: AtprotoSession,
    metadata: Record<string, unknown>,
    video: PublishVideoData,
  ): Promise<Record<string, unknown>> {
    const blob = await uploadBlueskyVideo(
      {
        pds,
        session,
        fetch: this.deps.videoFetch ?? fetch,
        videoServiceUrl: this.deps.videoServiceUrl ?? BLUESKY_VIDEO_SERVICE,
        logger: this.logger,
        now: this.deps.now ?? Date.now,
        sleep:
          this.deps.sleep ??
          ((ms): Promise<void> => new Promise((done) => setTimeout(done, ms))),
      },
      video,
    );
    const alt =
      typeof metadata["title"] === "string" ? metadata["title"] : video.title;
    const { width, height } = video;
    return {
      $type: "app.bsky.embed.video",
      video: blob,
      ...(alt && { alt }),
      ...(width && height && { aspectRatio: { width, height } }),
    };
  }

  /** The post's image when it has one, else a card for its first link. */
  private async embed(
    pds: AtprotoPdsClient,
    facets: LinkFacet[],
    metadata: Record<string, unknown>,
    imageData?: PublishImageData,
  ): Promise<Record<string, unknown> | undefined> {
    if (imageData) {
      const { blob } = await pds.uploadBlob({
        data: Buffer.from(imageData.data),
        mimeType: imageData.mimeType,
      });
      const alt =
        typeof metadata["title"] === "string" ? metadata["title"] : "";
      return { $type: "app.bsky.embed.images", images: [{ alt, image: blob }] };
    }
    const first = facets[0]?.features[0].uri;
    if (!first) return undefined;
    return {
      $type: "app.bsky.embed.external",
      external: await this.card(first),
    };
  }

  /** The linked page's own title and description; its host when unreadable. */
  private async card(uri: string): Promise<LinkCard> {
    const fallback = { uri, title: new URL(uri).hostname, description: "" };
    try {
      const response = await this.webFetch(uri);
      if (!response.ok) return fallback;
      const html = await response.text();
      const title =
        metaContent(html, "og:title") ??
        decodeEntities(
          /<title[^>]*>([^<]*)<\/title>/i.exec(html)?.[1] ?? "",
        ).trim();
      return {
        uri,
        title: title || fallback.title,
        description:
          metaContent(html, "og:description") ??
          metaContent(html, "description") ??
          "",
      };
    } catch (error) {
      this.logger.debug("Link card fell back to the address", {
        uri,
        error: getErrorMessage(error),
      });
      return fallback;
    }
  }
}

/** A post by its address in the account, and where people read it. */
function postResult(uri: string, { handle }: AtprotoSession): PublishResult {
  return {
    id: uri,
    url: `https://bsky.app/profile/${handle}/post/${uri.split("/").pop() ?? ""}`,
  };
}

export function createBlueskyProvider(
  config: BlueskyConfig,
  logger: Logger,
  deps: BlueskyClientDeps = {},
): PublishProvider {
  return new BlueskyClient(config, logger, deps);
}
