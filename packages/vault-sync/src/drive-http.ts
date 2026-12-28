/** One HTTP exchange, as Obsidian's `requestUrl`, `fetch` and a test all make it. */
export interface HttpRequest {
  url: string;
  method: string;
  headers: Record<string, string>;
  body?: Uint8Array;
}

export interface HttpResponse {
  status: number;
  /** Header names in lower case. */
  headers: Record<string, string>;
  body: Uint8Array;
}

/** Send a request; throws only when the brain cannot be reached. */
export type HttpFetch = (request: HttpRequest) => Promise<HttpResponse>;
