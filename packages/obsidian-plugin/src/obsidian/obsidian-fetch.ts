import { requestUrl } from "obsidian";
import type { HttpFetch } from "@brains/vault-sync";

/** Requests through Obsidian, on desktop and mobile, without CORS. */
export const obsidianFetch: HttpFetch = async (request) => {
  const body =
    request.body === undefined
      ? undefined
      : new Uint8Array(request.body).buffer;
  const response = await requestUrl({
    url: request.url,
    method: request.method,
    headers: request.headers,
    ...(body !== undefined && { body }),
    throw: false,
  });
  return {
    status: response.status,
    headers: Object.fromEntries(
      Object.entries(response.headers).map(([name, value]) => [
        name.toLowerCase(),
        value,
      ]),
    ),
    body: new Uint8Array(response.arrayBuffer),
  };
};
