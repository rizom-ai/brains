/**
 * HTTP utility functions
 */

import type { GuardedFetch } from "./safe-public-fetch";

/**
 * Check if string is an HTTP(S) URL
 */
export function isHttpUrl(str: string): boolean {
  return /^https?:\/\//i.test(str);
}

/**
 * Fetch a resource from URL and return as base64 data URL
 * @param url - The URL to fetch
 * @param expectedContentType - Optional content type prefix to validate (e.g., "image/")
 * @param fetchFn - The fetch to use; a guarded one for a URL that is not trusted
 * @returns Base64 data URL string
 */
export async function fetchAsBase64DataUrl(
  url: string,
  expectedContentType?: string,
  fetchFn: GuardedFetch = fetch,
): Promise<string> {
  const response = await fetchFn(url);
  if (!response.ok) {
    throw new Error(
      `Failed to fetch: ${response.status} ${response.statusText}`,
    );
  }

  const contentType = response.headers.get("content-type");
  if (expectedContentType && !contentType?.startsWith(expectedContentType)) {
    throw new Error(
      `URL does not point to expected content type: ${contentType}`,
    );
  }

  const arrayBuffer = await response.arrayBuffer();
  const base64 = Buffer.from(arrayBuffer).toString("base64");

  // Use the actual content type for the data URL
  const mimeType = contentType?.split(";")[0] ?? "application/octet-stream";

  return `data:${mimeType};base64,${base64}`;
}

/**
 * Fetch a resource from URL and return as plain text
 */
export async function fetchAsText(url: string): Promise<string> {
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(
      `Failed to fetch: ${response.status} ${response.statusText}`,
    );
  }
  return response.text();
}
