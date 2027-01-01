import { DEFAULT_TRUSTED_PROXY, visitorAddress } from "@brains/utils/network";

/**
 * The visitor the host makes of a request that a proxy on the container
 * network passes on, in a brain that sets no `http.proxy`.
 */
export const behindProxy = (
  headers: Record<string, string>,
): string | undefined =>
  visitorAddress("172.18.0.2", new Headers(headers), DEFAULT_TRUSTED_PROXY);
