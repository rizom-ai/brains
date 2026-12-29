import { fetchAsBase64DataUrl } from "@brains/utils/http-utils";
import { createSafePublicFetch } from "@brains/utils/safe-public-fetch";
import { IMAGE_ASSET_MAX_BYTES } from "./stage-image";

const IMAGE_FETCH_TIMEOUT_MS = 30_000;
const IMAGE_FETCH_MAX_REDIRECTS = 5;

/**
 * An image URL comes from a file or a field anyone who writes to the brain
 * can set, so it is fetched as an untrusted address: HTTPS only, never a
 * loopback or private host, at any redirect, and no more bytes than an image
 * asset may hold.
 */
const publicImageFetch = createSafePublicFetch({
  timeoutMs: IMAGE_FETCH_TIMEOUT_MS,
  maxResponseBytes: IMAGE_ASSET_MAX_BYTES,
  maxRedirects: IMAGE_FETCH_MAX_REDIRECTS,
});

/**
 * Fetch an image from a public URL and return as base64 data URL.
 */
export async function fetchImageAsBase64(url: string): Promise<string> {
  return fetchAsBase64DataUrl(url, "image/", publicImageFetch);
}
