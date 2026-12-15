import { AtprotoPdsClient } from "@brains/atproto-client";
import type {
  PublishImageData,
  PublishMediaData,
  PublishProvider,
  PublishResult,
  PublishVideoData,
} from "@brains/contracts";
import { getErrorMessage } from "@brains/utils/error";
import type { FetchLike } from "@brains/utils/fetch-like";
import type { Logger } from "@brains/utils/logger";
import { createSafePublicFetch } from "@brains/utils/safe-public-fetch";
import type { BlueskyConfig } from "../platforms/bluesky-config";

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
  webFetch?: FetchLike;
}

/**
 * Publishes social posts to Bluesky as the configured account: the text
 * with its links marked, and a card for the first link or the post's
 * image. A fresh session for each publish, so a long-running brain never
 * posts with an expired one.
 */
export class BlueskyClient implements PublishProvider {
  public readonly name = "bluesky";
  private readonly config: BlueskyConfig;
  private readonly logger: Logger;
  private readonly deps: BlueskyClientDeps;
  private readonly webFetch: FetchLike;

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
  ): Promise<PublishResult> {
    if (videoData) throw new Error("Bluesky posts can't carry a video yet");
    if (documentData?.length) {
      throw new Error("Bluesky posts can't carry documents");
    }
    const length = blueskyLength(content);
    if (length > BLUESKY_MAX_LENGTH) {
      throw new Error(
        `Bluesky posts are at most ${BLUESKY_MAX_LENGTH} characters; this one has ${length}`,
      );
    }
    if (imageData && imageData.data.byteLength > MAX_IMAGE_BYTES) {
      throw new Error("Bluesky images are at most 1 MB");
    }

    const pds = new AtprotoPdsClient({
      pdsEndpoint: this.config.pdsEndpoint,
      identifier: this.config.identifier,
      appPassword: this.config.appPassword,
      ...(this.deps.pdsFetch && { fetch: this.deps.pdsFetch }),
    });
    const session = await pds.createSession();
    const facets = linkFacets(content);
    const embed = await this.embed(pds, facets, metadata, imageData);
    const created = await pds.createRecord({
      repo: session.did,
      collection: POST_COLLECTION,
      record: {
        $type: POST_COLLECTION,
        text: content,
        createdAt: new Date().toISOString(),
        ...(facets.length > 0 && { facets }),
        ...(embed && { embed }),
      },
    });
    const rkey = created.uri.split("/").pop() ?? "";
    this.logger.info("Published to Bluesky", { uri: created.uri });
    return {
      id: created.uri,
      url: `https://bsky.app/profile/${session.handle}/post/${rkey}`,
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

export function createBlueskyProvider(
  config: BlueskyConfig,
  logger: Logger,
  deps: BlueskyClientDeps = {},
): PublishProvider {
  return new BlueskyClient(config, logger, deps);
}
